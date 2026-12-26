# Intelligent Embodiment

Marketing site and online booking for **Intelligent Embodiment** — the somatic
bodywork practice of Mackensie Satya Priya Grant in Shelburne, VT.
_"Awake in the Body."_

Clients can book a **massage session ($150)** or a **medical intuition initial
consult by phone ($75)**, choose an open time, and have the appointment written
straight to the practice's **Google Calendar**, with a calendar invite in the
client's confirmation email.

- **Framework:** Next.js 14 (App Router) + TypeScript + Tailwind CSS
- **Hosting:** Vercel (recommended) — connected to this GitHub repo
- **Calendar:** Google Calendar API via a service account
- **Payments:** Stripe
- **Storage:** Cloudflare R2, for everything managed from `/admin`
- **Assets:** self-contained (SVG mandala); optionally served from Cloudflare R2

---

## Local development

```bash
npm install
cp .env.example .env.local   # fill in values (see below)
npm run dev                  # http://localhost:3000
```

The site works with **no configuration** in "demo mode": every working-hour
slot shows as open and bookings return success without touching a real
calendar. Add the Google credentials below to make bookings live.

## How booking works

1. **Client picks a session** on `/book`.
2. **Picks a date** — only bookable weekdays (default Tue–Sat) are selectable.
3. `GET /api/availability` generates start times within working hours, removes
   anything that collides with existing calendar events (Google _free/busy_) or
   with sessions booked here, plus a buffer, and respects a minimum lead time.
4. **Client picks a time and enters details**, then `POST /api/book`:
   - re-checks the slot is still open (double-booking guard),
   - adds the session to the calendar,
   - emails the client a confirmation with a calendar invite (`.ics`), and
     Mackensie the details.

All availability logic and business details live in **`lib/site.ts`** — edit
prices, hours, buffer, timezone, and bookable weekdays there.

Sessions booked on the website are kept privately in R2
(`booking/bookings.json`), and **Admin → Bookings** lists the ones ahead. Once a
session is on Google's calendar, the calendar decides: move or delete it there,
and its old time opens up again. One that isn't can be cancelled in the admin.

