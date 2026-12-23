// Server-only: selling gift certificates on the website (/gift). Buyers pay on
// Stripe's own page, so card details never reach this site.
//
// Whether they're for sale at all is decided in giftSales.ts.
import Stripe from "stripe";
import { sendEmail } from "./email";
import { giftBuyerEmail, giftSoldEmail } from "./emails";
import {
  GiftError,
  addGift,
  changeGift,
  checkedEmail,
  giftDetails,
  listGifts,
  newGiftCode,
  sendGift,
} from "./gifts";
import { giftSales, stripeKey, type GiftSales } from "./giftSales";
import { giftIssued, type Gift } from "./giftShared";
import { sendPushToAdmins } from "./push";
import { getBookingSettings } from "./r2";
import { getService, giftServices, site } from "./site";

/** Marks our payments, in case the Stripe account is ever used for anything else. */
const KIND = "gift-certificate";

let client: Stripe | undefined;
const stripe = () => (client ??= new Stripe(stripeKey(), { timeout: 10_000 }));

/** The address this request came in on: the live site, a preview, or a local copy. */
export function originOf(request: Request): string {
  return request.headers.get("host") === new URL(site.origin).host
    ? site.origin
    : new URL(request.url).origin;
}

/** Start a payment. Returns the address of Stripe's page, where the buyer pays. */
export async function startGiftCheckout(
  input: Record<string, unknown>,
  origin: string,
): Promise<string> {
  const { serviceId, toName, toEmail, fromName, message } = giftDetails(input);
  if (!fromName) throw new GiftError("Please enter your name.", 400);
  const badEmail = "Please check your email address.";
  const email = checkedEmail(input.email, badEmail);
  const service = giftServices(await getBookingSettings()).find((s) => s.id === serviceId);
  if (!service) {
    throw new GiftError(
      `That session isn’t available as a gift right now. Please choose another, or call or text ${site.phone}.`,
      409,
    );
  }

  const [code] = await Promise.all([newGiftCode(), listenForPayments(origin)]);
  try {
    const checkout = await stripe().checkout.sessions.create({
      mode: "payment",
      customer_email: email,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: service.price * 100,
            product_data: {
              name: `Gift certificate: ${service.name}`,
              description: `For ${toName}, from ${fromName}`,
              images: [`${site.origin}/imagery/gift-certificate.jpg`],
            },
          },
        },
      ],
      // All the certificate needs. Nothing is saved on our side until it's paid for.
      metadata: { kind: KIND, code, serviceId, toName, toEmail, fromName, ...(message && { message }) },
      payment_intent_data: {
        description: `Gift certificate ${code}: ${service.name} for ${toName}`,
      },
      branding_settings: {
        display_name: site.name,
        background_color: "#F8F3EB",
        button_color: "#A66B4E",
        border_style: "pill",
      },
      success_url: `${origin}/gift/thank-you?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/gift`,
    });
    return checkout.url!;
  } catch (err) {
    if (err instanceof Stripe.errors.StripeInvalidRequestError && err.param === "customer_email") {
      throw new GiftError(badEmail, 400);
    }
    throw err;
  }
}

/** Everyone who hears about a sale. */
type Reader = "recipient" | "buyer" | "owner";

export type GiftOrder =
  | {
      state: "paid";
      gift: Gift;
      /** Who hasn't been emailed yet. */
      waiting: Reader[];
      /** Whether that was tried just now, so anyone waiting couldn't be reached. */
      tried: boolean;
    }
  /** "processing" is a bank payment that hasn't cleared yet. */
  | { state: "processing" | "unpaid" };

/**
 * Turn a paid checkout into its certificate, and email it. Stripe's notice and
 * the buyer's return both lead here, often at the same moment, so however many
 * times it runs there is one certificate and one set of emails. What was paid
 * is always read from Stripe, never taken from the request. Null if the
 * checkout isn't one of ours.
 */
export async function completeGiftCheckout(id: unknown): Promise<GiftOrder | null> {
  const checkout = await lookUp(id, /^cs_\w+$/, (id) =>
    stripe().checkout.sessions.retrieve(id, { expand: ["payment_intent.latest_charge"] }),
  );
  if (checkout?.metadata?.kind !== KIND) return null;

  const payment = checkout.payment_intent as Stripe.PaymentIntent | null;
  if (checkout.payment_status !== "paid" || !payment) {
    return { state: payment?.status === "processing" ? "processing" : "unpaid" };
  }

  const { code, serviceId, toName, toEmail, fromName, message } = checkout.metadata;
  const now = new Date().toISOString();
  const refunded = (payment.latest_charge as Stripe.Charge | null)?.refunded;
  const { gift, added } = await addGift({
    code, // chosen before the payment, so every run makes the same certificate
    serviceId,
    toName,
    toEmail,
    fromName,
    message,
    created: now,
    status: refunded ? "void" : "active",
    purchase: {
      payment: payment.id,
      amount: (checkout.amount_total ?? 0) / 100,
      name: checkout.customer_details?.name || fromName,
      email: checkout.customer_details?.email || checkout.customer_email || "",
      test: checkout.livemode ? undefined : true,
      refunded: refunded ? now : undefined,
    },
  });

  if (gift.status !== "active") return { state: "paid", gift, waiting: [], tried: false };

  // Whoever added it sends the emails. A minute later that's long over, so
  // anyone who couldn't be reached is tried again.
  const tried = added || Date.now() - Date.parse(gift.created) > 60_000;
  return { state: "paid", gift, waiting: tried ? await sendGiftEmails(gift) : unreached(gift), tried };
}

