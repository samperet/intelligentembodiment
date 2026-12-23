// Server-only: gift certificates, each good for one session. They're kept
// privately in R2 and managed from Admin → Gift Certificates. Selling them
// online is in giftShop.ts.
import { randomInt, randomUUID } from "crypto";
import { sendEmail } from "./email";
import { giftEmail } from "./emails";
import {
  GIFT_MESSAGE_MAX,
  giftIssued,
  normalizeGiftCode,
  type Gift,
  type GiftUse,
} from "./giftShared";
import { getGifts, saveGifts } from "./r2";
import { getService, site } from "./site";

/** A problem to explain to the person using the site, with its HTTP status. */
export class GiftError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// Easy to read aloud and type: no 0/O, 1/I/L, or U. Eight characters is about
// 650 billion codes, so a working one can't be guessed.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

function newCode(taken: Gift[]): string {
  for (;;) {
    const c = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    const code = `${c.slice(0, 4)}-${c.slice(4)}`;
    if (!taken.some((g) => g.code === code)) return code;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const line = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

export function checkedEmail(v: unknown, problem = "Please enter a valid email."): string {
  const email = line(v, 200);
  if (!EMAIL_RE.test(email)) throw new GiftError(problem, 400);
  return email;
}

// Storage keeps whichever list was saved last. Long enough for a change saved
// at the same moment as another to show whether it stayed.
const settle = () => new Promise((resolve) => setTimeout(resolve, 400));

/** Newest first. */
export async function listGifts(): Promise<Gift[]> {
  return (await getGifts<Gift>()).sort((a, b) => (a.created < b.created ? 1 : -1));
}

export async function findGift(input: unknown): Promise<Gift | null> {
  const code = normalizeGiftCode(input);
  if (!code) return null;
  return (await getGifts<Gift>()).find((g) => g.code === code) ?? null;
}

/** What a certificate says, checked and tidied. */
export function giftDetails(input: Record<string, unknown>) {
  const service = getService(String(input.serviceId || ""));
  if (!service) throw new GiftError("Please choose a session.", 400);
  const toName = line(input.toName, 80);
  if (!toName) throw new GiftError("Please enter the recipient’s name.", 400);
  const toEmail = checkedEmail(input.toEmail, "Please check the recipient’s email.");
  const message =
    typeof input.message === "string"
      ? input.message.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, GIFT_MESSAGE_MAX)
      : "";

  return {
    serviceId: service.id,
    toName,
    toEmail,
    fromName: line(input.fromName, 80) || undefined,
    message: message || undefined,
  };
}

/** A code no certificate has. */
export async function newGiftCode(): Promise<string> {
  return newCode(await getGifts<Gift>());
}

/** Create a certificate by hand (admin). */
export async function createGift(input: Record<string, unknown>): Promise<Gift> {
  const { gift } = await addGift({
    ...giftDetails(input),
    code: await newGiftCode(),
    created: new Date().toISOString(),
    status: "active",
  });
  return gift;
}

/**
 * Add a certificate, unless its code is already there. When several tries at
 * the same one land together, `added` is true for only one of them.
 */
export async function addGift(gift: Gift): Promise<{ gift: Gift; added: boolean }> {
  const id = randomUUID();
  for (let attempt = 0; attempt < 6; attempt++) {
    const gifts = await getGifts<Gift>();
    const found = gifts.find((g) => g.code === gift.code);
    if (found) return { gift: found, added: found.id === id };
    await saveGifts([...gifts, { ...gift, id }]);
    await settle();
  }
  throw new Error(`Gift certificate ${gift.code} couldn't be saved.`);
}

const notFound = () =>
  new GiftError("We couldn’t find that gift certificate. Please check the code.", 404);

// Every change is its own short read-then-write, never held open while an
// email or a calendar event is on its way.
export async function changeGift(code: string, edit: (g: Gift) => Gift): Promise<Gift> {
  const gifts = await getGifts<Gift>();
  const i = gifts.findIndex((g) => g.code === code);
  if (i < 0) throw notFound();
  gifts[i] = edit(gifts[i]);
  await saveGifts(gifts);
  return gifts[i];
}

/** Throws unless the certificate can still be used for this session. */
function assertUsable(gift: Gift, serviceId: string): void {
  if (gift.status === "used") {
    throw new GiftError("That gift certificate has already been used.", 409);
  }
  if (gift.status !== "active") {
    throw new GiftError(
      `That gift certificate is no longer active. Please call or text ${site.phone}.`,
      409,
    );
  }
  if (gift.serviceId !== serviceId) {
    const covers = getService(gift.serviceId)?.name ?? "different session";
    throw new GiftError(`That gift certificate is for a ${covers}.`, 409);
  }
}

/** Look a code up for someone booking `serviceId`. */
export async function usableGift(input: unknown, serviceId: string): Promise<Gift> {
  const gift = await findGift(input);
  if (!gift) throw notFound();
  assertUsable(gift, serviceId);
  return gift;
}

const isUsedBy = (gift: Gift | null, use: GiftUse) =>
  JSON.stringify(gift?.use) === JSON.stringify(use);

/**
 * Use a certificate for a booking. It's checked as it's marked, then looked at
 * again a moment later: when two bookings use one certificate in the same
 * instant only the last mark stays, and only that booking goes ahead.
 */
export async function redeemGift(input: unknown, serviceId: string, use: GiftUse): Promise<Gift> {
  const code = normalizeGiftCode(input) ?? "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const gift = await changeGift(code, (g) => {
      assertUsable(g, serviceId);
      return { ...g, status: "used", use };
    });
    await settle();
    if (isUsedBy(await findGift(code), use)) return gift;
  }
  throw new Error(`Gift certificate ${code} couldn't be marked used.`);
}

