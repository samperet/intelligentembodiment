// Server-only: taking a booking, from the form to the confirmation. Sessions are
// booked right away and paid for afterwards. One that's set to be paid for in
// advance (`prepaid` in site.ts) is held while the client is on Stripe's page,
// and booked once they've paid, unless a gift certificate or a coupon covers all
// of it.
import { randomUUID } from "crypto";
import { hasClash, isSlotStillOpen } from "./availability";
import {
  cancellationPolicy,
  costLabel,
  costOf,
  endOf,
  whenLabel,
  type Booking,
} from "./bookingShared";
import {
  changeBooking,
  claimBooking,
  isTheirHold,
  listBookings,
  markOnCalendar,
  saveBooking,
  timeTaken,
} from "./bookings";
import { withCoupon, type Coupon, type CouponUse } from "./couponShared";
import { keepCouponUse, returnCoupon, usableCoupon, useCoupon } from "./coupons";
import { sendEmail, senderAddress } from "./email";
import { bookingClientEmail, bookingOwnerEmail } from "./emails";
import { redeemGift, releaseGift, usableGift } from "./gifts";
import type { Gift, GiftUse } from "./giftShared";
import {
  addToCalendar,
  calendarInbox,
  calendarLink,
  isGoogleConfigured,
  isOnCalendar,
  type CalendarEvent,
} from "./google";
import { buildICS } from "./ics";
import { dollars } from "./money";
import { serviceLocation } from "./office";
import { canPay } from "./payments";
import { normalizeCell } from "./phone";
import { Problem } from "./problem";
import { notifyAdmins } from "./push";
import { getBookingSettings } from "./r2";
import { getService, isServiceBookable, site, type Service } from "./site";
import { closeCheckout, openCheckout, paymentPage, readCheckout } from "./stripe";
import { browserToken, checkedEmail, line, paragraphs } from "./typed";

/** Where Stripe sends clients once they've paid. */
const CONFIRMED = "/book/confirmed";

/** What a session comes to with a code: a coupon's, or a gift certificate's, which covers it. */
export async function applyCode(
  input: unknown,
  service: Service,
  by?: string,
): Promise<{ price: number; off: number; coupon?: Coupon; gift?: Gift }> {
  const coupon = await usableCoupon(input, service.category, by);
  if (coupon) return { ...withCoupon(coupon, service.price), coupon };
  return { price: 0, off: 0, gift: await usableGift(input, service.id) };
}

/** What someone typed into the booking form, checked. */
function bookingDetails(input: Record<string, unknown>) {
  const name = line(input.name, 100);
  if (name.length < 2) throw new Problem("Please enter your name.", 400);
  const email = checkedEmail(input.email);
  const phone = normalizeCell(input.phone);
  if (!phone) throw new Problem("Please enter a valid cell phone number.", 400);
  const start = new Date(typeof input.start === "string" ? input.start : "");
  if (Number.isNaN(start.getTime())) throw new Problem("Please choose a time.", 400);
  if (start < new Date()) {
    throw new Problem("That time is in the past. Please pick another.", 400);
  }
  return {
    name,
    email,
    phone,
    start: start.toISOString(),
    notes: paragraphs(input.notes, 5000) || undefined,
    source: line(input.source, 200) || undefined,
    by: browserToken(input.by),
  };
}

/** Take a booking. Returns it, or the page to go to next: Stripe's, to pay for it. */
export async function book(
  input: Record<string, unknown>,
  { origin, isAdmin }: { origin: string; isAdmin: boolean },
): Promise<{ booking: Booking } | { payAt: string }> {
  const service = getService(String(input.serviceId || ""));
  if (!service) throw new Problem("Please choose a session.", 400);
  const settings = await getBookingSettings();
  if (!isServiceBookable(service, settings)) {
    throw new Problem(
      service.category === "phone"
        ? "Initial consults aren’t being booked online right now. Please call or text to arrange one."
        : "New massage appointments aren’t being booked online right now. Please call or text to arrange one.",
      403,
    );
  }
  const details = bookingDetails(input);
  const { by, start } = details;

  // The same booking again, when the answer to the first never reached them.
  const mine = by ? (await listBookings().catch(() => [])).filter((b) => b.by === by) : [];
  const same = mine.find(
    (b) => b.booked && !b.cancelled && b.serviceId === service.id && b.start === start,
  );
  if (same) {
    return same.checkout ? { payAt: confirmedPage(origin, same.checkout) } : { booking: same };
  }

  if (!(await isSlotStillOpen(new Date(start), service, by))) throw timeTaken();
  // Pages opened before there were coupons call it `gift`.
  const code = input.code ?? input.gift;
  const { price, off, coupon, gift } = code
    ? await applyCode(code, service, by)
    : { price: service.price, off: 0 };
  const booking: Booking = {
    id: randomUUID(),
    serviceId: service.id,
    ...details,
    price,
    coupon: coupon?.code,
    off: off || undefined,
    gift: gift?.code,
  };

  const payNow = service.prepaid && price > 0;
  if (payNow && !canPay(isAdmin)) {
    throw new Problem(
      `This session is paid for when it’s booked, and online payment isn’t available right now. Please call or text ${site.phone} to book.`,
      503,
    );
  }
  // What they started paying for before gives way to this, unless they did pay.
  for (const held of mine.filter((b) => isTheirHold(b, by))) {
    if (!(await closeCheckout(held.checkout!))) {
      return { payAt: confirmedPage(origin, held.checkout!) };
    }
  }
  const { bufferMinutes } = settings;
  return payNow
    ? { payAt: await openPayment(booking, service, coupon, bufferMinutes, origin) }
    : { booking: await bookNow(booking, service, coupon, bufferMinutes) };
}

