// Gift certificates: the parts shared by the browser and the server.

export type GiftStatus = "active" | "used" | "void";

/** How a certificate was used: booked online, or marked by hand in the admin. */
export type GiftUse = {
  at: string; // when it was marked used (ISO)
  online: boolean;
  name?: string;
  email?: string;
  phone?: string;
  start?: string; // the appointment (ISO)
};

/** One certificate, good for one session. */
export type Gift = {
  code: string; // "7K4M-Q2XH"
  serviceId: string; // the session it covers
  toName: string;
  toEmail: string;
  fromName?: string;
  message?: string;
  created: string; // ISO
  sent?: string; // when the email last went out (ISO)
  status: GiftStatus;
  use?: GiftUse;
};

/** Where a certificate stands today. A booked session counts as used once it's past. */
export type GiftStage = "ready" | "booked" | "used" | "cancelled";

export function giftStage(g: Gift): GiftStage {
  if (g.status === "void") return "cancelled";
  if (g.status === "active") return "ready";
  return g.use?.start && new Date(g.use.start) > new Date() ? "booked" : "used";
}

export const GIFT_MESSAGE_MAX = 300;

/** "7k4m q2xh" → "7K4M-Q2XH", or null if it can't be a certificate code. */
export function normalizeGiftCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const c = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : null;
}
