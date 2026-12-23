// Server-only: taking payments. People pay on Stripe's own page, so card details
// never reach this site. Whether payments are on at all is decided in payments.ts.
//
// What's being paid for is up to the callers: gift certificates (giftShop.ts)
// and sessions (bookingDesk.ts).
import Stripe from "stripe";
import { payments, stripeKey, type Payments } from "./payments";
import { Problem } from "./problem";
import { site } from "./site";

let client: Stripe | undefined;
const stripe = () => (client ??= new Stripe(stripeKey(), { timeout: 10_000 }));

/** The address this request came in on: the live site, a preview, or a local copy. */
export function originOf(request: Request): string {
  return request.headers.get("host") === new URL(site.origin).host
    ? site.origin
    : new URL(request.url).origin;
}

/** What a payment is for, so it's told apart from anything else in the Stripe account. */
export type CheckoutKind = "gift-certificate" | "booking";

/** Stripe keeps a payment page open for at least 30 minutes. */
const HOLD_MINUTES = 31;

const CHECKOUT = /^cs_\w+$/;

/**
 * Open a payment page. With `hold`, something is being kept for whoever pays,
 * so the page closes after half an hour, and it only takes cards: a bank
 * payment can take days to clear.
 */
export async function openCheckout(o: {
  origin: string;
  kind: CheckoutKind;
  email: string;
  name: string;
  description: string;
  image: string;
  price: number;
  /** How the payment is listed in Stripe. */
  listedAs: string;
  /** Everything needed to carry on once it's paid. */
  metadata: Record<string, string | undefined>;
  /** Shown next to the pay button. */
  note?: string;
  hold: boolean;
  success: string;
  cancel: string;
}): Promise<{ id: string; url: string; until: string }> {
  try {
    const creating = stripe().checkout.sessions.create({
      mode: "payment",
      customer_email: o.email,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: Math.round(o.price * 100),
            product_data: {
              name: o.name,
              description: o.description,
              images: [`${site.origin}${o.image}`],
            },
          },
        },
      ],
      metadata: Object.fromEntries(
        Object.entries({ kind: o.kind, ...o.metadata }).filter(([, v]) => v),
      ) as Record<string, string>,
      payment_intent_data: { description: o.listedAs },
      ...(o.hold && {
        allowed_payment_method_types: ["card"],
        expires_at: Math.floor(Date.now() / 1000) + HOLD_MINUTES * 60,
      }),
      ...(o.note && { custom_text: { submit: { message: o.note } } }),
      branding_settings: {
        display_name: site.name,
        background_color: "#F8F3EB",
        button_color: "#A66B4E",
        border_style: "pill",
      },
      success_url: `${o.origin}${o.success}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${o.origin}${o.cancel}`,
    });
    const [checkout] = await Promise.all([creating, listenForPayments(o.origin)]);
    // Paying in the last minute still counts, so allow for Stripe's notice to arrive.
    const until = new Date(checkout.expires_at * 1000 + 5 * 60_000).toISOString();
    return { id: checkout.id, url: checkout.url!, until };
  } catch (err) {
    if (err instanceof Stripe.errors.StripeInvalidRequestError && err.param === "customer_email") {
      throw new Problem("Please check your email address.", 400);
    }
    throw err;
  }
}

/** Close a payment page, so it can't be paid any more. False if it already has been. */
export async function closeCheckout(id: string): Promise<boolean> {
  try {
    await stripe().checkout.sessions.expire(id);
    return true;
  } catch (err) {
    const checkout = await lookUp(id, CHECKOUT, (id) => stripe().checkout.sessions.retrieve(id));
    if (checkout?.status === "open") throw err;
    return checkout?.status !== "complete";
  }
}

export type Paid = {
  state: "paid";
  metadata: Record<string, string>;
  payment: string; // "pi_…"
  amount: number; // dollars
  name?: string; // as they told Stripe
  email: string;
  test: boolean;
  refunded: boolean;
};

