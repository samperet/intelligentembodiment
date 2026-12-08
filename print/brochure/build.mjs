// Builds the tri-fold brochure PDF (and PNG previews) from brochure.html.
// Optional artwork goes in art/: cover.jpg, inside.jpg, accent.png.
// Prices, the follow-up rate, the cancellation policy, and years of practice
// are read from the website's own code so the brochure matches the site.
//
//   npm install --no-save qrcode playwright-core
//   node print/brochure/build.mjs [path-to-chromium]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

const site = read("lib/site.ts");
const content = read("lib/content.ts");
const pick = (src, re, label) => {
  const m = src.match(re);
  if (!m) throw new Error(`Couldn't find ${label} in the site code.`);
  return m[1];
};
const priceOf = (id) =>
  pick(site, new RegExp(`id: "${id}"[\\s\\S]*?price: (\\d+)`), `${id} price`);
const year = new Date().getFullYear();

const values = {
  CONSULT_PRICE: priceOf("phone-consultation"),
  MASSAGE_PRICE: priceOf("massage-60"),
  FOLLOW_UP: pick(site, /followUpCallRate: (\d+)/, "follow-up rate"),
  CANCELLATION: pick(site, /cancellationPolicy:\s*"([^"]+)"/, "cancellation policy"),
  BODYWORK: String(year - Number(pick(content, /BODYWORK_SINCE = (\d+)/, "bodywork start"))),
  YOGA: String(year - Number(pick(content, /YOGA_TEACHING_SINCE = (\d+)/, "yoga start"))),
};

// The QR code opens the homepage booking section, tagged so bookings made
// from the brochure show "brochure" as their source.
const BOOKING_URL = "https://www.intelligentembodiment.com/?utm_source=brochure#book";
values.QR = await QRCode.toString(BOOKING_URL, {
  type: "svg",
  errorCorrectionLevel: "M",
  margin: 0,
  color: { dark: "#211F33", light: "#0000" },
});

let html = fs.readFileSync(path.join(here, "brochure.html"), "utf8");
for (const [k, v] of Object.entries(values)) html = html.replaceAll(`{{${k}}}`, v);
const leftover = html.match(/\{\{[A-Z_]+\}\}/);
if (leftover) throw new Error(`Unfilled placeholder ${leftover[0]}`);

const art = ["cover.jpg", "inside.jpg", "accent.png"].map(
  (f) => `${f}: ${fs.existsSync(path.join(here, "art", f)) ? "used" : "missing (gradient fallback)"}`,
);
console.log("Artwork:", art.join(", "));

const built = path.join(here, ".brochure.build.html");
fs.writeFileSync(built, html);

const executablePath = process.argv[2] || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage({ viewport: { width: 1056, height: 816 }, deviceScaleFactor: 2 });
  await page.goto("file://" + built, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);

  const pdf = path.join(here, "Intelligent-Embodiment-Trifold.pdf");
  await page.pdf({ path: pdf, width: "11in", height: "8.5in", printBackground: true, preferCSSPageSize: true });

  const sheets = page.locator(".sheet");
  await sheets.nth(0).screenshot({ path: path.join(here, "preview-1-outside.png") });
  await sheets.nth(1).screenshot({ path: path.join(here, "preview-2-inside.png") });
  console.log("Wrote", path.relative(root, pdf), "and previews.", values);
} finally {
  await browser.close();
  fs.rmSync(built, { force: true });
}
