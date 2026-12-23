// Banners at the top of the website, for things like holiday specials: the
// parts shared by the browser and the server. Days are Eastern time, "2026-12-24".
import { formatDay } from "./time";

export type Repeat = "week" | "month" | "year";

export type Banner = {
  id: string;
  message: string;
  button?: { label: string; href: string };
  from: string; // first day it shows
  to?: string; // last day; none when it stays up until it's turned off
  repeat?: Repeat; // shows again, for as many days, every so often
  off?: boolean; // turned off by hand
  created: string; // ISO
};

export const BANNER_MAX = 200; // characters

const DAY = 24 * 60 * 60_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const addDays = (day: string, n: number) => new Date(at(day) + n * DAY).toISOString().slice(0, 10);

/** The same day some months later, or the last day of a month that's too short for it. */
function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** The first day of its nth time up. */
function start({ from, repeat }: Banner, n: number): string {
  if (repeat === "week") return addDays(from, 7 * n);
  return addMonths(from, n * (repeat === "year" ? 12 : 1));
}

/** When it last went up, if it has, and when it goes up next, if it will. */
export function bannerRuns(b: Banner, today: string): { last?: string; next?: string } {
  if (today < b.from) return { next: b.from };
  if (!b.repeat) return { last: b.from };
  const shortest = { week: 7, month: 28, year: 365 }[b.repeat];
  let n = Math.ceil((at(today) - at(b.from)) / DAY / shortest);
  while (start(b, n) > today) n -= 1;
  return { last: start(b, n), next: start(b, n + 1) };
}

/** The day it went up, if it's due to be up today. */
export function bannerSince(b: Banner, today: string): string | null {
  const { last } = bannerRuns(b, today);
  if (b.off || !last) return null;
  const days = b.to ? (at(b.to) - at(b.from)) / DAY : Infinity;
  return (at(today) - at(last)) / DAY <= days ? last : null;
}

/** The one to show today. When several are due, it's the one that went up last. */
export function bannerToday(banners: Banner[], today: string): Banner | null {
  const order = (b: Banner) => `${bannerSince(b, today)} ${b.created}`;
  const due = banners.filter((b) => bannerSince(b, today));
  return due.sort((a, b) => (order(a) < order(b) ? 1 : -1))[0] ?? null;
}

/** Whether it would go up again before it has come down. */
export const neverComesDown = (b: Banner) => Boolean(b.repeat && b.to && start(b, 1) <= b.to);

const nth = (day: string) => {
  const d = Number(day.slice(8));
  const ending = (d < 4 || d > 20) && ["", "st", "nd", "rd"][d % 10];
  return `the ${d}${ending || "th"}`;
};

/** "December 24, 2026 to January 2, 2027", "Every year, December 1 to December 25" */
export function bannerSchedule({ from, to, repeat }: Pick<Banner, "from" | "to" | "repeat">): string {
  const name = {
    once: (day: string) => formatDay(day, { month: "long", day: "numeric", year: "numeric" }),
    week: (day: string) => formatDay(day, { weekday: "long" }),
    month: nth,
    year: (day: string) => formatDay(day),
  }[repeat ?? "once"];
  if (!to) return `From ${name(from)} until it’s turned off`;
  const days = to === from ? name(from) : `${name(from)} to ${name(to)}`;
  return repeat ? `Every ${repeat}, ${days}` : days;
}
