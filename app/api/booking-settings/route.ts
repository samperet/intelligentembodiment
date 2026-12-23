import { NextResponse } from "next/server";
import { getBookingSettings } from "@/lib/r2";

export const dynamic = "force-dynamic";

// Public, read-only. The booking form uses these to decide which sessions and
// days can be booked, and how far ahead.
export async function GET() {
  const settings = await getBookingSettings();
  return NextResponse.json({ settings });
}
