"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TIMEZONE } from "@/lib/site";

// What the admin sections have in common.

export async function adminApi(section: string, payload: unknown) {
  const res = await fetch(`/api/admin/${section}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export type Outcome = { ok: boolean; text: string };

/** What a section works with: loaded when it's opened, and fresh again after every action. */
export function useAdmin<T>(section: string) {
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const run = useCallback(
    async (payload: Record<string, unknown>): Promise<(T & Record<string, any>) | null> => {
      setBusy(true);
      setOutcome(null);
      try {
        const fresh = await adminApi(section, payload);
        setData(fresh);
        return fresh;
      } catch (e: any) {
        setOutcome({ ok: false, text: e.message });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [section],
  );

  useEffect(() => {
    const load = () => void run({ action: "list" });
    load();
    // Someone tapped a notification, so there's something new (see sw.js).
    navigator.serviceWorker?.addEventListener("message", load);
    return () => navigator.serviceWorker?.removeEventListener("message", load);
  }, [run]);

  return { data, busy, run, outcome, setOutcome };
}

/** How the last action went, brought into view, since what they pressed may be gone. */
export function OutcomeNote({ outcome }: { outcome: Outcome | null }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // Kept to itself: Chrome returns a promise here, which React would take for a clean-up.
    ref.current?.scrollIntoView({ block: "center" });
  }, [outcome]);
  return (
    outcome && (
      <p
        ref={ref}
        role="status"
        className={`rounded-lg px-4 py-3 font-sans text-[16px] ${
          outcome.ok ? "bg-sage-bg text-ink-700" : "bg-copper-50 text-copper-900"
        }`}
      >
        {outcome.text}
      </p>
    )
  );
}

/** Until a section has loaded, or instead of it when it can't be. */
export function Loading({ outcome }: { outcome: Outcome | null }) {
  return outcome ? (
    <OutcomeNote outcome={outcome} />
  ) : (
    <p className="font-sans text-[16px] text-ink-400">Loading…</p>
  );
}

export function NoStorage() {
  return (
    <p className="rounded-lg bg-copper-50 px-4 py-3 font-sans text-[16px] text-copper-900">
      Storage (R2) isn’t set up, so nothing can be saved here yet.
    </p>
  );
}

/** Something on a list, with how it stands in the corner. */
export function Item({
  title,
  status,
  tone,
  children,
}: {
  title: React.ReactNode;
  status: string;
  tone: keyof typeof TONES;
  children: React.ReactNode;
}) {
  return (
    <li className="rounded-lg border border-[color:var(--border)] bg-white px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 break-words font-serif text-[21px] lining-nums leading-tight text-ink-900">
          {title}
        </span>
        <span
          className={`flex-none rounded-full px-3 py-1 font-sans text-[12px] font-medium uppercase tracking-[0.12em] ${TONES[tone]}`}
        >
          {status}
        </span>
      </div>
      {children}
    </li>
  );
}

const TONES = {
  copper: "bg-copper-100 text-copper-900",
  indigo: "bg-indigo-100 text-indigo-700",
  sage: "bg-sage-bg text-sage",
  grey: "bg-ink-900/10 text-ink-500",
};

/** A choice shown as a card, with a radio button or a checkbox. */
export function ChoiceCard({
  title,
  note,
  ...input
}: { title: string; note?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 transition ${
        input.checked
          ? "border-copper-700 ring-1 ring-copper-700"
          : "border-[color:var(--border-strong)] hover:border-copper-700"
      }`}
    >
      <input {...input} className="mt-[5px] h-4 w-4 flex-none accent-[#A66B4E]" />
      <span>
        <span className="block font-serif text-[20px] leading-tight text-ink-900">{title}</span>
        {note && <span className="mt-1 block font-sans text-[15px] text-ink-500">{note}</span>}
      </span>
    </label>
  );
}

/** What can be done with something on a list. */
export function Actions({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 font-sans text-[15px]">{children}</div>
  );
}

export function Action(button: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...button} className={ACTION} />;
}

export const ACTION =
  "text-copper-800 underline underline-offset-4 transition hover:text-copper-900 disabled:opacity-50";

/** Copy something, saying so on the button that was pressed. */
export function CopyAction({ text, children }: { text: string; children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this:", text);
    }
  }
  return <Action onClick={copy}>{copied ? "Copied!" : children}</Action>;
}

/** "Dec 24, 2026" */
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { timeZone: TIMEZONE, dateStyle: "medium" });

/** "Thursday, December 31, 2026 at 10:00 AM" */
export const appointment = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    timeZone: TIMEZONE,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
