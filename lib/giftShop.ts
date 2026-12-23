// Server-only: selling gift certificates on the website (/gift), paid for
// through Stripe. Whether they're for sale at all is decided in payments.ts.
import { withCoupon, type Coupon, type CouponUse } from "./couponShared";
import { keepCouponUse, returnCoupon, usableCoupon, useCoupon } from "./coupons";
import { sendEmail } from "./email";
import { giftBuyerEmail, giftSoldEmail } from "./emails";
import { addGift, changeGift, giftDetails, listGifts, newGiftCode, sendGift } from "./gifts";
import { giftIssued, type Gift } from "./giftShared";
import { dollars } from "./money";
import { Problem } from "./problem";
import { sendPushToAdmins } from "./push";
import { getBookingSettings } from "./r2";
import { getService, giftServices, site } from "./site";
import { closeCheckout, openCheckout, readCheckout } from "./stripe";
import { browserToken, checkedEmail } from "./typed";

/** A coupon for buying a gift certificate. Throws if it isn't one. */
export async function giftCoupon(input: unknown, by?: string): Promise<Coupon> {
  const coupon = await usableCoupon(input, "gift", by);
  if (!coupon) throw new Problem("We couldn’t find that code. Please check it.", 404);
  return coupon;
}

const couponUse = (code: string, serviceId: string, name: string, off: number): CouponUse => ({
  id: code,
  at: new Date().toISOString(),
  name,
  what: `Gift certificate: ${getService(serviceId)?.name ?? serviceId}`,
  off,
});

/**
 * Buy a certificate. Returns the page to go to next: Stripe's, to pay, or the
 * thank-you page when a coupon covers all of it.
 */
export async function buyGift(input: Record<string, unknown>, origin: string): Promise<string> {
  const details = giftDetails(input);
  const { serviceId, toName, toEmail, fromName, message } = details;
  if (!fromName) throw new Problem("Please enter your name.", 400);
  const email = checkedEmail(input.email, "Please check your email address.");
  const service = giftServices(await getBookingSettings()).find((s) => s.id === serviceId);
  if (!service) {
    throw new Problem(
      `That session isn’t available as a gift right now. Please choose another, or call or text ${site.phone}.`,
      409,
    );
  }

  const by = browserToken(input.by);
  const coupon = input.coupon ? await giftCoupon(input.coupon, by) : null;
  const { price, off } = coupon ? withCoupon(coupon, service.price) : { price: service.price, off: 0 };
  const code = await newGiftCode();
  const use = couponUse(code, serviceId, fromName, off);

  if (coupon && price === 0) {
    await useCoupon(coupon, "gift", { ...use, by });
    const { gift } = await addGift({
      ...details,
      code,
      created: use.at,
      status: "active",
      purchase: { amount: 0, coupon: coupon.code, off, name: fromName, email },
    }).catch(async (err) => {
      await returnCoupon(coupon.code, code).catch(() => {});
      throw err;
    });
    await emailedOrder(gift, true);
    return `${origin}/gift/thank-you?gift=${gift.id}`;
  }

  const checkout = await openCheckout({
    origin,
    kind: "gift-certificate",
    email,
    name: `Gift certificate: ${service.name}`,
    description: `For ${toName}, from ${fromName}${coupon ? `. ${dollars(off)} off with ${coupon.code}` : ""}`,
    image: "/imagery/gift-certificate.jpg",
    price,
    listedAs: `Gift certificate ${code}: ${service.name} for ${toName}`,
    // All the certificate needs. Nothing is saved on our side until it's paid for.
    metadata: {
      code,
      serviceId,
      toName,
      toEmail,
      fromName,
      message,
      ...(coupon && { coupon: coupon.code, off: String(off) }),
    },
    hold: Boolean(coupon),
    success: "/gift/thank-you",
    cancel: "/gift",
  });
  if (coupon) {
    const paying = { ...use, by, checkout: checkout.id, until: checkout.until };
    await useCoupon(coupon, "gift", paying).catch(async (err) => {
      // Nobody has seen this payment page, so it's fine if it can't be closed.
      await closeCheckout(checkout.id).catch(() => {});
      throw err;
    });
  }
  return checkout.url;
}

/** Everyone who hears about a sale. */
type Reader = "recipient" | "buyer" | "owner";

export type GiftOrder =
  | {
      state: "paid";
      gift: Gift;
      /** Who hasn't been emailed yet. */
      waiting: Reader[];
      /** Whether that was tried just now, so anyone waiting couldn't be reached. */
      tried: boolean;
    }
  /** "processing" is a bank payment that hasn't cleared yet. */
  | { state: "processing" | "unpaid" };

/**
 * Turn a paid checkout into its certificate, and email it. Stripe's notice and
 * the buyer's return both lead here, often at the same moment, so however many
 * times it runs there is one certificate and one set of emails. Null if the
 * checkout isn't one of ours.
 */
