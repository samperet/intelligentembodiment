import { adminRoute, needsStorage, unknownAction } from "@/lib/adminRoute";
import { cancelGiftBooking } from "@/lib/bookingDesk";
import { isEmailConfigured } from "@/lib/email";
import {
  createGift,
  deleteGift,
  emailGift,
  findGift,
  listGifts,
  setGiftStatus,
} from "@/lib/gifts";
import { Problem } from "@/lib/problem";
import { isR2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";

const STATUS = { use: "used", restore: "active", cancel: "void" } as const;

// POST { action: "list" }
// POST { action: "create", serviceId, toName, toEmail, fromName?, message? } → create + email
// POST { action: "email", code, toEmail }                 → email it again
// POST { action: "use" | "restore" | "cancel" | "delete", code }
export const POST = adminRoute("gifts", async (body) => {
  if (body.action !== "list") needsStorage();
  // Whether an email that was asked for actually went out.
  let emailed: boolean | undefined;

  if (body.action === "create") {
    emailed = await emailGift(await createGift(body));
  } else if (body.action !== "list") {
    const gift = await findGift(body.code);
    if (!gift) throw new Problem("Certificate not found.", 404);

    if (body.action === "email") {
      if (gift.status !== "active") {
        throw new Problem("Only a certificate that hasn’t been used can be emailed.", 409);
      }
      emailed = await emailGift(gift, body.toEmail);
    } else if (body.action === "delete") {
      await deleteGift(gift.code);
    } else if (Object.hasOwn(STATUS, body.action)) {
      await setGiftStatus(gift.code, STATUS[body.action as keyof typeof STATUS]);
      if (body.action === "restore") await cancelGiftBooking(gift.code);
    } else {
      throw unknownAction();
    }
  }

  return {
    r2Configured: isR2Configured(),
    emailConfigured: isEmailConfigured(),
    emailed,
    gifts: await listGifts(),
  };
});
