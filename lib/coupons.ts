// Server-only: coupon codes, for booking a session or buying a gift certificate.
// They're kept privately in R2 and managed from Admin → Coupon Codes.
import { randomInt } from "crypto";
import {
  COUPON_FOR,
  counts,
  couponStage,
  normalizeCoupon,
  type Coupon,
  type CouponFor,
  type CouponUse,
} from "./couponShared";
import { findGift } from "./gifts";
import { Problem } from "./problem";
import { getList, updateItem, updateList } from "./r2";
import { closeCheckout } from "./stripe";
import { formatDay } from "./time";
import { checkedDay } from "./typed";

const COUPONS = "coupons/coupons.json";

/** Newest first. */
export async function listCoupons(): Promise<Coupon[]> {
  return (await getList<Coupon>(COUPONS))
    .map((c) => ({ ...c, uses: c.uses.filter(counts) }))
    .sort((a, b) => (a.created < b.created ? 1 : -1));
}

// ── Using one ────────────────────────────────────────────────────────────────

/** Throws, saying why, unless the coupon works for this today. */
function assertUsable(coupon: Coupon, what: CouponFor): void {
  const stage = couponStage(coupon);
  const problem =
    stage === "off"
      ? "That coupon isn’t active any more."
      : stage === "ended"
        ? `That coupon expired on ${formatDay(coupon.to!)}.`
        : stage === "upcoming"
          ? `That coupon can be used from ${formatDay(coupon.from!)}.`
          : !coupon.for.includes(what)
            ? `That coupon is only for ${coupon.for.map((f) => COUPON_FOR[f].toLowerCase()).join(" and ")}.`
            : stage === "active"
              ? null
              : coupon.uses.some((u) => u.until)
                ? "That coupon is being used for a payment that isn’t finished. If that isn’t completed, it will work again in about half an hour."
                : coupon.limit === 1
                  ? "That coupon has already been used."
                  : "That coupon has been used up.";
  if (problem) throw new Problem(problem, 409);
}

/** Look up a coupon for someone who'd like to use it. Null if there's no such code. */
export async function usableCoupon(
  input: unknown,
  what: CouponFor,
  by?: string,
): Promise<Coupon | null> {
  const code = normalizeCoupon(input);
  const coupon = code && (await listCoupons()).find((c) => c.code === code);
  if (!coupon) return null;
  // What they started paying for earlier doesn't stand in their way.
  assertUsable({ ...coupon, uses: coupon.uses.filter((u) => !isTheirs(u, by)) }, what);
  return coupon;
}

const isTheirs = (u: CouponUse, by?: string) => Boolean(by && u.until && u.by === by);

/**
 * Count a use of a coupon: for good, or until a certain time for someone who
 * still has to pay. It replaces what the same person started paying for before,
 * and those payment pages are closed. Throws if it can't be used after all.
 */
export async function useCoupon(coupon: Coupon, what: CouponFor, use: CouponUse): Promise<void> {
  const earlier = coupon.uses.filter((u) => isTheirs(u, use.by));
  const closed = await Promise.all(earlier.map((u) => closeCheckout(u.checkout!)));
  const replaced = earlier.filter((_, i) => closed[i]).map((u) => u.id);
  await change(coupon.code, (c) => {
    if (c.uses.some((u) => u.id === use.id)) return c;
    const uses = c.uses.filter((u) => counts(u) && !replaced.includes(u.id));
    assertUsable({ ...c, uses }, what);
    return { ...c, uses: [...uses, use] };
  });
}

/** They've paid, so the coupon has been used, whatever has happened to it since. */
export async function keepCouponUse(code: string, use: CouponUse): Promise<void> {
  await change(code, (c) =>
    c.uses.some((u) => u.id === use.id && !u.until)
      ? c
      : { ...c, uses: [...c.uses.filter((u) => u.id !== use.id), use] },
  );
}

/** What it was used for fell through or was refunded, so it can be used again. */
export async function returnCoupon(code: string, useId: string): Promise<void> {
  await change(code, (c) => ({ ...c, uses: c.uses.filter((u) => u.id !== useId) }));
}

/** Nothing happens if the coupon has been deleted. */
async function change(code: string, edit: (c: Coupon) => Coupon): Promise<void> {
  await updateItem<Coupon>(COUPONS, (c) => c.code === code, edit);
}

// ── Managing them (admin) ────────────────────────────────────────────────────

/** Easy to read aloud and type: no 0/O, 1/I/L, or U. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const newCode = () =>
  Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

function whole(v: unknown, max: number, problem: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Problem(problem, 400);
  return n;
}

/** What a coupon does, checked. */
function couponDetails(input: Record<string, unknown>) {
  const percent =
    input.percent === undefined
      ? undefined
      : whole(input.percent, 100, "Please enter a percentage from 1 to 100.");
  const amount =
    percent === undefined
      ? whole(input.amount, 10_000, "Please enter how much it takes off, in whole dollars.")
      : undefined;
  const uses = Array.isArray(input.for) ? input.for : [];
  const what = (Object.keys(COUPON_FOR) as CouponFor[]).filter((f) => uses.includes(f));
  if (!what.length) throw new Problem("Please choose what the coupon is for.", 400);
  const limit = input.limit
    ? whole(input.limit, 100_000, "Please enter how many times it can be used.")
    : undefined;
  const from = checkedDay(input.from);
  const to = checkedDay(input.to);
  if (from && to && to < from) throw new Problem("The last day is before the first day.", 400);
  return { percent, amount, for: what, limit, from, to };
}

/** Create a coupon. Without a code of its own, it's given one. */
export async function createCoupon(input: Record<string, unknown>): Promise<Coupon> {
  const details = couponDetails(input);
  const code = input.code ? normalizeCoupon(input.code) : newCode();
  if (!code) throw new Problem("Please use 3 to 20 letters and numbers for the code.", 400);
  if (await findGift(code)) throw new Problem("That’s already the code of a gift certificate.", 409);
  const coupon: Coupon = { code, ...details, created: new Date().toISOString(), uses: [] };
  await updateList<Coupon>(
    COUPONS,
    (all) => {
      if (all.some((c) => c.code === code)) {
        throw new Problem(`There’s already a coupon called ${code}.`, 409);
      }
      return [...all, coupon];
    },
    (all) => all.some((c) => c.code === code),
  );
  return coupon;
}

/** Change what a coupon does. Its code and its uses stay as they are. */
export async function editCoupon(code: string, input: Record<string, unknown>): Promise<void> {
  const details = couponDetails(input);
  await change(code, (c) => ({ ...c, ...details }));
}

export async function turnCoupon(code: string, on: boolean): Promise<void> {
  await change(code, (c) => ({ ...c, off: on ? undefined : true }));
}

export async function deleteCoupon(code: string): Promise<void> {
  await updateList<Coupon>(
    COUPONS,
    (all) => all.filter((c) => c.code !== code),
    (all) => !all.some((c) => c.code === code),
  );
}