function unreached({ sent, purchase }: Gift): Reader[] {
  const reached = { recipient: sent, buyer: purchase?.confirmed, owner: purchase?.notified };
  return (Object.keys(reached) as Reader[]).filter((r) => !reached[r]);
}

/** Email everyone who hasn't been yet. Returns those who still couldn't be. */
async function sendGiftEmails(gift: Gift): Promise<Reader[]> {
  const waiting = unreached(gift);
  if (waiting.length === 0) return [];
  const purchase = gift.purchase!;
  const service = getService(gift.serviceId)!;
  const reach = async (reader: Reader, send: () => Promise<boolean>) =>
    !waiting.includes(reader) || (await send());

  const recipient = await reach("recipient", () => sendGift(gift));
  const sale = { ...gift, purchase, service, issued: giftIssued(gift), delivered: recipient };
  const [buyer, owner] = await Promise.all([
    reach("buyer", () =>
      sendEmail({ to: [purchase.email], ...giftBuyerEmail(sale), replyTo: site.email }),
    ),
    reach("owner", async () => {
      const [emailed] = await Promise.all([
        sendEmail({
          to: [process.env.OWNER_EMAIL || site.email],
          ...giftSoldEmail(sale),
          replyTo: purchase.email,
        }),
        sendPushToAdmins({
          title: `Gift certificate sold · ${service.name}`,
          body: `${purchase.name} for ${gift.toName} · $${purchase.amount}`,
          url: "/admin",
          tag: `gift-${gift.code}`,
        }),
      ]);
      return emailed;
    }),
  ]);

  const now = new Date().toISOString();
  await changeGift(gift.code, (g) => ({
    ...g,
    sent: g.sent ?? (recipient ? now : undefined),
    purchase: {
      ...g.purchase!,
      confirmed: g.purchase!.confirmed ?? (buyer ? now : undefined),
      notified: g.purchase!.notified ?? (owner ? now : undefined),
    },
  })).catch((err) => console.error("gift sale emails sent, but not noted:", err));
  const reached = { recipient, buyer, owner };
  return waiting.filter((r) => !reached[r]);
}

/** Refunding a payment in Stripe also cancels its certificate, unless it's been used. */
export async function cancelRefundedGift(id: unknown): Promise<void> {
  const charge = await lookUp(id, /^(ch|py)_\w+$/, (id) => stripe().charges.retrieve(id));
  if (!charge?.refunded) return; // unknown, or only partly refunded
  const gift = (await listGifts()).find((g) => g.purchase?.payment === charge.payment_intent);
  if (!gift || gift.purchase?.refunded) return;
  await changeGift(gift.code, (g) => ({
    ...g,
    status: g.status === "active" ? "void" : g.status,
    purchase: { ...g.purchase!, refunded: new Date().toISOString() },
  }));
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
 * Have Stripe tell the live site about payments and refunds, so a certificate
 * never depends on the buyer coming back from the payment page. The site signs
 * itself up, and checks that at every sale. Stripe can't reach a preview or a
 * local copy, so those rely on the thank-you page.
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
      description: "Gift certificates bought on the website",
    });
  } else if (ours.status !== "enabled" || EVENTS.some((e) => !ours.enabled_events.includes(e))) {
    await stripe().webhookEndpoints.update(ours.id, { enabled_events: EVENTS, disabled: false });
  }
}

/** For the admin: whether people can buy, and what's in the way if they can't. */
export async function giftShopStatus(
  origin: string,
): Promise<{ sales: GiftSales; problem?: string }> {
  const sales = giftSales();
  if (sales === "off") {
    return {
      sales,
      problem: !stripeKey()
        ? undefined // not set up yet
        : /^[rs]k_(live|test)_/.test(stripeKey())
          ? "Storage (R2) and email (RESEND_API_KEY) need to be set up first."
          : "STRIPE_SECRET_KEY isn’t a secret key. The right one starts with sk_live_.",
    };
  }
  try {
    await Promise.all([stripe().checkout.sessions.list({ limit: 1 }), listenForPayments(origin)]);
    return { sales };
  } catch (err: any) {
    console.error("gift sales status", err);
    // The plain message, without Stripe's request number in front.
    return { sales, problem: `Stripe said: ${err?.raw?.message || err?.message || err}` };
  }
}
