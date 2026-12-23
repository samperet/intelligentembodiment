// ─────────────────────────────────────────────────────────────────────────────
// Branded transactional email templates (booking + retreat newsletter).
// Table-based, inline-styled HTML for broad email-client support, matching the
// site's copper / indigo / cream palette. Each builder returns { subject,
// html, text }.
// ─────────────────────────────────────────────────────────────────────────────

import {
  cancellationPolicy,
  costLabel,
  unbroken,
  whenLabel,
  yourTime,
  type Cost,
} from "./bookingShared";
import type { GiftPurchase } from "./giftShared";
import { site, type Service } from "./site";

const HOST = site.origin;
const MANDALA = `${HOST}/mandala.png`;

// Palette (from the design system)
const COPPER = "#A66B4E";
const INDIGO = "#3A366F";
const INK = "#211F33";
const INK_SOFT = "#5B5772";
const MUTED = "#9A927F";
const PAPER = "#F1EAE0";
const CARD = "#FCF9F3";
const BORDER = "#E7DDCF";

const P = `font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:${INK_SOFT};`;

export type Email = { subject: string; html: string; text: string };

function esc(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function firstName(name: string): string {
  return (name.trim().split(/\s+/)[0] || name).trim();
}

function detailRow(label: string, value: string): string {
  return `<tr>
    <td style="padding:9px 14px 9px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:24px;letter-spacing:1px;text-transform:uppercase;color:${COPPER};width:84px;white-space:nowrap;vertical-align:top;">${label}</td>
    <td style="padding:9px 0;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.5;color:${INK};word-break:break-word;vertical-align:top;">${value}</td>
  </tr>`;
}

/** An address to write to. If it has to break, it breaks after the @. */
function mailto(email: string): string {
  return `<a href="mailto:${esc(email)}" style="color:${INDIGO};">${esc(email).replace("@", "@<wbr>")}</a>`;
}

function signature(): string {
  return `<p style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:17px;color:${COPPER};text-align:center;margin:28px 0 0;">With care,<br>Mackensie Satya Priya</p>`;
}

function shell(opts: {
  preheader: string;
  heading: string;
  inner: string;
  /** Its own block above the letter (the gift certificate). */
  banner?: string;
  width?: number;
}): string {
  const year = new Date().getFullYear();
  const width = opts.width ?? 600;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${esc(opts.heading)}</title>${opts.banner ? `\n<style>${KEEP_LIGHT}</style>` : ""}
</head>
<body class="body" style="margin:0;padding:0;background:${PAPER};-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${PAPER};">${esc(opts.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};">
    <tr><td align="center" style="padding:36px 16px;">
      <table role="presentation" width="${width}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${width}px;">

        <tr><td align="center" style="padding:4px 0 26px;">
          <img src="${MANDALA}" width="58" height="58" alt="" style="display:block;margin:0 auto 12px;">
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:19px;letter-spacing:3px;color:${INDIGO};text-transform:uppercase;">Intelligent Embodiment</div>
          <div style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:14px;color:${COPPER};margin-top:5px;">Awake in the Body</div>
        </td></tr>
${opts.banner ? `\n        <tr><td style="padding:0 0 18px;">${opts.banner}</td></tr>\n` : ""}
        <tr><td style="background:${CARD};border:1px solid ${BORDER};border-radius:14px;padding:40px 38px 34px;">
          <h1 style="font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:31px;line-height:1.15;color:${INK};text-align:center;margin:0 0 24px;">${opts.heading}</h1>
          ${opts.inner}
        </td></tr>

        <tr><td align="center" style="padding:26px 20px 6px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.8;color:${INK_SOFT};">
          <a href="${site.phoneHref}" style="color:${INK_SOFT};text-decoration:none;">${site.phone}</a>
          <br><a href="mailto:${site.email}" style="color:${INK_SOFT};text-decoration:none;">${site.email}</a>
          <br>${esc(site.town)}
        </td></tr>
        <tr><td align="center" style="padding:2px 20px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:${MUTED};">© ${year} Intelligent Embodiment</td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// ── Booking: confirmation to the client ──────────────────────────────────────
export function bookingClientEmail(o: {
  name: string;
  service: string;
  cost: Cost;
  start: string;
  /** Where they are, for a call, so it can say when it is by their own clock. */
  timeZone?: string;
  where: string;
  /** A phone consult, so the greeting can't mention the massage table. */
  byPhone: boolean;
}): Email {
  const cost = o.cost.gift
    ? "Gift certificate"
    : `${o.cost.prepaid ? "Paid " : ""}${costLabel(o.cost)}`;
  const policy = cancellationPolicy(o.cost);
  const lookForward = o.byPhone ? "speaking with you" : "meeting you on the table";
  const eastern = whenLabel(o.start);
  const yours = yourTime(o.start, o.timeZone);
  const when = whenLabel(o.start, o.timeZone); // both
  const inner = `
    <p style="${P}text-align:center;margin:0 0 24px;">Dear ${esc(firstName(o.name))}, thank you for booking. I look forward to ${lookForward}.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${BORDER};border-bottom:1px solid ${BORDER};margin:0 0 22px;">
      ${detailRow("Session", `${esc(o.service)} &nbsp;&middot;&nbsp; ${esc(cost)}`)}
      ${detailRow("When", `${esc(unbroken(eastern))}${yours ? `<div style="margin-top:6px;">${esc(unbroken(yours))}</div>` : ""}`)}
      ${detailRow("Where", esc(o.where))}
    </table>
    <p style="${P}text-align:center;margin:0 0 14px;">A calendar invitation is attached. Need to change your time? Simply reply to this email or call ${site.phone}.</p>
    <p style="${P}text-align:center;margin:0;">${esc(policy)}</p>
    ${signature()}`;
  return {
    subject: `Confirmed: ${o.service} on ${eastern}`,
    html: shell({
      preheader: `Your ${o.service} is confirmed for ${when}.`,
      heading: "You’re booked",
      inner,
    }),
    text: `Dear ${firstName(o.name)},

Thank you for booking. Your ${o.service} (${cost}) is confirmed for ${when}. Where: ${o.where}.

A calendar invitation is attached. To reschedule, reply to this email or call ${site.phone}.

${policy}

With care,
Mackensie Satya Priya
Intelligent Embodiment`,
  };
}

// ── Booking: notification to the practitioner ────────────────────────────────
export function bookingOwnerEmail(o: {
  name: string;
  email: string;
  phone: string;
  service: string;
  cost: Cost;
  /** Its page in Stripe, when they paid online. */
  payment?: string;
  test?: boolean;
  when: string;
  notes?: string;
  /** False when the event couldn't be added to the calendar automatically. */
  onCalendar: boolean;
  /** Something else is on at that time. */
  clash: boolean;
}): Email {
  const { onCalendar } = o;
  // What to collect from the client, unless it's been taken care of.
  const settled = o.payment
    ? `Paid online: ${costLabel(o.cost)}`
    : o.cost.gift
      ? `Gift certificate ${o.cost.gift}, nothing to collect`
      : !o.cost.price && `${costLabel(o.cost)}, nothing to collect`;
  const cost = settled || costLabel(o.cost);
  const test = o.test ? "TEST, not a real payment: " : "";
  const clash =
    "Something else is already on at that time. They finished paying just after it was given up. Please get in touch to find another time, or refund the payment.";
  const rows = [
    detailRow("Client", esc(o.name)),
    detailRow("Email", mailto(o.email)),
    detailRow(
      "Cell",
      `<a href="tel:${esc(o.phone.replace(/[^\d+]/g, ""))}" style="color:${INDIGO};">${esc(o.phone)}</a>`,
    ),
    detailRow("Session", settled ? esc(o.service) : `${esc(o.service)} &nbsp;&middot;&nbsp; ${esc(cost)}`),
    settled
      ? detailRow(
          "Payment",
          `${esc(settled)}${o.payment ? `<br><a href="${o.payment}" style="color:${INDIGO};">See or refund it in Stripe</a>` : ""}`,
        )
      : "",
    detailRow("When", esc(o.when)),
    o.notes ? detailRow("Notes", esc(o.notes).replace(/\n/g, "<br>")) : "",
  ].join("");
  const inner = `
    <p style="${P}text-align:center;margin:0 0 24px;">${o.clash ? `<strong>${clash}</strong>` : "A new session has been booked."}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${BORDER};border-bottom:1px solid ${BORDER};">
      ${rows}
    </table>
    <p style="${P}text-align:center;margin:22px 0 0;">${
      onCalendar
        ? "The event has been added to your calendar."
        : "<strong>This booking could not be added to your calendar automatically. Please add it now</strong> (the attached invite will do it)."
    } Reply to reach ${esc(firstName(o.name))} directly.</p>`;
  return {
    subject: `${test}${onCalendar ? "New booking" : "New booking, add to your calendar"}: ${o.service}, ${o.name} (${o.when})`,
    html: shell({
      preheader: `${o.name} booked a ${o.service} for ${o.when}.`,
      heading: "A new session",
      inner,
    }),
    text: `${test}New booking${onCalendar ? "" : " (NOT on your calendar yet: please add it)"}${o.clash ? `\n\n${clash}` : ""}\n\nClient: ${o.name}\nEmail: ${o.email}\nCell: ${o.phone}\nSession: ${o.service} (${cost})${o.payment ? `\nSee or refund the payment: ${o.payment}` : ""}\nWhen: ${o.when}${o.notes ? `\nNotes: ${o.notes}` : ""}`,
  };
}

// ── Gift certificate: to its recipient ───────────────────────────────────────
// Handwriting without a web font: Snell Roundhand on Apple devices, Gabriola on
// Windows, the system script on Android.
const SCRIPT = "font-family:'Snell Roundhand',Gabriola,cursive;";
const FOIL = "#E0BEA9"; // light copper, on indigo
const HAIRLINE = "#8E747F"; // the same at half strength
const PLATE = "#E8CDBC"; // behind the code
// In dark mode, Gmail on iPhones turns light lettering dark but leaves the art
// behind it as it is. These two layers turn it back, and only Gmail sees them:
// hteumeuleu.com/2021/fixing-gmail-dark-mode-css-blend-modes
const KEEP_LIGHT =
  "u + .body .gmail-blend-screen { background:#000; mix-blend-mode:screen; } u + .body .gmail-blend-difference { background:#000; mix-blend-mode:difference; }";
// For what the giver types: a long web address wraps instead of stretching the email.
const WRAP = "overflow-wrap:anywhere;word-break:break-word;";

/**
 * The certificate, matching components/GiftCertificate.tsx, plus the giver's
 * note. The admin form previews this one. Flat copper behind the code, since
 * Outlook and Yahoo don't show gradients.
 */
export function giftCertificate(o: {
  toName: string;
  fromName?: string;
  message?: string;
  code: string;
  service: Pick<Service, "name" | "category">;
}): string {
  // Emails sent before this one still load imagery/gift-email.jpg.
  const art = `${HOST}/imagery/gift-email-wide.jpg`;
  const rule = `<td width="62"><div style="height:1px;line-height:1px;font-size:0;background:${HAIRLINE};">&nbsp;</div></td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">
            <tr><td background="${art}" bgcolor="#322E62" style="background-color:#322E62;background-image:url(${art});background-position:center;background-size:cover;border-radius:22px;padding:10px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border:1px solid ${HAIRLINE};border-radius:14px;">
                <tr><td align="center" style="padding:24px 20px 26px;text-align:center;">
                  <img src="${HOST}/imagery/mandala-white.png" width="48" height="48" alt="" style="display:block;margin:0 auto 12px;">
                  <div class="gmail-blend-screen"><div class="gmail-blend-difference">
                  <div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.2;color:${FOIL};">Gift Certificate</div>
                  <div style="${SCRIPT}${WRAP}font-size:${o.toName.length > 20 ? 34 : 46}px;line-height:1.2;color:#FFFFFF;margin:4px 0 10px;">${esc(o.toName)}</div>
                  <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;"><tr>${rule}<td style="padding:0 9px;font-size:9px;line-height:9px;color:${FOIL};">&#9670;</td>${rule}</tr></table>
                  <div style="font-family:Georgia,'Times New Roman',serif;font-size:29px;line-height:1.2;color:#FFFFFF;margin:14px 0 4px;">One ${esc(o.service.name)}</div>
                  <div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#E0DEEC;">${o.service.category === "phone" ? "by phone with" : "with"} Mackensie Satya Priya</div>
                  ${
                    o.message
                      ? `<div style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:19px;line-height:1.5;color:#F2E3D8;margin:16px auto 0;max-width:540px;text-wrap:balance;${WRAP}">&ldquo;${esc(o.message).replace(/\n/g, "<br>")}&rdquo;</div>`
                      : ""
                  }
                  ${
                    o.fromName
                      ? `<div style="margin:${o.message ? 8 : 12}px 0 0;color:#FFFFFF;"><span style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:${FOIL};">From</span>${o.fromName.length > 22 ? "<br>" : "&nbsp;&nbsp;"}<span style="${SCRIPT}${WRAP}font-size:30px;line-height:1.3;">${esc(o.fromName)}</span></div>`
                      : ""
                  }
                  </div></div>
                  <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:18px auto 0;border-collapse:separate;"><tr><td bgcolor="${PLATE}" style="background-color:${PLATE};border-radius:12px;padding:3px;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border:1px solid #B09792;border-radius:9px;"><tr><td align="center" style="padding:10.5px 18px 7.5px;text-align:center;font-family:Arial,Helvetica,sans-serif;">
                      <div style="font-size:15px;line-height:15px;letter-spacing:1.5px;padding-left:1.5px;color:${INDIGO};">Coupon Code</div>
                      <div style="font-size:22px;line-height:22px;font-weight:bold;letter-spacing:2px;padding-left:2px;margin-top:6px;color:#201E3E;white-space:nowrap;">${o.code}</div>
                    </td></tr></table>
                  </td></tr></table>
                </td></tr>
              </table>
            </td></tr>
          </table>`;
}

export function giftEmail(o: {
  toName: string;
  fromName?: string;
  message?: string;
  code: string;
  service: Pick<Service, "name" | "category">;
  /** The date on a certificate that was bought. */
  issued?: string;
}): Email {
  const url = `${HOST}/gift/${o.code}`;
  const service = o.service.name;
  const byPhone = o.service.category === "phone";
  const from = o.fromName ? ` from ${o.fromName}` : "";
  const opening = `you have a gift${from}: one ${service} with me${byPhone ? ", by phone" : ""}, whenever you’re ready.`;
  const how =
    "Choose a day and time that suits you. Your certificate covers the whole session, so there is nothing to pay.";
  const inner = `
    <p style="${P}text-align:center;font-size:17px;margin:0 0 14px;">Dear ${esc(o.toName)}, ${esc(opening)}</p>
    <p style="${P}text-align:center;font-size:17px;margin:0 0 26px;">${how}</p>
    <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 26px;border-collapse:separate;"><tr><td bgcolor="${COPPER}" style="background:${COPPER};border-radius:999px;"><a href="${url}" style="display:inline-block;padding:17px 34px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:#FFFFFF;text-decoration:none;">Book your session</a></td></tr></table>
    <p style="${P}text-align:center;margin:0;">Prefer to arrange it by phone? Call or text <a href="${site.phoneHref}" style="color:${COPPER};white-space:nowrap;">${site.phone}</a>, or simply reply to this email. You can also <a href="${url}" style="color:${COPPER};">view or print your certificate</a>.${o.issued ? ` It was issued ${o.issued} and has no expiration date.` : ""}</p>
    ${signature()}`;
  return {
    subject: o.fromName
      ? `${o.fromName} sent you a gift: a ${service}`
      : `Your gift certificate for a ${service}`,
    html: shell({
      preheader: `One ${service} with Mackensie Satya Priya${from ? `, a gift${from}` : ""}.`,
      heading: "Your session is waiting",
      inner,
      banner: giftCertificate(o),
      width: 680, // room for the certificate to be wider than it is tall
    }),
    text: `Dear ${o.toName},

${opening[0].toUpperCase()}${opening.slice(1)}
${o.message ? `\n"${o.message}"${o.fromName ? `\n${o.fromName}` : ""}\n` : ""}
Coupon Code: ${o.code}

${how}

Book your session: ${url}

Prefer to arrange it by phone? Call or text ${site.phone}, or simply reply to this email.
${o.issued ? `\nIssued ${o.issued}. It has no expiration date.\n` : ""}
With care,
Mackensie Satya Priya
Intelligent Embodiment`,
  };
}

// ── Gift certificate bought on the website: to the buyer, and to Mackensie ───
/** ["Paid", "$127.50 ($22.50 off with HOLIDAY15)"], or its price when a coupon covered it all. */
const paidFor = ({ payment, amount, off, coupon }: GiftPurchase) =>
  [payment ? "Paid" : "Price", costLabel({ price: amount, off, coupon })] as const;

type GiftSale = {
  toName: string;
  toEmail: string;
  fromName?: string;
  message?: string;
  code: string;
  service: Pick<Service, "name">;
  issued: string;
  purchase: GiftPurchase;
  /** Whether the certificate itself has been emailed. */
  delivered: boolean;
};

export function giftBuyerEmail(o: GiftSale): Email {
  const url = `${HOST}/gift/${o.code}`;
  const [paid, price] = paidFor(o.purchase);
  const thanks = `thank you for giving ${o.toName} a ${o.service.name} with me.`;
  const where = !o.delivered
    ? `The certificate hasn’t reached ${o.toEmail} yet. I’ll keep trying, and you can also send it yourself with the link below.`
    : o.toEmail === o.purchase.email
      ? "The certificate is in a separate email to you, ready to forward. You can also print it to give by hand."
      : `I’ve emailed the certificate${o.message ? ", with your note," : ""} to ${o.toEmail}. You can also print it to give by hand.`;
  const more = `It has no expiration date. If anything needs changing, simply reply to this email or call or text`;
  const inner = `
    <p style="${P}text-align:center;font-size:17px;margin:0 0 14px;">Dear ${esc(o.fromName ?? o.purchase.name)}, ${esc(thanks)}</p>
    <p style="${P}text-align:center;font-size:17px;margin:0 0 24px;${WRAP}">${esc(where)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${BORDER};border-bottom:1px solid ${BORDER};margin:0 0 26px;">
      ${detailRow("Gift", `One ${esc(o.service.name)}`)}
      ${detailRow("For", esc(o.toName))}
      ${detailRow(paid, esc(price))}
      ${detailRow("Date", esc(o.issued))}
      ${detailRow("Coupon code", o.code)}
    </table>
    <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 26px;border-collapse:separate;"><tr><td bgcolor="${COPPER}" style="background:${COPPER};border-radius:999px;"><a href="${url}" style="display:inline-block;padding:17px 34px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:#FFFFFF;text-decoration:none;">View or print it</a></td></tr></table>
    <p style="${P}text-align:center;margin:0;">${more} <a href="${site.phoneHref}" style="color:${COPPER};white-space:nowrap;">${site.phone}</a>.</p>
    ${signature()}`;
  return {
    subject: `Thank you for your gift to ${o.toName}`,
    html: shell({ preheader: `One ${o.service.name} for ${o.toName}.`, heading: "Thank you", inner }),
    text: `Dear ${o.fromName ?? o.purchase.name},

${thanks[0].toUpperCase()}${thanks.slice(1)}

${where}

Gift: One ${o.service.name}
For: ${o.toName}
${paid}: ${price}
Date: ${o.issued}
Coupon code: ${o.code}

View or print it: ${url}

${more} ${site.phone}.

With care,
Mackensie Satya Priya
Intelligent Embodiment`,
  };
}

export function giftSoldEmail(o: GiftSale): Email {
  const { purchase } = o;
  const [paid, price] = paidFor(purchase);
  const settled = purchase.payment ? "It’s paid for" : "A coupon covered it";
  const status = o.delivered
    ? `${settled}, and it’s already been emailed, so there’s nothing you need to do.`
    : `${settled}, but it couldn’t be emailed to ${o.toEmail} yet. The site will keep trying. You can also send it from Admin → Gift Certificates.`;
  const inner = `
    <p style="${P}text-align:center;margin:0 0 24px;">${esc(status)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${BORDER};border-bottom:1px solid ${BORDER};">
      ${detailRow("Gift", `One ${esc(o.service.name)}`)}
      ${detailRow(paid, esc(price))}
      ${detailRow("Bought by", `${esc(purchase.name)}<br>${mailto(purchase.email)}`)}
      ${detailRow("For", `${esc(o.toName)}<br>${mailto(o.toEmail)}`)}
      ${o.message ? detailRow("Note", esc(o.message).replace(/\n/g, "<br>")) : ""}
      ${detailRow("Coupon code", o.code)}
    </table>`;
  const test = purchase.test ? "TEST, not a real payment: " : "";
  return {
    subject: `${test}Gift certificate sold: ${o.service.name} for ${o.toName}`,
    html: shell({
      preheader: `${purchase.name} bought a ${o.service.name} for ${o.toName}.`,
      heading: "You sold a gift certificate",
      inner,
    }),
    text: `${test}Gift certificate sold

${status}

Gift: One ${o.service.name}
${paid}: ${price}
Bought by: ${purchase.name}, ${purchase.email}
For: ${o.toName}, ${o.toEmail}${o.message ? `\nNote: ${o.message}` : ""}
Coupon code: ${o.code}`,
  };
}

// ── Retreat newsletter: confirmation to the subscriber ───────────────────────
export function retreatClientEmail(o: { name: string }): Email {
  const inner = `
    <p style="${P}text-align:center;margin:0 0 18px;">Dear ${esc(firstName(o.name))}, thank you for your interest.</p>
    <p style="${P}text-align:center;margin:0 0 6px;">You&rsquo;ll be among the first to hear when a new retreat, women&rsquo;s circle, or immersion opens. There is nothing scheduled just yet, but beautiful gatherings are always taking shape. Until then, be well.</p>
    ${signature()}`;
  return {
    subject: "You’re on the list — Intelligent Embodiment retreats",
    html: shell({
      preheader: "We’ll be in touch when a new retreat opens.",
      heading: "You’re on the list",
      inner,
    }),
    text: `Dear ${firstName(o.name)},

Thank you for your interest. You'll be among the first to hear when a new retreat, women's circle, or immersion opens. Nothing is scheduled just yet, but beautiful gatherings are always taking shape. Until then, be well.

With care,
Mackensie Satya Priya
Intelligent Embodiment`,
  };
}

// ── Retreat newsletter: notification to the practitioner ─────────────────────
export function retreatOwnerEmail(o: { name: string; email: string }): Email {
  const inner = `
    <p style="${P}text-align:center;margin:0 0 24px;">Someone would like to hear about future retreats.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${BORDER};border-bottom:1px solid ${BORDER};">
      ${detailRow("Name", esc(o.name))}
      ${detailRow("Email", mailto(o.email))}
    </table>`;
  return {
    subject: `New retreat interest: ${o.name}`,
    html: shell({
      preheader: `${o.name} joined the retreat list.`,
      heading: "New retreat interest",
      inner,
    }),
    text: `New retreat interest\n\nName: ${o.name}\nEmail: ${o.email}`,
  };
}
