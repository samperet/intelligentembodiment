import { NextResponse } from "next/server";
import { getService } from "@/lib/site";
import { getAvailableSlots } from "@/lib/availability";
import { isGoogleConfigured } from "@/lib/google";
import { browserToken } from "@/lib/typed";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date");
  const serviceId = searchParams.get("service");

  if (!date || !serviceId) {
    return NextResponse.json(
      { error: "Missing date or service parameter." },
      { status: 400 },
    );
  }

  const service = getService(serviceId);
  if (!service) {
    return NextResponse.json({ error: "Unknown service." }, { status: 400 });
  }

  try {
    // A time this browser is paying for still shows as open to it.
    const by = browserToken(searchParams.get("by"));
    const slots = await getAvailableSlots(date, service, { by });
    return NextResponse.json({
      date,
      service: service.id,
      slots,
      // When Google isn't wired up yet, all working-hour slots show as open.
      calendarConnected: isGoogleConfigured(),
    });
  } catch (err) {
    console.error("availability error", err);
    return NextResponse.json(
      { error: "Could not load availability. Please try again." },
      { status: 500 },
    );
  }
}
