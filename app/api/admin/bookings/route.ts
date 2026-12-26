import { adminRoute, needsStorage, unknownAction } from "@/lib/adminRoute";
import { addByHandLink, cancelBooking } from "@/lib/bookingDesk";
import { endOf } from "@/lib/bookingShared";
import { listBookings } from "@/lib/bookings";

export const dynamic = "force-dynamic";

// POST { action: "list" }        → the sessions ahead, soonest first
// POST { action: "cancel", id }  → open its time again
export const POST = adminRoute("bookings", async (body) => {
  if (body.action === "cancel") {
    needsStorage();
    await cancelBooking(String(body.id));
  } else if (body.action !== "list") {
    throw unknownAction();
  }
  const now = new Date();
  return {
    bookings: (await listBookings())
      .filter((b) => b.booked && !b.cancelled && endOf(b) > now)
      .sort((a, b) => (a.start < b.start ? -1 : 1))
      .map((b) => ({ ...b, addLink: addByHandLink(b) })),
  };
});