If a session can't be added to the calendar, because it isn't shared with the
website or Google can't be reached, Mackensie's email comes with an invite for
it and also goes to the calendar's own address. The next time the calendar works,
every session ahead that isn't on it yet is added: when `/admin` is opened, or
when someone else books. Until a session is on the calendar, what the client
wrote is kept with it (sessions are deleted a month after they've taken place).

## Notifications for new bookings

The admin app (`/admin`) can notify a phone or computer each time someone books
a session or buys a gift certificate. Turn it on at the top of the page, on each
device that should get them. Tapping a notification opens the bookings.

- **iPhone and iPad:** this only works from the Home Screen, on iOS 16.4 or
  later. Open `/admin` in Safari, tap Share (it may be inside the page menu),
  then "Add to Home Screen", and open it from there.
- **Nothing to set up:** the site makes its own keys the first time and keeps
  them in R2 (`push/keys.json`), next to the list of devices
  (`push/subscriptions.json`). Without those keys, every device would have to
  turn notifications on again.
- Signing out of the admin turns them off on that device.

## Payments (Stripe)

Gift certificates are paid for on Stripe's own page. Without a key, they aren't
for sale. Sessions are booked without paying, and settled afterwards.

A session can also be paid for as it's booked: add `prepaid: true` to it in
`lib/site.ts`. Its time is then held for half an hour while the client pays on
Stripe's page, and booked once they have, at `/book/confirmed`. Massages worked
this way for a short while, so some earlier ones were paid in advance.

- **Set up:** copy the secret key (`sk_live_…`) from
  [Stripe](https://dashboard.stripe.com/apikeys) into Vercel as `STRIPE_API`,
  then redeploy. It also needs Resend and R2. **Admin → Gift Certificates** says
  so when people can't pay, and what Stripe objected to.
- **Webhook:** none to add by hand. The live site registers
  `/api/stripe/webhook` with Stripe itself, so nothing is lost when someone
  closes the page after paying.
- **Refunds:** refund the payment in Stripe. That also cancels the certificate if
  it hasn't been used, or the session, and gives back the coupon. Cancelling in
  the admin doesn't refund anything.
- **Trying it out:** with a test key (`sk_test_…`) only a signed-in admin can
  pay, and only Stripe's test cards work.

## Coupon codes

Created in **Admin → Coupon Codes**. Each takes a percentage or an amount off
massages, consults, gift certificates, or any of these. It works once, up to a
number of times, or without limit, and between two dates if you choose them. The
day someone books or buys is what counts, in Eastern time.

People type the code into the booking form or the gift certificate page. A link
can fill it in for them: `/book?coupon=CODE` or `/gift?coupon=CODE`. When a
coupon covers the whole price there's nothing to pay, so Stripe is skipped. The
admin shows who used each one. They're kept in R2 (`coupons/coupons.json`).

## Website banner

A message at the top of the website, set up in **Admin → Website Banner**. It
shows between two dates, once or every week, month or year, and can have a
button. If the message mentions a coupon code, the button fills it in. When two
banners are due, the newer one shows. `/consult`, `/share`, `/media` and
`/admin` go without. They're kept in R2 (`banners/banners.json`), and a change
takes up to a minute to show.

## Gift certificates

Created in **Admin → Gift Certificates**, each good for one session. The
recipient is emailed their certificate with a link to `/gift/CODE`, where they
can book the session or print the certificate. An optional personal note goes in
the email only: the link and the printout leave it out. The coupon code also
works in the booking form on `/book`. The admin shows whether each certificate
is unused, booked (by whom, and for when), used, or cancelled.

They're stored privately in R2 (`gifts/certificates.json`), so the R2 variables
are required. Emailing them needs Resend; without it, copy the link instead.

### Selling them online

With payments set up, anyone can buy one at `/gift`: they fill in the details,
pay, and the certificate is emailed right away. The buyer gets a confirmation,
Mackensie gets a notice, and the admin shows who bought it with a link to the
payment. The home page and footer link to `/gift` while it's on sale.

- **What's for sale:** the sessions open for booking, at the prices in
  `lib/site.ts`. Pausing a session's bookings pauses its certificates too.
- Bought certificates carry their issue date and "No expiration date", which
  [Vermont asks for](https://legislature.vermont.gov/statutes/section/08/081/02702).

---

## Setup: Google Calendar sync

The site writes to **one** calendar using a Google **service account** (no
per-visitor Google login required).

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and
   create (or pick) a project.
2. **APIs & Services → Library → enable "Google Calendar API".**
3. **APIs & Services → Credentials → Create credentials → Service account.**
   Give it a name; no roles are required.
4. Open the service account → **Keys → Add key → JSON**. A key file downloads.
   From it you need `client_email` and `private_key`.
5. On a computer, in **Google Calendar** (as Mackensie), open the calendar's
   **Settings and sharing → Shared with → Add people and groups**, and add the
   service account's `client_email` with **Make changes and see event details**.
6. Copy that calendar's ID from **Settings → Integrate calendar → Calendar ID**
   (often the account's email address).
7. Set the environment variables (locally in `.env.local`, and in Vercel):

   | Variable | Value |
   |---|---|
   | `GOOGLE_CLIENT_EMAIL` | the service account's `client_email` |
   | `GOOGLE_PRIVATE_KEY` | the `private_key` string (keep the `\n` escapes, wrap in quotes) |
   | `GOOGLE_CALENDAR_ID` | the calendar ID from step 6 |
   | `OWNER_EMAIL` | where practitioner notifications go; it has to be able to receive mail |

> **Tip:** when pasting `GOOGLE_PRIVATE_KEY` into Vercel, paste the value with
> literal `\n` sequences and wrap the whole thing in double quotes. The code
> converts `\n` back into real newlines.

The top of `/admin` says whether bookings reach the calendar, and what's missing
if they don't.

## Optional: email confirmations (Resend)

Confirmations and calendar invites are emailed through a free
[Resend](https://resend.com) account:

- Verify your sending domain in Resend.
- Set `RESEND_API_KEY` and `EMAIL_FROM` (e.g. `Intelligent Embodiment <hello@intelligentembodiment.com>`).

If these are unset, this feature is simply skipped.

Resend only sends. The address on the site and on every invite is
`mackensie@intelligentembodiment.com`. For it to receive mail, the domain needs
MX records too, for example those of an email forwarding service.

## Optional: images on Cloudflare R2

The site ships with no bitmap images (the mandala is SVG), so R2 is optional.
To serve photography from R2:

1. Create an R2 bucket and enable its public `r2.dev` URL (or a custom domain).
2. Set `NEXT_PUBLIC_ASSET_HOST` to that host (e.g. `https://pub-xxxx.r2.dev`).
3. Reference images as `` `${process.env.NEXT_PUBLIC_ASSET_HOST}/photo.jpg` ``.
   `next.config.mjs` already allows `*.r2.dev` and `*.r2.cloudflarestorage.com`
   for the Next.js image optimizer.

---

## Deploying to Vercel

1. Push this repo to GitHub (already on branch
   `claude/embodiment-website-booking-fesh28`; merge to `main` when ready).
2. In [Vercel](https://vercel.com/new), **Import** the GitHub repo. Framework
   preset **Next.js** is auto-detected — no build settings needed.
3. Add the environment variables from the tables above under
   **Settings → Environment Variables** (Production + Preview).
4. Deploy. Then **Settings → Domains → add `intelligentembodiment.com`** and
   point your DNS at Vercel as instructed.

Every push to the connected branch creates a preview deploy; merges to the
production branch go live.

## Design rules

- No eyebrows: never put a small label above a heading, on the site, in emails
  or in print. If a section needs naming, name it in the heading.

## Project structure

```
app/
  layout.tsx              Root layout, fonts, nav/footer
  page.tsx                Home (hero, sessions, about, CTA)
  book/page.tsx           Booking page
  book/confirmed/page.tsx Where Stripe sends clients after paying for a session
  gift/page.tsx           Buy a gift certificate
  gift/thank-you/page.tsx Where Stripe sends the buyer after paying
  gift/[code]/page.tsx    A recipient's gift certificate
  api/availability/route.ts   GET open slots for a date + session
  api/book/route.ts           POST to create the booking, or start paying for it
  api/coupon/route.ts         GET what a coupon or gift certificate takes off
  api/banner/route.ts         GET the banner to show today
  api/gift/checkout/route.ts  POST to start paying for a gift certificate
  api/stripe/webhook/route.ts Stripe's payment and refund notices
components/
  BookingWidget.tsx       Client booking flow (session → date/time → details)
  SessionCard.tsx         The sessions to choose from, massage in brown, consult in indigo
  GiftShop.tsx            Buying a gift certificate
  SiteBanner.tsx          The banner at the top of the site
  Admin*.tsx              The sections of /admin (shared parts in AdminKit.tsx)
  Nav.tsx, Footer.tsx, Mandala.tsx
lib/
  site.ts                 Business details, services, hours  ← edit here
  time.ts                 Timezone-safe date helpers (Intl-based)
  availability.ts         Slot generation + double-booking guard
  google.ts               Google Calendar service-account client
  ics.ts                  .ics invite builder
  email.ts                Optional Resend confirmations
  emails.ts               What the emails say
  bookingDesk.ts          Taking a booking, from the form to the confirmation
  bookings.ts             The sessions booked here, and times held for payment
  payments.ts             Whether people can pay online
  stripe.ts               Payment pages, refunds and Stripe's notices
  coupons.ts              Coupon codes
  banners.ts              Banners
  gifts.ts                Gift certificates (create, email, redeem)
  giftShop.ts             Selling them
  push.ts                 Notifications for new bookings (shown by public/sw.js)
  r2.ts                   Storage
```