/** Undo `redeemGift` when its booking fell through, and only that one. */
export async function releaseGift(input: unknown, use: GiftUse): Promise<void> {
  const gift = await findGift(input);
  if (gift && isUsedBy(gift, use)) await setGiftStatus(gift.code, "active");
}

/** Change a certificate by hand (admin). */
export function setGiftStatus(code: string, status: Gift["status"]): Promise<Gift> {
  return changeGift(code, ({ use: _use, ...g }) => ({
    ...g,
    status,
    ...(status === "used" ? { use: { at: new Date().toISOString(), online: false } } : {}),
  }));
}

/** Remove a cancelled certificate for good (admin). */
export async function deleteGift(code: string): Promise<void> {
  const gifts = await getGifts<Gift>();
  const gift = gifts.find((g) => g.code === code);
  if (gift && gift.status !== "void") {
    throw new GiftError("Cancel the certificate before deleting it.", 409);
  }
  // The buyer's thank-you page would only make it again.
  if (gift?.purchase && !gift.purchase.test) {
    throw new GiftError("A certificate that was paid for stays here, as a record of the sale.", 409);
  }
  await saveGifts(gifts.filter((g) => g.code !== code));
}

/** Email the certificate. Returns false when the email couldn't be sent. */
export async function sendGift(gift: Gift, toEmail = gift.toEmail): Promise<boolean> {
  const service = getService(gift.serviceId);
  if (!service) throw new GiftError("That session is no longer offered.", 400);
  const mail = giftEmail({ ...gift, service, issued: gift.purchase && giftIssued(gift) });
  return sendEmail({ to: [toEmail], ...mail, replyTo: site.email });
}

/** Email it to its recipient, or to a corrected address, and note when (admin). */
export async function emailGift(gift: Gift, to?: unknown): Promise<boolean> {
  const toEmail = to === undefined ? gift.toEmail : checkedEmail(to);
  const sent = await sendGift(gift, toEmail);
  if (sent) {
    // It's already on its way, so failing to note that isn't a failure to send.
    await changeGift(gift.code, (g) => ({ ...g, toEmail, sent: new Date().toISOString() })).catch(
      (err) => console.error("gift certificate sent, but not noted:", err),
    );
  }
  return sent;
}