const confirmedPage = (origin: string, checkout: string) =>
  `${origin}${CONFIRMED}?session_id=${checkout}`;

const couponUse = (b: Booking): CouponUse => ({
  id: b.id,
  at: new Date().toISOString(),
  name: b.name,
  what: getService(b.serviceId)?.name ?? b.serviceId,
  off: b.off ?? 0,
  by: b.by,
});

/** Book a session that needn't be paid for first. */
async function bookNow(
  wanted: Booking,
  service: Service,
  coupon: Coupon | undefined,
  bufferMinutes: number,
): Promise<Booking> {
  const booking = { ...wanted, booked: new Date().toISOString() };
  // The certificate or coupon first, so it can only be used once.
  const giftUse: GiftUse = {
    at: booking.booked,
    online: true,
    name: booking.name,
    email: booking.email,
    phone: booking.phone,
    start: booking.start,
  };
  if (booking.gift) await redeemGift(booking.gift, service.id, giftUse);
  if (coupon) await useCoupon(coupon, service.category, couponUse(booking));
  try {
    await saveBooking(booking, bufferMinutes);
  } catch (err) {
    if (err instanceof Problem) {
      // Someone took the time at the same moment, so nothing has been used.
      if (booking.gift) await releaseGift(booking.gift, giftUse).catch(() => {});
      if (coupon) await returnCoupon(coupon.code, booking.id).catch(() => {});
      throw err;
    }
    // Mackensie still has the booking from her calendar and the email.
    console.error("booking couldn't be saved; carrying on without:", err);
  }
  return confirmBooking(booking);
}

/** Hold a session while it's paid for. Returns the address of the payment page. */
async function openPayment(
  booking: Booking,
  service: Service,
  coupon: Coupon | undefined,
  bufferMinutes: number,
  origin: string,
): Promise<string> {
  const when = whenLabel(booking.start);
  const checkout = await openCheckout({
    origin,
    kind: "booking",
    email: booking.email,
    name: service.name,
    description: `${when}, with ${site.practitioner}${coupon ? `. ${dollars(booking.off!)} off with ${coupon.code}` : ""}`,
    image: "/imagery/hands-oil.jpg",
    price: booking.price,
    listedAs: `${service.name} on ${when}: ${booking.name}`,
    // Enough to book it by, should our own record go missing. What they wrote
    // about themselves stays out of Stripe.
    metadata: {
      booking: booking.id,
      serviceId: service.id,
      start: booking.start,
      name: booking.name,
      phone: booking.phone,
      source: booking.source,
      coupon: booking.coupon,
      off: booking.off?.toString(),
    },
    note: `We’re holding this time for you for half an hour. ${cancellationPolicy({ price: booking.price, prepaid: true })}`,
    hold: true,
    success: CONFIRMED,
    cancel: "/book?resume=1",
  });
  try {
    const paying = { checkout: checkout.id, until: checkout.until };
    if (coupon) {
      await useCoupon(coupon, service.category, { ...couponUse(booking), ...paying });
    }
    await saveBooking({ ...booking, ...paying }, bufferMinutes);
  } catch (err) {
    // Nobody has seen this payment page, so it's fine if it can't be closed.
    await closeCheckout(checkout.id).catch(() => {});
    if (coupon) await returnCoupon(coupon.code, booking.id).catch(() => {});
    throw err;
  }
  return checkout.url;
}

export type BookingOrder =
  | {
      state: "paid";
      booking: Booking;
      /** Whether the client or Mackensie hasn't been emailed yet. */
      waiting: boolean;
      /** Whether that was tried just now. */
      tried: boolean;
    }
  /** "processing" is a payment that hasn't cleared yet. */
  | { state: "processing" | "unpaid" };

