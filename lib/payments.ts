// Server-only: whether people can pay on the website, for gift certificates and
// for sessions that are paid for when they're booked. Kept apart from stripe.ts
// so pages that only link to the shop don't load Stripe.
//
// Requires env STRIPE_API, plus storage (R2) and email (Resend), since nothing
// should be paid for that can't be saved or confirmed.
import { isEmailConfigured } from "./email";
import { isR2Configured } from "./r2";

export type Payments = "on" | "test" | "off";

/** Stripe’s secret key. STRIPE_SECRET_KEY, the name in Stripe’s own guides, works too. */
export const stripeKey = () =>
  (process.env.STRIPE_API || process.env.STRIPE_SECRET_KEY || "").trim();

/** "test" means Stripe's test mode, where only test cards work. */
export function payments(): Payments {
  if (!isR2Configured() || !isEmailConfigured()) return "off";
  if (/^[rs]k_live_/.test(stripeKey())) return "on";
  return /^[rs]k_test_/.test(stripeKey()) ? "test" : "off";
}

/** Test cards aren't money, so in test mode only a signed-in admin can pay. */
export function canPay(isAdmin: boolean): boolean {
  return payments() === "on" || (payments() === "test" && isAdmin);
}
