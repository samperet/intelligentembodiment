import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/adminAuth";
import { costOf, whenLabel } from "@/lib/bookingShared";
import { book } from "@/lib/bookingDesk";
import { serviceLocation } from "@/lib/office";
import { failed } from "@/lib/problem";
import { getService } from "@/lib/site";
import { originOf } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// POST { serviceId, start, name, email, phone, notes?, code?, source?, by? }
// `code` is a coupon or a gift certificate; `by` is the browser's own random name.
export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  try {
    const result = await book(body ?? {}, {
      origin: originOf(request),
      isAdmin: isAdminRequest(request),
    });
    if ("payAt" in result) {
      // Not a success, so a page from before this was added doesn't call it booked.
      return NextResponse.json(
        {
          url: result.payAt,
          error: "This session is paid for when it’s booked. Please refresh the page and try again.",
        },
        { status: 402 },
      );
    }
    const { booking } = result;
    const service = getService(booking.serviceId)!;
    return NextResponse.json({
      ok: true,
      when: whenLabel(booking.start),
      service: service.name,
      gift: booking.gift,
      cost: costOf(booking),
      // The booked client's own copy of where to go (never shown publicly).
      where: serviceLocation(service),
    });
  } catch (err) {
    return failed(
      err,
      "booking error",
      "We couldn’t complete your booking, and you haven’t been charged. Please try again, or call or text to book directly.",
    );
  }
}