/**
 * Book a session once it's paid for. Stripe's notice and the client's return
 * both lead here, often at the same moment, so however many times it runs there
 * is one booking and one set of emails. Null if the checkout isn't one of ours.
 */
export async function completeBooking(checkoutId: unknown): Promise<BookingOrder | null> {
  const paid = await readCheckout(checkoutId, "booking");
  if (paid?.state !== "paid") return paid;

  const { booking: id, serviceId, start, name, phone, source, coupon, off } = paid.metadata;
  const now = new Date().toISOString();
  const claim = randomUUID();
  let late = false; // paid when the time was no longer being held
  const copy: Booking = {
    id,
    serviceId,
    start,
    name,
    email: paid.email,
    phone,
    source,
    price: paid.amount,
    coupon,
    off: Number(off) || undefined,
    checkout: String(checkoutId),
    payment: paid.payment,
    test: paid.test || undefined,
  };
  const booking =
    (await claimBooking(id, (held) => {
      if (!held && start < now) return undefined; // long over, and no longer on record
      late = !held?.until || held.until < now;
      const { until: _until, ...rest } = held ?? copy;
      return {
        ...rest,
        payment: copy.payment,
        test: copy.test,
        booked: now,
        claim,
        cancelled: paid.refunded ? now : undefined,
      };
    })) ?? copy;

  const first = booking.claim === claim;
  if (!booking.booked || booking.cancelled) {
    return { state: "paid", booking, waiting: false, tried: false };
  }
  if (booking.coupon) await keepCouponUse(booking.coupon, couponUse(booking));

  // Whoever made the booking sends the emails. A minute later that's long over,
  // so anyone who couldn't be reached is tried again, until the session itself.
  const waiting = (b: Booking) => b.start > now && !(b.confirmed && b.notified);
  const tried = first || (waiting(booking) && Date.now() - Date.parse(booking.booked) > 60_000);
  const clash = first && late && (await clashes(booking));
  const done = tried ? await confirmBooking(booking, clash) : booking;
  return { state: "paid", booking: done, waiting: waiting(done), tried };
}

async function clashes(b: Booking): Promise<boolean> {
  return hasClash(b).catch((err) => {
    console.error("couldn't check for a clash:", err);
    return false;
  });
}

/** A booking as Mackensie has it on her calendar. */
function calendarEvent(b: Booking): CalendarEvent {
  const service = getService(b.serviceId)!;
  const byPhone = service.category === "phone";
  const cost = costOf(b);
  return {
    id: b.id.replaceAll("-", ""),
    // Consults are by phone, so the number to call is in the title.
    summary: `${service.name}, ${b.name}${byPhone ? ` · ${b.phone}` : ""}`,
    description: [
      `Booking via ${site.url}`,
      `Session: ${service.name} (${b.gift ? `covered by gift certificate ${b.gift}` : `${b.payment ? "paid online: " : ""}${costLabel(cost)}`})`,
      `Client: ${b.name}`,
      `Email: ${b.email}`,
      `Cell: ${b.phone}`,
      b.notes && `Notes: ${b.notes}`,
      b.source && `Source: ${b.source}`,
      `Policy: ${cancellationPolicy(cost)}`,
    ]
      .filter(Boolean)
      .join("\n"),
    location: byPhone ? `By phone: ${b.phone}` : serviceLocation(service),
    start: new Date(b.start),
    end: endOf(b),
  };
}

