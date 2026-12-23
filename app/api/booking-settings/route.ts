import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/adminAuth";
import { canPay } from "@/lib/payments";
import { getBookingSettings } from "@/lib/r2";

export const dynamic = "force-dynamic";

// Public, read-only. The booking form uses these to decide which sessions and
// days can be booked, and whether sessions paid for in advance can be.
export async function GET(request: Request) {
  const settings = await getBookingSettings();
  return NextResponse.json({ settings, canPay: canPay(isAdminRequest(request)) });
}
