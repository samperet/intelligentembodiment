"use client";

import { useEffect } from "react";
import type { CalendarAccess } from "@/lib/bookingShared";
import { CopyAction, Loading, OutcomeNote, useAdmin } from "./AdminKit";

type Calendar = CalendarAccess & {
  /** How many sessions were just added to it, that weren't on it yet. */
  added: number;
};

/** Whether bookings get to Google's calendar, and what to do about it if they don't. */
export function AdminCalendar({ onAdded }: { onAdded: () => void }) {
  const { data, busy, run, outcome, setOutcome } = useAdmin<Calendar>("calendar");

  useEffect(() => {
    if (data?.added) onAdded();
  }, [data, onAdded]);

  if (!data) return <Loading outcome={outcome} />;
  const { state, calendar, shareWith, added } = data;

  if (state === "on") {
    return (
      <p className="break-words font-sans text-[16px] leading-[1.55] text-ink-700">
        Every booking goes on your Google calendar, {calendar}.
        {added === 1 && " The one that was missing has just been added."}
        {added > 1 && ` The ${added} that were missing have just been added.`}
      </p>
    );
  }

  async function check() {
    const now = await run({ action: "list" });
    if (now && now.state !== "on") {
      setOutcome({ ok: false, text: "Not yet: the website still can’t add to the calendar." });
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-copper-300 bg-copper-50 px-6 py-5 font-sans text-[16px] leading-[1.6] text-ink-700">
      <h2 className="font-serif text-[24px] leading-tight text-ink-900">
        Bookings aren’t reaching your Google calendar
      </h2>
      {state === "unshared" && (
        <>
          <p>
            Share the calendar with the website once, and every booking goes on it by itself,
            including the ones already made. The website also stops offering times when you’re busy.
          </p>
          <ol className="list-decimal space-y-2 pl-5 marker:text-copper-900">
            <li>
              On a computer, open{" "}
              <a
                href="https://calendar.google.com"
                target="_blank"
                rel="noopener"
                className="text-copper-800 underline"
              >
                Google Calendar
              </a>
              , signed in as <strong className="break-words">{calendar}</strong>.
            </li>
            <li>
              On the left, under <strong>My calendars</strong>, point to
              your calendar. Click the three dots next to it, then{" "}
              <strong>Settings and sharing</strong>.
            </li>
            <li>
              On the left, click <strong>Shared with</strong>, then{" "}
              <strong>Add people and groups</strong>.
            </li>
            <li>
              Add this address: <strong className="break-words">{shareWith}</strong>{" "}
              <CopyAction text={shareWith}>Copy</CopyAction>
            </li>
            <li>
              Choose <strong>Make changes and see event details</strong>,
              then click <strong>Send</strong>.
            </li>
          </ol>
        </>
      )}
      {state === "readonly" && (
        <p className="break-words">
          The website can see the calendar {calendar}, but can’t add to it. On a computer, open that
          calendar’s settings in Google Calendar. Under <strong>Shared with</strong>, find{" "}
          <strong>{shareWith}</strong> and choose{" "}
          <strong>Make changes and see event details</strong>.
        </p>
      )}
      {state === "off" && (
        <p>
          The connection isn’t set up. The website needs GOOGLE_CLIENT_EMAIL, GOOGLE_PRIVATE_KEY and
          GOOGLE_CALENDAR_ID in its Vercel settings.
        </p>
      )}
      {state === "error" && (
        <p className="break-words">
          Google can’t be reached right now. Bookings still come in, and go on the calendar once it
          can. ({data.message})
        </p>
      )}
      <button type="button" disabled={busy} onClick={check} className="btn btn-primary btn-md">
        {busy ? "Checking…" : "Check again"}
      </button>
      <OutcomeNote outcome={outcome} />
    </div>
  );
}
