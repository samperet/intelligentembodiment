import { NextResponse } from "next/server";
import { cancelRefundedGift, completeGiftCheckout } from "@/lib/giftShop";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Stripe calls this when something is paid or refunded. The message is only a
// nudge: it says which payment to look at, and everything else is read from
// Stripe with our own key, so a forged one can't do anything.
// Any answer but a success makes Stripe try again, for up to three days.
export async function POST(request: Request) {
  const event = await request.json().catch(() => null);
  const id = event?.data?.object?.id;
  try {
    switch (event?.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const order = await completeGiftCheckout(id);
        if (order?.state === "paid" && order.waiting.length) {
          return NextResponse.json({ error: "Not everyone has been emailed yet." }, { status: 500 });
        }
        break;
      }
      case "charge.refunded":
        await cancelRefundedGift(id);
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("stripe webhook", event?.type, id, err);
    return NextResponse.json({ error: "Please try again." }, { status: 500 });
  }
}
