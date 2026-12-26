import { google, type calendar_v3 } from "googleapis";
import type { CalendarAccess } from "./bookingShared";
import { TIMEZONE } from "./site";

export type BusyInterval = { start: Date; end: Date };

/** True when Google service-account credentials are present in the env. */
export function isGoogleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_EMAIL &&
      process.env.GOOGLE_PRIVATE_KEY &&
      process.env.GOOGLE_CALENDAR_ID,
  );
}

function getCalendarId(): string {
  return process.env.GOOGLE_CALENDAR_ID || "primary";
}

/** The calendar's own mailbox, where an invite lands on it. Only a person's main calendar has one. */
export function calendarInbox(): string | undefined {
  const id = getCalendarId();
  return id.includes("@") && !id.endsWith("calendar.google.com") ? id : undefined;
}

// How long to wait for Google, so that a booking never hangs on it.
const TIMEOUT = 5000;

function getAuth() {
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  // Private keys stored in env keep their newlines as literal "\n".
  const privateKey = (process.env.GOOGLE_PRIVATE_KEY || "").replace(
    /\\n/g,
    "\n",
  );
  if (!clientEmail || !privateKey) {
    throw new Error("Google service account credentials are not configured.");
  }
  return new google.auth.JWT({
    email: clientEmail,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/calendar"],
    transporterOptions: { timeout: TIMEOUT, retryConfig: { noResponseRetries: 0 } },
  });
}

// Kept, so that it only signs in now and then.
let client: calendar_v3.Calendar | undefined;

function getClient(): calendar_v3.Calendar {
  return (client ??= google.calendar({ version: "v3", auth: getAuth(), timeout: TIMEOUT }));
}

/**
 * Busy intervals on the practice calendar between two instants, or null if it
 * can't be read: the Google credentials are missing, or the call fails (bad
 * key, calendar not shared, API disabled, transient outage). That doesn't break
 * the booking page. The failure is logged, and the admin says what's wrong.
 */
export async function getBusyIntervals(
  timeMin: Date,
  timeMax: Date,
): Promise<BusyInterval[] | null> {
  if (!isGoogleConfigured()) return null;
  try {
    const calendar = getClient();
    const res = await calendar.freebusy.query({
      requestBody: {
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        timeZone: TIMEZONE,
        items: [{ id: getCalendarId() }],
      },
    });
    const cal = res.data.calendars?.[getCalendarId()];
    if (cal?.errors?.length) {
      // e.g. calendar not shared with the service account ("notFound").
      console.error("Google Calendar freebusy errors:", cal.errors);
      return null;
    }
    const busy = cal?.busy ?? [];
    return busy
      .filter((b) => b.start && b.end)
      .map((b) => ({ start: new Date(b.start!), end: new Date(b.end!) }));
  } catch (err) {
    console.error("Google Calendar freebusy failed; going by our own bookings:", err);
    return null;
  }
}

/** A session as it goes on the calendar. */
export type CalendarEvent = {
  /** Google's id for it, so that adding it twice still makes one. */
  id: string;
  summary: string;
  description: string;
  location: string;
  start: Date;
  end: Date;
};

const statusOf = (err: unknown) => Number((err as { code?: number | string })?.code);

/**
 * Put a session on the calendar. The client isn't added as a guest, which
 * Google doesn't allow here; they get an invite with their confirmation email.
 */
export async function addToCalendar(e: CalendarEvent): Promise<void> {
  try {
    await getClient().events.insert(
      {
        calendarId: getCalendarId(),
        requestBody: {
          id: e.id,
          summary: e.summary,
          description: e.description,
          location: e.location,
          start: { dateTime: e.start.toISOString(), timeZone: TIMEZONE },
          end: { dateTime: e.end.toISOString(), timeZone: TIMEZONE },
          reminders: {
            useDefault: false,
            overrides: [
              { method: "email", minutes: 24 * 60 },
              { method: "popup", minutes: 120 },
            ],
          },
        },
      },
      // Its id makes it safe to try again when Google stumbles.
      { retryConfig: { httpMethodsToRetry: ["POST"], retry: 3, noResponseRetries: 1 } },
    );
  } catch (err) {
    if (statusOf(err) !== 409) throw err; // 409: it's there already
  }
}

/**
 * Whether a session is on the calendar already, like when it was added by hand:
 * something at that time mentions one of these, and the time isn't free.
 */
export async function isOnCalendar(
  { start, end }: Pick<CalendarEvent, "start" | "end">,
  mentions: string[],
): Promise<boolean> {
  const { data } = await getClient().events.list({
    calendarId: getCalendarId(),
    timeMin: start.toISOString(),
    timeMax: end.toISOString(),
    singleEvents: true,
  });
  const mentioned = (data.items ?? []).some((e) => {
    if (!e.start?.dateTime) return false; // all day, like a birthday
    const text = JSON.stringify([e.summary, e.description, e.attendees]).toLowerCase();
    return mentions.some((mention) => text.includes(mention.toLowerCase()));
  });
  // An invite that hasn't been answered may leave its time free for others.
  return mentioned && Boolean((await getBusyIntervals(start, end))?.length);
}

/** A link that opens Google Calendar with a session filled in, ready to be saved by hand. */
export function calendarLink(e: CalendarEvent): string {
  const at = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: e.summary,
    dates: `${at(e.start)}/${at(e.end)}`,
    location: e.location,
    details: e.description.slice(0, 1500), // a link can only be so long
  })}`;
}

/** Whether bookings can be put on the calendar, going by what Google says the website may do with it. */
export async function calendarAccess(): Promise<CalendarAccess> {
  const calendar = getCalendarId();
  const about = { calendar, shareWith: process.env.GOOGLE_CLIENT_EMAIL ?? "" };
  if (!isGoogleConfigured()) return { ...about, state: "off" };
  try {
    const { data } = await getClient().events.list({
      calendarId: calendar,
      timeMin: new Date().toISOString(),
      maxResults: 1,
    });
    return { ...about, state: /^(writer|owner)/.test(data.accessRole ?? "") ? "on" : "readonly" };
  } catch (err: any) {
    // Google says a calendar isn't there when it hasn't been shared.
    if (statusOf(err) === 404) return { ...about, state: "unshared" };
    console.error("Google Calendar can't be reached:", err);
    return { ...about, state: "error", message: String(err?.message || err) };
  }
}
