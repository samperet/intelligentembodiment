// Server-only: the banners managed from Admin → Website Banner, kept privately in R2.
import { randomUUID } from "crypto";
import {
  BANNER_MAX,
  bannerSince,
  bannerToday,
  neverComesDown,
  type Banner,
  type Repeat,
} from "./bannerShared";
import { couponStage } from "./couponShared";
import { listCoupons } from "./coupons";
import { Problem } from "./problem";
import { getList, updateItem, updateList } from "./r2";
import { TIMEZONE, site } from "./site";
import { todayInTimeZone } from "./time";
import { checkedDay, line } from "./typed";

const BANNERS = "banners/banners.json";

/** Newest first. */
export async function listBanners(): Promise<Banner[]> {
  return (await getList<Banner>(BANNERS)).sort((a, b) => (a.created < b.created ? 1 : -1));
}

/** What the website shows. */
export type LiveBanner = Pick<Banner, "message" | "button"> & { since: string };

/** The banner to show right now, if there is one. */
export async function liveBanner(): Promise<LiveBanner | null> {
  const today = todayInTimeZone(TIMEZONE);
  const banner = bannerToday(await getList<Banner>(BANNERS), today);
  if (!banner) return null;
  const { message, button } = banner;
  return {
    message,
    button: button && { ...button, href: await withCouponIn(message, button.href) },
    since: bannerSince(banner, today)!,
  };
}

/** Have a link on this site fill in the coupon that the message mentions, if there is one. */
async function withCouponIn(message: string, href: string): Promise<string> {
  const url = new URL(href, site.origin);
  if (url.origin !== site.origin) return href;
  const words = message.split(/[^A-Z0-9]+/);
  const coupons = await listCoupons().catch(() => []);
  const coupon = coupons.find((c) => words.includes(c.code) && couponStage(c) === "active");
  if (coupon) url.searchParams.set("coupon", coupon.code);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** A page of this site ("/gift"), or an address anywhere else. */
function address(v: unknown): string {
  const typed = line(v, 500);
  if (/^\/(?!\/)/.test(typed)) return typed;
  try {
    const url = new URL(/^\w+:/.test(typed) ? typed : `https://${typed}`);
    if (url.protocol === "https:" && url.hostname.includes(".")) return url.href;
  } catch {
    /* not an address */
  }
  throw new Problem("Please check the address the button goes to.", 400);
}

const REPEATS: unknown[] = ["week", "month", "year"] satisfies Repeat[];

/** Save a new banner, or change the one with this id. */
export async function saveBanner(input: Record<string, unknown>): Promise<void> {
  const id = input.id ? String(input.id) : randomUUID();
  const message = line(input.message, BANNER_MAX);
  if (!message) throw new Problem("Please write the message.", 400);
  const label = line(input.label, 40);
  if (input.href && !label) throw new Problem("Please enter what the button says.", 400);
  const from = checkedDay(input.from);
  if (!from) throw new Problem("Please choose the first day.", 400);
  const banner: Banner = {
    id,
    message,
    button: input.href ? { label, href: address(input.href) } : undefined,
    from,
    to: checkedDay(input.to),
    repeat: REPEATS.includes(input.repeat) ? (input.repeat as Repeat) : undefined,
    created: new Date().toISOString(),
  };
  if (banner.to && banner.to < from) {
    throw new Problem("The last day is before the first day.", 400);
  }
  if (banner.repeat && !banner.to) {
    throw new Problem("Please choose the last day, so it knows how long to stay up.", 400);
  }
  if (neverComesDown(banner)) {
    throw new Problem(`To repeat every ${banner.repeat}, it has to be up for less time than that.`, 400);
  }
  await updateList<Banner>(
    BANNERS,
    (all) => {
      const old = all.find((b) => b.id === id);
      if (!old) return [...all, banner];
      return all.map((b) => (b === old ? { ...banner, off: old.off, created: old.created } : b));
    },
    (all) => all.some((b) => b.id === id && b.message === message && b.from === from),
  );
}

export async function turnBanner(id: string, on: boolean): Promise<void> {
  const off = on ? undefined : true;
  await updateItem<Banner>(BANNERS, (b) => b.id === id, (b) => ({ ...b, off }));
}

export async function deleteBanner(id: string): Promise<void> {
  await updateList<Banner>(
    BANNERS,
    (all) => all.filter((b) => b.id !== id),
    (all) => !all.some((b) => b.id === id),
  );
}