export async function completeGiftCheckout(id: unknown): Promise<GiftOrder | null> {
  const paid = await readCheckout(id, "gift-certificate");
  if (paid?.state !== "paid") return paid;

  const { code, serviceId, toName, toEmail, fromName, message, coupon } = paid.metadata;
  const off = Number(paid.metadata.off) || undefined;
  const now = new Date().toISOString();
  const { gift, added } = await addGift({
    code, // chosen before the payment, so every run makes the same certificate
    serviceId,
    toName,
    toEmail,
    fromName,
    message,
    created: now,
    status: paid.refunded ? "void" : "active",
    purchase: {
      payment: paid.payment,
      amount: paid.amount,
      coupon,
      off,
      name: paid.name || fromName,
      email: paid.email,
      test: paid.test || undefined,
      refunded: paid.refunded ? now : undefined,
    },
  });
  if (coupon && !gift.purchase?.refunded) {
    await keepCouponUse(coupon, couponUse(code, serviceId, fromName, off ?? 0));
  }
  return emailedOrder(gift, added);
}

/** The order for a certificate that a coupon covered, by the id only its buyer was given. */
export async function freeGiftOrder(id: unknown): Promise<GiftOrder | null> {
  const gift = (await listGifts()).find(
    (g) => typeof id === "string" && g.id === id && g.purchase && !g.purchase.payment,
  );
  return gift ? emailedOrder(gift, false) : null;
}

/** Email an order, unless that's been done or is being done right now. */
async function emailedOrder(gift: Gift, added: boolean): Promise<GiftOrder> {
  if (gift.status !== "active") return { state: "paid", gift, waiting: [], tried: false };
  // Whoever added it sends the emails. A minute later that's long over, so
  // anyone who couldn't be reached is tried again.
  const tried = added || Date.now() - Date.parse(gift.created) > 60_000;
  return { state: "paid", gift, waiting: tried ? await sendGiftEmails(gift) : unreached(gift), tried };
}

function unreached({ sent, purchase }: Gift): Reader[] {
  const reached = { recipient: sent, buyer: purchase?.confirmed, owner: purchase?.notified };
  return (Object.keys(reached) as Reader[]).filter((r) => !reached[r]);
}

/** Email everyone who hasn't been yet. Returns those who still couldn't be. */
async function sendGiftEmails(gift: Gift): Promise<Reader[]> {
  const waiting = unreached(gift);
  if (waiting.length === 0) return [];
  const purchase = gift.purchase!;
  const service = getService(gift.serviceId)!;
  const reach = async (reader: Reader, send: () => Promise<boolean>) =>
    !waiting.includes(reader) || (await send());

  const recipient = await reach("recipient", () => sendGift(gift));
  const sale = { ...gift, purchase, service, issued: giftIssued(gift), delivered: recipient };
  const [buyer, owner] = await Promise.all([
    reach("buyer", () =>
      sendEmail({ to: [purchase.email], ...giftBuyerEmail(sale), replyTo: site.email }),
    ),
    reach("owner", async () => {
      const [emailed] = await Promise.all([
        sendEmail({
          to: [process.env.OWNER_EMAIL || site.email],
          ...giftSoldEmail(sale),
          replyTo: purchase.email,
        }),
        sendPushToAdmins({
          title: `Gift certificate sold · ${service.name}`,
          body: `${purchase.name} for ${gift.toName} · ${dollars(purchase.amount)}`,
          url: "/admin",
          tag: `gift-${gift.code}`,
        }),
      ]);
      return emailed;
    }),
  ]);

  const now = new Date().toISOString();
  await changeGift(gift.code, (g) => ({
    ...g,
    sent: g.sent ?? (recipient ? now : undefined),
    purchase: {
      ...g.purchase!,
      confirmed: g.purchase!.confirmed ?? (buyer ? now : undefined),
      notified: g.purchase!.notified ?? (owner ? now : undefined),
    },
  })).catch((err) => console.error("gift sale emails sent, but not noted:", err));
  const reached = { recipient, buyer, owner };
  return waiting.filter((r) => !reached[r]);
}

/** Refunding a payment in Stripe also cancels its certificate, unless it's been used. */
export async function cancelRefundedGift(payment: string): Promise<void> {
  const gift = (await listGifts()).find((g) => g.purchase?.payment === payment);
  if (!gift || gift.purchase?.refunded) return;
  const now = new Date().toISOString();
  await changeGift(gift.code, (g) => ({
    ...g,
    status: g.status === "active" ? "void" : g.status,
    purchase: { ...g.purchase!, refunded: now },
  }));
  if (gift.purchase?.coupon && gift.status !== "used") {
    await returnCoupon(gift.purchase.coupon, gift.code);
  }
}