/** Put a booking on the calendar and email everyone, other than what's been done already. */
async function confirmBooking(b: Booking, clash = false): Promise<Booking> {
  const service = getService(b.serviceId)!;
  const when = whenLabel(b.start);
  const where = serviceLocation(service);
  const byPhone = service.category === "phone";
  const cost = costOf(b);
  const event = calendarEvent(b);
  const uid = `${b.id}@intelligentembodiment.com`;
  const ownerEmail = process.env.OWNER_EMAIL || site.email;

  let onCalendar = Boolean(b.onCalendar);
  // Once Mackensie has been sent an invite instead, it's left to catchUpCalendar.
  if (!onCalendar && !b.notified && isGoogleConfigured()) {
    try {
      await addToCalendar(event);
      onCalendar = true;
    } catch (err) {
      // It isn't shared with the website, say, or Google can't be reached.
      console.error("couldn't add a booking to the calendar; inviting her instead:", err);
    }
  }
  // An invite is the next best thing. It also goes straight to the calendar's own
  // address, so that it doesn't depend on Mackensie's public one being forwarded.
  const inbox = onCalendar ? undefined : calendarInbox();

  const [client, owner] = await Promise.all([
    b.confirmed ||
      sendEmail({
        to: [b.email],
        ...bookingClientEmail({ name: b.name, service: service.name, cost, when, where, byPhone }),
        icsContent: buildICS({
          ...event,
          uid,
          location: where,
          organizerEmail: site.email,
          attendeeName: b.name,
          attendeeEmails: [b.email],
        }),
        replyTo: site.email,
      }),
    b.notified ||
      sendEmail({
        to: inbox && inbox !== ownerEmail ? [ownerEmail, inbox] : [ownerEmail],
        ...bookingOwnerEmail({
          name: b.name,
          email: b.email,
          phone: b.phone,
          service: service.name,
          cost,
          payment: b.payment && paymentPage(b.payment, b.test),
          test: b.test,
          when,
          notes: [b.notes, b.source && `Source: ${b.source}`].filter(Boolean).join("\n"),
          onCalendar,
          clash,
        }),
        icsContent: onCalendar
          ? undefined
          : buildICS({
              ...event,
              uid,
              // Not from Mackensie's own address: that would make it her event, not an invite.
              organizerEmail: senderAddress,
              attendeeName: site.practitioner,
              attendeeEmails: [...new Set([site.email, inbox ?? ownerEmail])],
            }),
        replyTo: b.email,
      }),
    b.notified ||
      notifyAdmins({
        title: `New booking: ${b.name}`,
        body: [
          when,
          `${service.name}${b.gift ? ", gift certificate" : b.payment ? ", paid online" : ""}`,
          !onCalendar && "Not on your Google calendar yet.",
          b.source && `Via ${b.source}`,
        ]
          .filter(Boolean)
          .join("\n"),
        url: "/admin#bookings",
        tag: `booking-${b.id}`,
      }),
  ]);

  const now = new Date().toISOString();
  const done: Partial<Booking> = {
    ...(onCalendar && { onCalendar }),
    confirmed: b.confirmed ?? (client ? now : undefined),
    notified: b.notified ?? (owner ? now : undefined),
  };
  await changeBooking(b.id, (saved) => ({
    ...saved,
    ...done,
    // Mackensie has them now, and there's no need to keep them here.
    notes: done.notified && done.onCalendar ? undefined : saved.notes,
  })).catch((err) => console.error("booking confirmed, but not noted:", err));
  if (onCalendar) {
    await catchUpCalendar().catch((err) => console.error("couldn't catch up the calendar:", err));
  }
  return { ...b, ...done };
}

/**
 * Put the sessions ahead on the calendar that aren't on it yet: ones booked
 * before it was shared with the website, or while Google couldn't be reached.
 * Returns how many that was.
 */
export async function catchUpCalendar(): Promise<number> {
  const now = new Date().toISOString();
  const missing = (await listBookings()).filter(
    (b) => b.booked && !b.cancelled && !b.onCalendar && b.start > now && getService(b.serviceId),
  );
  const added: string[] = [];
  try {
    for (const b of missing) {
      const event = calendarEvent(b);
      // Mackensie may have added it herself, or accepted the invite. Just a
      // first name could be anyone's.
      const client = b.name.includes(" ") ? [b.email, b.name] : [b.email];
      if (!(await isOnCalendar(event, client))) await addToCalendar(event);
      added.push(b.id);
    }
  } finally {
    if (added.length) await markOnCalendar(added);
  }
  return added.length;
}

/** A link for adding a booking to Google's calendar by hand, unless it's on it. */
export const addByHandLink = (b: Booking) =>
  b.onCalendar || !getService(b.serviceId) ? undefined : calendarLink(calendarEvent(b));

/** Refunding a payment in Stripe also cancels its session, and gives back the coupon. */
export async function cancelRefundedBooking(payment: string): Promise<void> {
  const booking = (await listBookings()).find((b) => b.payment === payment);
  if (!booking || booking.cancelled) return;
  await cancelBooking(booking.id);
  if (booking.coupon && booking.start > new Date().toISOString()) {
    await returnCoupon(booking.coupon, booking.id);
  }
}

/** A certificate that's made usable again no longer covers the session it was used for. */
export async function cancelGiftBooking(code: string): Promise<void> {
  const now = new Date().toISOString();
  const booking = (await listBookings()).find(
    (b) => b.gift === code && !b.cancelled && b.start > now,
  );
  if (booking) await cancelBooking(booking.id);
}

/** Open a session's time again. */
export async function cancelBooking(id: string): Promise<void> {
  const now = new Date().toISOString();
  await changeBooking(id, (b) => ({ ...b, cancelled: b.cancelled ?? now }));
}
