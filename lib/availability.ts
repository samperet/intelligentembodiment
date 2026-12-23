import {
  TIMEZONE,
  hoursForWeekday,
  isServiceBookable,
  type BookingSettings,
  type Service,
} from "./site";
import {
  dayInTimeZone,
  parseISODate,
  weekdayInTimeZone,
  zonedWallTimeToUtc,
  formatInTimeZone,
} from "./time";
import { bookedTimes, listBookings } from "./bookings";
import { endOf, type Booking } from "./bookingShared";
import { getBusyIntervals, type BusyInterval } from "./google";
import { getBookingSettings } from "./r2";

export type Slot = {
  /** UTC ISO start instant. */
  start: string;
  /** UTC ISO end instant (session only, excludes buffer). */
  end: string;
  /** Human label in practice-local time, e.g. "9:30 AM". */
  label: string;
};

function overlaps(
  aStart: Date,
  aEnd: Date,
  intervals: BusyInterval[],
): boolean {
  return intervals.some((b) => aStart < b.end && aEnd > b.start);
}

/**
 * What's already on between two times: on Google's calendar, or booked here.
 * What the browser `by` is paying for itself doesn't count.
 */
async function busyTimes(
  from: Date,
  to: Date,
  cfg: BookingSettings,
  by?: string,
): Promise<BusyInterval[]> {
  const [calendar, bookings] = await Promise.all([
    getBusyIntervals(from, to),
    listBookings().catch((err) => {
      // Booking a time checks this again, so the page can still show the day.
      console.error("bookings can't be read; showing times without them:", err);
      return [];
    }),
  ]);
  const booked = bookedTimes(bookings, {
    bufferMinutes: cfg.bufferMinutes,
    calendarRead: calendar !== null,
    by,
  });
  return [...(calendar ?? []), ...booked];
}

/**
 * Available start times for a given local date and session duration.
 * Filters out slots that: fall outside the configured working hours/days,
 * start too soon (min lead time), or collide with existing calendar events
 * (+buffer). Availability parameters come from the admin-editable settings.
 */
export async function getAvailableSlots(
  dateStr: string,
  service: Pick<Service, "durationMinutes" | "category">,
  { now = new Date(), by }: { now?: Date; by?: string } = {},
): Promise<Slot[]> {
  const parsed = parseISODate(dateStr);
  if (!parsed) return [];

  const cfg = await getBookingSettings();
  if (!isServiceBookable(service, cfg)) return [];

  const durationMinutes = service.durationMinutes;
  // Weekday of the date in practice time (noon avoids DST edges).
  const weekday = weekdayInTimeZone(
    zonedWallTimeToUtc({ ...parsed, hour: 12, minute: 0 }, TIMEZONE),
    TIMEZONE,
  );
  if (!cfg.weekdays.includes(weekday)) return [];

  // This day's hours, in minutes after midnight.
  const hours = hoursForWeekday(cfg, weekday);
  const at = (minutes: number) =>
    zonedWallTimeToUtc(
      { ...parsed, hour: Math.floor(minutes / 60), minute: minutes % 60 },
      TIMEZONE,
    );
  const dayOpen = at(hours.start);
  const dayClose = at(hours.end);

  const busy = await busyTimes(dayOpen, dayClose, cfg, by);
  const minStart = new Date(now.getTime() + cfg.minLeadHours * 60 * 60 * 1000);

  const slots: Slot[] = [];

  for (
    let offset = hours.start;
    offset + durationMinutes <= hours.end;
    offset += cfg.slotIntervalMinutes
  ) {
    const start = at(offset);
    const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
    const endWithBuffer = new Date(
      end.getTime() + cfg.bufferMinutes * 60 * 1000,
    );

    if (start < minStart) continue;
    if (overlaps(start, endWithBuffer, busy)) continue;

    slots.push({
      start: start.toISOString(),
      end: end.toISOString(),
      label: formatInTimeZone(start, TIMEZONE, {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }),
    });
  }

  return slots;
}

/** Whether a time can still be booked, checked right before it is. */
export async function isSlotStillOpen(
  start: Date,
  service: Pick<Service, "durationMinutes" | "category">,
  by?: string,
): Promise<boolean> {
  // Taking an hour over the form doesn't cost anyone their time.
  const now = new Date(Date.now() - 60 * 60_000);
  const slots = await getAvailableSlots(dayInTimeZone(start, TIMEZONE), service, { now, by });
  return slots.some((slot) => slot.start === start.toISOString());
}

/** Whether something else is on at the time of a session, on the calendar or booked here. */
export async function hasClash(booking: Booking): Promise<boolean> {
  const [start, end] = [new Date(booking.start), endOf(booking)];
  const [calendar, bookings] = await Promise.all([getBusyIntervals(start, end), listBookings()]);
  const others = bookings.filter((b) => b.id !== booking.id);
  const booked = bookedTimes(others, { bufferMinutes: 0, calendarRead: calendar !== null });
  return overlaps(start, end, [...(calendar ?? []), ...booked]);
}
