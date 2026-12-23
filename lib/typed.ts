// Tidying and checking what people type into the site's forms.
import { Problem } from "./problem";
import { parseISODate } from "./time";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** One line of text: trimmed, without line breaks, and no longer than `max`. */
export const line = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Text that can run over several lines. */
export const paragraphs = (v: unknown, max: number) =>
  typeof v === "string"
    ? v.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max)
    : "";

export function checkedEmail(v: unknown, problem = "Please enter a valid email."): string {
  const email = line(v, 200);
  if (!EMAIL_RE.test(email)) throw new Problem(problem, 400);
  return email;
}

/** A day from a date field, "2026-12-24", or undefined if it was left empty. */
export function checkedDay(v: unknown): string | undefined {
  if (!v) return undefined;
  const parts = typeof v === "string" ? parseISODate(v) : null;
  const real = parts && new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  if (real?.toISOString().slice(0, 10) !== v) throw new Problem("Please check the dates.", 400);
  return v as string;
}

/** The random name a browser gives itself, so its own unfinished payments can be told apart. */
export const browserToken = (v: unknown) =>
  typeof v === "string" && /^[\w-]{16,64}$/.test(v) ? v : undefined;
