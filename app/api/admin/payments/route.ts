import { adminRoute } from "@/lib/adminRoute";
import { originOf, paymentStatus } from "@/lib/stripe";

export const dynamic = "force-dynamic";

// POST {} → { payments: "on" | "test" | "off", problem? }
// Asked for on its own, so nothing else in the admin waits for Stripe.
export const POST = adminRoute("payments", (_body, request) => paymentStatus(originOf(request)));
