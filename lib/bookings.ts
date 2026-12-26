// Server-only: the sessions booked on the website, and the times held while
// someone is paying for one. They're kept privately in R2, so a time can't be
// given to two people even when Google's calendar isn't connected.
//
// Taking a booking, from the form to the confirmation, is in bookingDesk.ts.
import { endOf, type Booking } from "./bookingShared";
import type { BusyInterval } from "./google";
import { Problem } from "./problem";
import { getList, updateItem, updateList } from "./r2";

const BOOKINGS = "booking/bookings.json";
const DAY = 24 * 60 * 60_000;

export const listBookings = () => getList<Booking>(BOOKINGS);

/** Whether a booking keeps other people from having its time. */
function takesTime(b: Booking): boolean {
  return !b.cancelled && (!b.until || new Date(b.until) > new Date());
}

/**
 * A session on Google's calendar can be moved or removed there, so that's what
 * decides whether its time is free. Except for the first few minutes, when the
 * calendar may have been read just before it was added.
 */
const upToGoogle = (b: Booking) =>
  b.onCalendar && Date.now() - Date.parse(b.booked!) > 10 * 60_000;

/** A session's time, with the break that follows it. */
const span = (b: Booking, bufferMinutes: number): BusyInterval => ({
  start: new Date(b.start),
  end: new Date(endOf(b).getTime() + bufferMinutes * 60_000),
});

/**
 * The times these bookings take up, other than what this browser is paying for.
 * When Google's calendar can't be read, that includes the ones on it.
 */
export function bookedTimes(
  bookings: Booking[],
  o: { bufferMinutes: number; calendarRead: boolean; by?: string },
): BusyInterval[] {
  return bookings
    .filter((b) => takesTime(b) && !(o.calendarRead && upToGoogle(b)) && !isTheirHold(b, o.by))
    .map((b) => span(b, o.bufferMinutes));
}

/** Whether it's something this browser started paying for. */
export const isTheirHold = (b: Booking, by?: string) => Boolean(by && b.until && b.by === by);

export const timeTaken = () =>
  new Problem("Sorry, that time was just taken. Please choose another.", 409);

/**
 * Save a new booking or hold, in place of anything the same browser was paying
 * for before. Throws if its time has been taken in the meantime.
 */
export async function saveBooking(booking: Booking, bufferMinutes: number): Promise<void> {
  const mine = span(booking, bufferMinutes);
  await updateList<Booking>(
    BOOKINGS,
    (all) => {
      const others = all.filter((b) => b.id !== booking.id && !isTheirHold(b, booking.by));
      const clash = others.some((b) => {
        const theirs = span(b, bufferMinutes);
        return takesTime(b) && !upToGoogle(b) && theirs.start < mine.end && theirs.end > mine.start;
      });
      if (clash) throw timeTaken();
      return [...others.filter(worthKeeping), booking];
    },
    (all) => all.some((b) => b.id === booking.id),
  );
}

/** Stripe reports a payment for up to three days, and past sessions are kept for a month. */
const worthKeeping = (b: Booking) =>
  b.until
    ? Date.parse(b.until) > Date.now() - 4 * DAY
    : Date.parse(b.start) > Date.now() - 30 * DAY;

/**
 * Turn a hold into a booking, unless it is one already. When several tries land
 * together, they all get the same booking back.
 */
export async function claimBooking(
  id: string,
  book: (held: Booking | undefined) => Booking | undefined,
): Promise<Booking | undefined> {
  const it = (all: Booking[]) => all.find((b) => b.id === id);
  const all = await updateList<Booking>(
    BOOKINGS,
    (all) => {
      const held = it(all);
      const booked = held?.booked ? undefined : book(held);
      return booked ? [...all.filter((b) => b !== held), booked] : all;
    },
    (all) => Boolean(it(all)?.booked),
  );
  return it(all);
}

/** Note that these are on Google's calendar now, and what the client wrote with them. */
export async function markOnCalendar(ids: string[]): Promise<void> {
  await updateList<Booking>(
    BOOKINGS,
    (all) =>
      all.map((b) => (ids.includes(b.id) ? { ...b, onCalendar: true, notes: undefined } : b)),
    (all) => all.every((b) => b.onCalendar || !ids.includes(b.id)),
  );
}

export async function changeBooking(id: string, edit: (b: Booking) => Booking): Promise<void> {
  await updateItem<Booking>(BOOKINGS, (b) => b.id === id, edit);
}
