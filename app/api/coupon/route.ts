import { NextResponse } from "next/server";
import { applyCode } from "@/lib/bookingDesk";
import { withCoupon } from "@/lib/couponShared";
import { giftCoupon } from "@/lib/giftShop";
import { Problem, failed } from "@/lib/problem";
import { getService } from "@/lib/site";
import { browserToken } from "@/lib/typed";

export const dynamic = "force-dynamic";

// GET /api/coupon?code=HOLIDAY20&service=massage-60        booking that session
// GET /api/coupon?code=HOLIDAY20&service=massage-60&gift=1 buying it as a gift
// → { code, price, off, gift } where `gift` means it's a gift certificate.
// Says nothing about whose certificate it is, or who has used a coupon.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const by = browserToken(q.get("by"));
  try {
    const service = getService(q.get("service") || "");
    if (!service) throw new Problem("Please choose a session.", 400);
    if (q.get("gift")) {
      const coupon = await giftCoupon(q.get("code"), by);
      return NextResponse.json({ code: coupon.code, ...withCoupon(coupon, service.price) });
    }
    const { price, off, coupon, gift } = await applyCode(q.get("code"), service, by);
    return NextResponse.json({ code: (coupon ?? gift)!.code, price, off, gift: Boolean(gift) });
  } catch (err) {
    return failed(
      err,
      "code check failed",
      "We couldn’t check that code just now. Please try again.",
      503,
    );
  }
}