/**
 * What came of a payment page. It's always read from Stripe, never taken from
 * the request. "processing" is a bank payment that hasn't cleared yet. Null if
 * it isn't one of ours.
 */
export async function readCheckout(
  id: unknown,
  kind: CheckoutKind,
): Promise<Paid | { state: "processing" | "unpaid" } | null> {
  const checkout = await lookUp(id, CHECKOUT, (id) =>
    stripe().checkout.sessions.retrieve(id, { expand: ["payment_intent.latest_charge"] }),
  );
  if (checkout?.metadata?.kind !== kind) return null;

  const payment = checkout.payment_intent as Stripe.PaymentIntent | null;
  if (checkout.payment_status !== "paid" || !payment) {
    return { state: payment?.status === "processing" ? "processing" : "unpaid" };
  }
  return {
    state: "paid",
    metadata: checkout.metadata,
    payment: payment.id,
    amount: (checkout.amount_total ?? 0) / 100,
    name: checkout.customer_details?.name || undefined,
    email: checkout.customer_details?.email || checkout.customer_email || "",
    test: !checkout.livemode,
    refunded: Boolean((payment.latest_charge as Stripe.Charge | null)?.refunded),
  };
}

/** Where to see a payment in Stripe, and refund it. */
export const paymentPage = (payment: string, test?: boolean) =>
  `https://dashboard.stripe.com/${test ? "test/" : ""}payments/${payment}`;

/** The payment a charge belongs to, if all of it has been refunded. */
export async function refundedPayment(chargeId: unknown): Promise<string | null> {
  const charge = await lookUp(chargeId, /^(ch|py)_\w+$/, (id) => stripe().charges.retrieve(id));
  return charge?.refunded ? (charge.payment_intent as string | null) : null;
}

/** Fetch something from Stripe by the id we were given, or null if there's no such thing. */
async function lookUp<T>(
  id: unknown,
  format: RegExp,
  retrieve: (id: string) => Promise<T>,
): Promise<T | null> {
  if (typeof id !== "string" || !format.test(id)) return null;
  try {
    return await retrieve(id);
  } catch (err) {
    if (err instanceof Stripe.errors.StripeError && err.statusCode === 404) return null;
    throw err;
  }
}

const EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "charge.refunded",
];

/**
 * Have Stripe tell the live site about payments and refunds, so nothing depends
 * on people coming back from the payment page. The site signs itself up, and
 * checks that at every payment. Stripe can't reach a preview or a local copy,
 * so those rely on the page people come back to.
 */
async function listenForPayments(origin: string): Promise<void> {
  if (origin !== site.origin) return;
  const url = `${site.origin}/api/stripe/webhook`;
  const endpoints = (await stripe().webhookEndpoints.list({ limit: 100 })).data;
  const ours = endpoints.find((e) => e.url === url);
  if (!ours) {
    await stripe().webhookEndpoints.create({
      url,
      enabled_events: EVENTS,
      description: "Payments on the website",
    });
  } else if (ours.status !== "enabled" || EVENTS.some((e) => !ours.enabled_events.includes(e))) {
    await stripe().webhookEndpoints.update(ours.id, { enabled_events: EVENTS, disabled: false });
  }
}

/** For the admin: whether people can pay online, and what's in the way if they can't. */
export async function paymentStatus(
  origin: string,
): Promise<{ payments: Payments; problem?: string }> {
  const status = payments();
  if (status === "off") {
    return {
      payments: status,
      problem: !stripeKey()
        ? undefined // not set up yet
        : /^[rs]k_(live|test)_/.test(stripeKey())
          ? "Storage (R2) and email (RESEND_API_KEY) need to be set up first."
          : "STRIPE_API isn’t a secret key. The right one starts with sk_live_.",
    };
  }
  try {
    await Promise.all([stripe().checkout.sessions.list({ limit: 1 }), listenForPayments(origin)]);
    return { payments: status };
  } catch (err: any) {
    console.error("payment status", err);
    // The plain message, without Stripe's request number in front.
    return { payments: status, problem: `Stripe said: ${err?.raw?.message || err?.message || err}` };
  }
}
