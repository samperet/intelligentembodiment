import type { Metadata } from "next";
import { headers } from "next/headers";
import { GiftNotice } from "@/components/GiftNotice";
import { GiftShop } from "@/components/GiftShop";
import { isAdminCookie } from "@/lib/adminAuth";
import { canBuyGifts, giftSales } from "@/lib/giftSales";
import { getBookingSettings } from "@/lib/r2";
import { giftServices, site } from "@/lib/site";

export const dynamic = "force-dynamic";

const title = "Gift certificates";
const description = `Give someone a massage or a medical intuition consult with ${site.practitioner}. Buy a gift certificate online and it’s emailed right away, with a note from you.`;
const images = [
  { url: `${site.origin}/imagery/gift-certificate.jpg`, width: 1600, height: 887, alt: title },
];

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: site.name, type: "website", images },
  twitter: { card: "summary_large_image", title, description, images },
};

export default async function GiftShopPage() {
  const isAdmin = isAdminCookie(headers().get("cookie"));
  const services = canBuyGifts(isAdmin) ? giftServices(await getBookingSettings()) : [];

  if (services.length === 0) {
    return (
      <GiftNotice title="Give a gift certificate">
        <p>
          To give someone a session with Mackensie, please call or text{" "}
          <a href={site.phoneHref} className="whitespace-nowrap underline underline-offset-4">
            {site.phone}
          </a>
          .
        </p>
      </GiftNotice>
    );
  }

  return (
    <div className="px-5 pb-[clamp(64px,10vw,120px)] pt-[clamp(28px,5vw,56px)]">
      <div className="mx-auto mb-[clamp(32px,5vw,52px)] max-w-[720px] text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mandala.png" alt="" width={72} height={72} className="mx-auto mb-6" />
        <h1
          className="text-balance font-serif text-ink-900"
          style={{ fontSize: "clamp(36px,5vw,56px)", lineHeight: 1.05 }}
        >
          Give a gift certificate
        </h1>
        <p className="mx-auto mt-4 max-w-[34ch] text-balance font-sans text-[20px] leading-[1.6] text-ink-500">
          One session with Mackensie, for someone you love. They choose the day
          and time.
        </p>
      </div>
      {giftSales() === "test" && (
        <p className="mx-auto mb-8 max-w-[1120px] rounded-lg bg-sand px-5 py-4 text-center font-sans text-[17px] leading-[1.6] text-ink-700">
          Stripe is in test mode, so only you can see this page, while you’re
          signed in to the admin. Pay with card{" "}
          <span className="whitespace-nowrap">4242 4242 4242 4242</span>, any
          future date, and any CVC.
        </p>
      )}
      <GiftShop services={services} />
    </div>
  );
}
