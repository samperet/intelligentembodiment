import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/adminAuth";
import { isEmailConfigured } from "@/lib/email";
import { giftShopStatus, originOf } from "@/lib/giftShop";
import {
  GiftError,
  createGift,
  deleteGift,
  emailGift,
  findGift,
  listGifts,
  setGiftStatus,
} from "@/lib/gifts";
import { isR2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";

const STATUS = { use: "used", restore: "active", cancel: "void" } as const;

// POST { action: "list" }
// POST { action: "sales" }                                → { sales, problem? }
// POST { action: "create", serviceId, toName, toEmail, fromName?, message? } → create + email
// POST { action: "email", code, toEmail }                 → email it again
// POST { action: "use" | "restore" | "cancel" | "delete", code }
export async function POST(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Asked for on its own, so the list never waits for Stripe.
  if (body?.action === "sales") return NextResponse.json(await giftShopStatus(originOf(request)));

  const setup = { r2Configured: isR2Configured(), emailConfigured: isEmailConfigured() };
  if (!setup.r2Configured && body?.action !== "list") {
    return NextResponse.json({ error: "R2 isn’t configured, so certificates can’t be saved." }, { status: 400 });
  }

  try {
    // Whether an email that was asked for actually went out.
    let emailed: boolean | undefined;

    if (body?.action === "create") {
      emailed = await emailGift(await createGift(body));
    } else if (body?.action !== "list") {
      const gift = await findGift(body?.code);
      if (!gift) throw new GiftError("Certificate not found.", 404);

      if (body.action === "email") {
        if (gift.status !== "active") {
          throw new GiftError("Only a certificate that hasn’t been used can be emailed.", 409);
        }
        emailed = await emailGift(gift, body.toEmail);
      } else if (body.action === "delete") {
        await deleteGift(gift.code);
      } else if (Object.hasOwn(STATUS, body.action)) {
        await setGiftStatus(gift.code, STATUS[body.action as keyof typeof STATUS]);
      } else {
        throw new GiftError("Unknown action.", 400);
      }
    }

    return NextResponse.json({ ok: true, ...setup, emailed, gifts: await listGifts() });
  } catch (err: any) {
    if (err instanceof GiftError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("admin gifts", err);
    return NextResponse.json(
      { error: `Something went wrong: ${String(err?.message || err)}` },
      { status: 500 },
    );
  }
}
