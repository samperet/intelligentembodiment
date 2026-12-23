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
import { Problem } from "./problem";
import { getList, updateItem, updateList } from "./r2";
import { getService, site } from "./site";
import { checkedEmail, line, paragraphs } from "./typed";

const GIFTS = "gifts/certificates.json";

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

/** Newest first. */
export async function listGifts(): Promise<Gift[]> {
  return (await getList<Gift>(GIFTS)).sort((a, b) => (a.created < b.created ? 1 : -1));
}

export async function findGift(input: unknown): Promise<Gift | null> {
  const code = normalizeGiftCode(input);
  if (!code) return null;
  return (await getList<Gift>(GIFTS)).find((g) => g.code === code) ?? null;
}

/** What a certificate says, checked and tidied. */
export function giftDetails(input: Record<string, unknown>) {
  const service = getService(String(input.serviceId || ""));
  if (!service) throw new Problem("Please choose a session.", 400);
  const toName = line(input.toName, 80);
  if (!toName) throw new Problem("Please enter the recipient’s name.", 400);
  const toEmail = checkedEmail(input.toEmail, "Please check the recipient’s email.");
  return {
    serviceId: service.id,
    toName,
    toEmail,
    fromName: line(input.fromName, 80) || undefined,
    message: paragraphs(input.message, GIFT_MESSAGE_MAX) || undefined,
  };
}

/** A code no certificate has. */
export async function newGiftCode(): Promise<string> {
  return newCode(await getList<Gift>(GIFTS));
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
  const same = (g: Gift) => g.code === gift.code;
  const gifts = await updateList<Gift>(
    GIFTS,
    (gifts) => (gifts.some(same) ? gifts : [...gifts, { ...gift, id }]),
    (gifts) => gifts.some(same),
  );
  const saved = gifts.find(same)!;
  return { gift: saved, added: saved.id === id };
}

const notFound = () => new Problem("We couldn’t find that code. Please check it.", 404);

export async function changeGift(code: string, edit: (g: Gift) => Gift): Promise<Gift> {
  const gift = await updateItem<Gift>(GIFTS, (g) => g.code === code, edit);
  if (!gift) throw notFound();
  return gift;
}

/** Throws unless the certificate can still be used for this session. */
function assertUsable(gift: Gift, serviceId: string): void {
  if (gift.status === "used") {
    throw new Problem("That gift certificate has already been used.", 409);
  }
  if (gift.status !== "active") {
    throw new Problem(
      `That gift certificate is no longer active. Please call or text ${site.phone}.`,
      409,
    );
  }
  if (gift.serviceId !== serviceId) {
    const covers = getService(gift.serviceId)?.name ?? "different session";
    throw new Problem(`That gift certificate is for a ${covers}.`, 409);
  }
}

/** Look a code up for someone booking `serviceId`. */
export async function usableGift(input: unknown, serviceId: string): Promise<Gift> {
  const gift = await findGift(input);
  if (!gift) throw notFound();
  assertUsable(gift, serviceId);
  return gift;
}

const isUsedBy = (gift: Gift | null | undefined, use: GiftUse) =>
  JSON.stringify(gift?.use) === JSON.stringify(use);

/**
 * Use a certificate for a booking. When two bookings use one certificate in the
 * same instant only the last mark stays, and only that booking goes ahead.
 */
export async function redeemGift(input: unknown, serviceId: string, use: GiftUse): Promise<Gift> {
  const code = normalizeGiftCode(input) ?? "";
  const it = (gifts: Gift[]) => gifts.find((g) => g.code === code);
  const gifts = await updateList<Gift>(
    GIFTS,
    (gifts) => {
      const gift = it(gifts);
      if (!gift) throw notFound();
      assertUsable(gift, serviceId);
      return gifts.map((g) => (g === gift ? { ...g, status: "used", use } : g));
    },
    (gifts) => isUsedBy(it(gifts), use),
  );
  return it(gifts)!;
}

/** Undo `redeemGift` when its booking fell through, and only that one. */
export async function releaseGift(input: unknown, use: GiftUse): Promise<void> {
  const gift = await findGift(input);
  if (gift && isUsedBy(gift, use)) await setGiftStatus(gift.code, "active");
}

/** Change a certificate by hand (admin). */
export function setGiftStatus(code: string, status: Gift["status"]): Promise<Gift> {
  const use = status === "used" ? { at: new Date().toISOString(), online: false } : undefined;
  return changeGift(code, (g) => ({ ...g, status, use }));
}

/** Remove a cancelled certificate for good (admin). */
export async function deleteGift(code: string): Promise<void> {
  const it = (gifts: Gift[]) => gifts.find((g) => g.code === code);
  await updateList<Gift>(
    GIFTS,
    (gifts) => {
      const gift = it(gifts);
      if (gift && gift.status !== "void") {
        throw new Problem("Cancel the certificate before deleting it.", 409);
      }
      // The buyer's thank-you page would only make it again.
      if (gift?.purchase?.payment && !gift.purchase.test) {
        throw new Problem("A certificate that was paid for stays here, as a record of the sale.", 409);
      }
      return gift ? gifts.filter((g) => g !== gift) : gifts;
    },
    (gifts) => !it(gifts),
  );
}

/** Email the certificate. Returns false when the email couldn't be sent. */
export async function sendGift(gift: Gift, toEmail = gift.toEmail): Promise<boolean> {
  const service = getService(gift.serviceId);
  if (!service) throw new Problem("That session is no longer offered.", 400);
  const mail = giftEmail({ ...gift, service, issued: gift.purchase && giftIssued(gift) });
  return sendEmail({ to: [toEmail], ...mail, replyTo: site.email });
}

/** Email it to its recipient, or to a corrected address, and note when (admin). */
export async function emailGift(gift: Gift, to?: unknown): Promise<boolean> {
  const toEmail = to === undefined ? gift.toEmail : checkedEmail(to);
  const sent = await sendGift(gift, toEmail);
  if (sent) {
    // It's already on its way, so failing to note that isn't a failure to send.
    const now = new Date().toISOString();
    await changeGift(gift.code, (g) => ({ ...g, toEmail, sent: now })).catch((err) =>
      console.error("gift certificate sent, but not noted:", err),
    );
  }
  return sent;
}
