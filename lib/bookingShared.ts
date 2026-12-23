// Bookings: the parts shared by the browser and the server.
import { dollars } from "./money";
import { TIMEZONE, TIMEZONE_NAME, getService, site } from "./site";
import { dayInTimeZone, formatInTimeZone } from "./time";

/** A session booked on the website, or a time held while someone pays for one. */
export type Booking = {
  id: string;
  serviceId: string;
  start: string; // ISO
  name: string;
  email: string;
  phone: string;
  timeZone?: string; // where they are ("Asia/Tokyo"), for a call
  notes?: string; // only kept until Mackensie has been sent them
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

const clock = (at: Date, timeZone: string) =>
  formatInTimeZone(at, timeZone, { hour: "numeric", minute: "2-digit" });

const longDay = (at: Date, timeZone: string) =>
  formatInTimeZone(at, timeZone, { weekday: "long", month: "long", day: "numeric" });

/**
 * "Thursday, December 31 at 2:00 PM Eastern time". For a call, `timeZone` is
 * where the client is, and their own time follows: "(11:00 AM your time)".
 */
export function whenLabel(start: string | Date, timeZone?: string): string {
  const at = new Date(start);
  const yours = yourTime(at, timeZone);
  return `${longDay(at, TIMEZONE)} at ${clock(at, TIMEZONE)} ${TIMEZONE_NAME} time${yours ? ` (${yours})` : ""}`;
}

/**
 * When a call starts by the client's own clock: "11:00 AM your time", or "Friday,
 * January 1 at 4:00 AM your time" if it's another day there ("Fri 4:00 AM your
 * time" if `brief`). Undefined if their clock says the same as ours.
 */
export function yourTime(
  start: string | Date,
  timeZone: string | undefined,
  { brief = false } = {},
): string | undefined {
  if (!timeZone) return undefined;
  const at = new Date(start);
  const time = `${clock(at, timeZone)} your time`;
  if (dayInTimeZone(at, timeZone) !== dayInTimeZone(at, TIMEZONE)) {
    return brief
      ? `${formatInTimeZone(at, timeZone, { weekday: "short" })} ${time}`
      : `${longDay(at, timeZone)} at ${time}`;
  }
  return clock(at, timeZone) === clock(at, TIMEZONE) ? undefined : time;
}

/** For pages and HTML emails, so that no line ends between "2:00" and "PM". */
export const unbroken = (label: string) => label.replace(/ (?=[AP]M\b)/g, "\u00a0");

export const endOf = (b: Pick<Booking, "serviceId" | "start">) =>
  new Date(Date.parse(b.start) + (getService(b.serviceId)?.durationMinutes ?? 0) * 60_000);
