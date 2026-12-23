// Coupon codes: the parts shared by the browser and the server.
import { dollars } from "./money";
import { TIMEZONE, type ServiceCategory } from "./site";
import { todayInTimeZone } from "./time";

/** What a coupon can be used on: booking a session, or buying a gift certificate. */
export type CouponFor = ServiceCategory | "gift";

export const COUPON_FOR: Record<CouponFor, string> = {
  massage: "Massage sessions",
  phone: "Medical intuition consults",
  gift: "Gift certificates",
};

export type CouponUse = {
  id: string; // the booking or gift certificate it went to
  at: string; // ISO
  name: string;
  what: string; // "Massage Session"
  off: number; // dollars
  by?: string; // their browser, so going back and paying again isn't a second use
  // Only while they're still paying:
  until?: string; // counts until then (ISO); once they've paid, it counts for good
  checkout?: string; // their payment page
};

export type Coupon = {
  code: string; // "HOLIDAY20"
  percent?: number; // off the price, or
  amount?: number; // dollars off
  for: CouponFor[];
  limit?: number; // times it can be used: 1 for a one-time coupon, none for any number
  from?: string; // first day it works, "2026-12-24"
  to?: string; // last day it works
  off?: boolean; // turned off by hand
  created: string; // ISO
  uses: CouponUse[];
};

/** Whether a use counts: it's paid for, or still being paid. */
export const counts = (u: CouponUse) => !u.until || new Date(u.until) > new Date();

export type CouponStage = "active" | "upcoming" | "ended" | "used" | "off";

/** Where a coupon stands today. */
export function couponStage(c: Coupon): CouponStage {
  const today = todayInTimeZone(TIMEZONE);
  if (c.off) return "off";
  if (c.limit && c.uses.filter(counts).length >= c.limit) return "used";
  if (c.to && c.to < today) return "ended";
  return c.from && c.from > today ? "upcoming" : "active";
}

/** "20% off", "$25 off" */
export const couponValue = (c: Pick<Coupon, "percent" | "amount">) =>
  c.percent ? `${c.percent}% off` : `${dollars(c.amount ?? 0)} off`;

/** What a price comes to with a coupon, and how much that takes off, in dollars. */
export function withCoupon(
  c: Pick<Coupon, "percent" | "amount">,
  full: number,
): { price: number; off: number } {
  const offCents = c.percent ? full * c.percent : (c.amount ?? 0) * 100;
  const cents = Math.round(full * 100 - offCents);
  // Stripe can't charge less than 50 cents.
  return cents < 50
    ? { price: 0, off: full }
    : { price: cents / 100, off: Math.round(full * 100 - cents) / 100 };
}

/** "holiday 20" → "HOLIDAY20", or null if it can't be a coupon code. */
export function normalizeCoupon(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length >= 3 && code.length <= 20 ? code : null;
}
