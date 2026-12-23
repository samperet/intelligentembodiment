// Server-only: whether gift certificates are for sale on the website. Kept apart
// from giftShop.ts so pages that only link to the shop don't load Stripe.
//
// Requires env STRIPE_API, plus storage (R2) and email (Resend), since a
// certificate that can't be saved or sent shouldn't be paid for.
import { isEmailConfigured } from "./email";
import { isR2Configured } from "./r2";

export type GiftSales = "on" | "test" | "off";

/** Stripe’s secret key. STRIPE_SECRET_KEY, the name in Stripe’s own guides, works too. */
export const stripeKey = () =>
  (process.env.STRIPE_API || process.env.STRIPE_SECRET_KEY || "").trim();

/** "test" means Stripe's test mode, where only test cards work. */
export function giftSales(): GiftSales {
  if (!isR2Configured() || !isEmailConfigured()) return "off";
  if (/^[rs]k_live_/.test(stripeKey())) return "on";
  return /^[rs]k_test_/.test(stripeKey()) ? "test" : "off";
}

/** Test cards aren't money, so in test mode only a signed-in admin can buy. */
export function canBuyGifts(isAdmin: boolean): boolean {
  return giftSales() === "on" || (giftSales() === "test" && isAdmin);
}
