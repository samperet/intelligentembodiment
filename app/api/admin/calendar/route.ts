import { adminRoute } from "@/lib/adminRoute";
import { catchUpCalendar } from "@/lib/bookingDesk";
import { calendarAccess } from "@/lib/google";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// POST {} → whether bookings can go on Google's calendar. If so, any of the
// sessions ahead that aren't on it yet are added, and it says how many.
export const POST = adminRoute("calendar", async () => {
  const access = await calendarAccess();
  return { ...access, added: access.state === "on" ? await catchUpCalendar() : 0 };
});
