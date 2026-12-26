// Bookings: the parts shared by the browser and the server.
import { dollars } from "./money";
import { TIMEZONE, getService, site } from "./site";

/** A session booked on the website, or a time held while someone pays for one. */
export type Booking = {
  id: string;
  serviceId: string;
  start: string; // ISO
  name: string;
  email: string;
  phone: string;
  notes?: string; // only kept until Mackensie has them, by email and on the calendar
  source?: string; // the campaign that brought them
  price: number; // dollars, after any coupon
  coupon?: string; // the coupon code used
  off?: number; // and what it took off
  gift?: string; // the gift certificate covering it
  by?: string; // their browser, so what they've started never stands in their own way
  checkout?: string; // their payment page, if they pay when they book
  until?: string; // held until then (ISO), while they're paying
  booked?: string; // when it was booked for good (ISO)
  claim?: string; // tells tries at booking it apart, when several land together
  payment?: string; // to find it in Stripe, "pi_…"
  test?: boolean; // paid with a test card, not money
  onCalendar?: boolean; // whether it's on Google's calendar
  confirmed?: string; // when the client was emailed (ISO)
  notified?: string; // when Mackensie was
  cancelled?: string; // ISO
};

/** How a session is paid for: before it's booked, afterwards, or not at all. */
export type Cost = {
  price: number;
  coupon?: string;
  off?: number;
  gift?: string;
  prepaid?: boolean;
};

export const costOf = ({ price, coupon, off, gift, payment }: Booking): Cost => ({
  price,
  coupon,
  off,
  gift,
  prepaid: Boolean(payment),
});

/** "$120 ($30 off with HOLIDAY20)", for a session that isn't covered by a certificate. */
export function costLabel({ price, coupon, off }: Cost): string {
  return `${price ? dollars(price) : "Free"}${coupon ? ` (${dollars(off ?? 0)} off with ${coupon})` : ""}`;
}

export function cancellationPolicy({ gift, price, prepaid }: Cost): string {
  const notice = "Please give at least 24 hours' notice to cancel or reschedule.";
  if (gift) return `${notice} Canceling with less than 24 hours' notice uses up your gift certificate.`;
  if (!price) return notice;
  return prepaid
    ? `${notice} Sessions canceled in time are refunded in full. With less than 24 hours' notice, your payment isn't refunded.`
    : site.cancellationPolicy;
}

/** "Thursday, December 31 at 10:00 AM" */
export function whenLabel(start: string | Date): string {
  const at = (options: Intl.DateTimeFormatOptions) =>
    new Date(start).toLocaleString("en-US", { timeZone: TIMEZONE, ...options });
  return `${at({ weekday: "long", month: "long", day: "numeric" })} at ${at({ hour: "numeric", minute: "2-digit" })}`;
}

export const endOf = (b: Pick<Booking, "serviceId" | "start">) =>
  new Date(Date.parse(b.start) + (getService(b.serviceId)?.durationMinutes ?? 0) * 60_000);

/** Whether the website can put bookings on Google's calendar. */
export type CalendarAccess = {
  /** "readonly" is shared, but not to make changes. "off" isn't set up at all. */
  state: "on" | "unshared" | "readonly" | "off" | "error";
  /** Which calendar, e.g. "someone@gmail.com". */
  calendar: string;
  /** Who it has to be shared with: the website's own Google address. */
  shareWith: string;
  /** What Google said, for "error". */
  message?: string;
};
