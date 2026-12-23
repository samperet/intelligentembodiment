import { adminRoute, needsStorage, unknownAction } from "@/lib/adminRoute";
import { deleteBanner, listBanners, saveBanner, turnBanner } from "@/lib/banners";
import { isR2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";

// POST { action: "list" }
// POST { action: "save", id?, message, href?, label?, from, to?, repeat? } → a new one without `id`
// POST { action: "on" | "off" | "delete", id }
export const POST = adminRoute("banners", async (body) => {
  if (body.action !== "list") needsStorage();
  switch (body.action) {
    case "list":
      break;
    case "save":
      await saveBanner(body);
      break;
    case "on":
    case "off":
      await turnBanner(body.id, body.action === "on");
      break;
    case "delete":
      await deleteBanner(body.id);
      break;
    default:
      throw unknownAction();
  }
  return { r2Configured: isR2Configured(), banners: await listBanners() };
});
