import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/adminAuth";
import { buyGift } from "@/lib/giftShop";
import { canPay } from "@/lib/payments";
import { failed } from "@/lib/problem";
import { site } from "@/lib/site";
import { originOf } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// POST { serviceId, toName, toEmail, fromName, message?, email, coupon?, by? }
// → { url } of the payment page, or of the thank-you page if a coupon covers it all
export async function POST(request: Request) {
  if (!canPay(isAdminRequest(request))) {
    return NextResponse.json(
      { error: `Gift certificates aren’t on sale online right now. Please call or text ${site.phone}.` },
      { status: 503 },
    );
  }
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  try {
    return NextResponse.json({ url: await buyGift(body ?? {}, originOf(request)) });
  } catch (err) {
    return failed(
      err,
      "gift checkout",
      `We couldn’t open the payment page, and you haven’t been charged. Please try again in a moment, or call or text ${site.phone}.`,
      502,
    );
  }
}
