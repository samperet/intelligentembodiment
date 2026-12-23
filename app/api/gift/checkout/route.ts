import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/adminAuth";
import { GiftError } from "@/lib/gifts";
import { canBuyGifts } from "@/lib/giftSales";
import { originOf, startGiftCheckout } from "@/lib/giftShop";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

// POST { serviceId, toName, toEmail, fromName, message?, email } → { url } of the payment page
export async function POST(request: Request) {
  if (!canBuyGifts(isAdminRequest(request))) {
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
    return NextResponse.json({ url: await startGiftCheckout(body ?? {}, originOf(request)) });
  } catch (err) {
    if (err instanceof GiftError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("gift checkout", err);
    return NextResponse.json(
      {
        error: `We couldn’t open the payment page, and you haven’t been charged. Please try again in a moment, or call or text ${site.phone}.`,
      },
      { status: 502 },
    );
  }
}
