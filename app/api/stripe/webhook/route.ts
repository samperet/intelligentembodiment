import { NextResponse } from "next/server";
import { cancelRefundedBooking, completeBooking } from "@/lib/bookingDesk";
import { cancelRefundedGift, completeGiftCheckout } from "@/lib/giftShop";
import { refundedPayment, type CheckoutKind } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Stripe calls this when something is paid or refunded. The message is only a
// nudge: it says which payment to look at, and everything else is read from
// Stripe with our own key, so a forged one can't do anything.
// Any answer but a success makes Stripe try again, for up to three days.
export async function POST(request: Request) {
  const event = await request.json().catch(() => null);
  const { id, metadata } = event?.data?.object ?? {};
  try {
    switch (event?.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        if (!(await everyoneKnows(id, metadata?.kind))) {
          return NextResponse.json({ error: "Not everyone has been emailed yet." }, { status: 500 });
        }
        break;
      case "charge.refunded": {
        const payment = await refundedPayment(id);
        if (payment) await Promise.all([cancelRefundedGift(payment), cancelRefundedBooking(payment)]);
      }
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("stripe webhook", event?.type, id, err);
    return NextResponse.json({ error: "Please try again." }, { status: 500 });
  }
}

/** Carry on with something that's been paid for. False while anyone still has to be emailed. */
async function everyoneKnows(id: unknown, kind: CheckoutKind | undefined): Promise<boolean> {
  if (kind === "booking") {
    const order = await completeBooking(id);
    return order?.state !== "paid" || !order.waiting;
  }
  const order = await completeGiftCheckout(id);
  return order?.state !== "paid" || order.waiting.length === 0;
}
