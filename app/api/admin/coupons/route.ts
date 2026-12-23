import { adminRoute, needsStorage, unknownAction } from "@/lib/adminRoute";
import { createCoupon, deleteCoupon, editCoupon, listCoupons, turnCoupon } from "@/lib/coupons";
import { isR2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";

// POST { action: "list" }
// POST { action: "create", code?, percent | amount, for: [], limit?, from?, to? }
// POST { action: "edit", code, … the same }
// POST { action: "on" | "off" | "delete", code }
export const POST = adminRoute("coupons", async (body) => {
  let created: string | undefined;
  if (body.action !== "list") needsStorage();
  switch (body.action) {
    case "list":
      break;
    case "create":
      created = (await createCoupon(body)).code;
      break;
    case "edit":
      await editCoupon(body.code, body);
      break;
    case "on":
    case "off":
      await turnCoupon(body.code, body.action === "on");
      break;
    case "delete":
      await deleteCoupon(body.code);
      break;
    default:
      throw unknownAction();
  }
  return { r2Configured: isR2Configured(), created, coupons: await listCoupons() };
});
