import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingWidget } from "@/components/BookingWidget";
import { GiftCertificate } from "@/components/GiftCertificate";
import { GiftNotice } from "@/components/GiftNotice";
import { PrintButton } from "@/components/PrintButton";
import { giftIssued, giftStage } from "@/lib/giftShared";
import { findGift } from "@/lib/gifts";
import { getService, site } from "@/lib/site";

export const dynamic = "force-dynamic";

const title = "Gift certificate";
const description = `Good for one session with ${site.practitioner}.`;

// The link belongs to the recipient: it stays out of search engines, and names
// stay out of link previews.
export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: false },
  openGraph: { title, description, siteName: site.name, type: "website", images: ["/og.jpg"] },
  twitter: { card: "summary_large_image", title, description, images: ["/og.jpg"] },
};

/** Above the certificate once it's spoken for; until then it speaks for itself. */
const HEADING = {
  booked: "Your session is booked",
  used: "This gift has been used",
};

export default async function GiftPage({ params }: { params: { code: string } }) {
  const gift = await findGift(params.code);
  const service = gift && getService(gift.serviceId);
  if (!gift || !service) notFound();

  const stage = giftStage(gift);
  const phone = (
    <a href={site.phoneHref} className="whitespace-nowrap underline underline-offset-4">
      {site.phone}
    </a>
  );

  if (stage === "cancelled") {
    return (
      <GiftNotice title="This gift certificate is no longer active">
        <p>Please call or text {phone} with any questions.</p>
      </GiftNotice>
    );
  }

  return (
    <div
      data-gift-page
      className="px-5 pb-[clamp(64px,10vw,120px)] pt-[clamp(20px,4vw,44px)] print:p-0"
    >
      <div className="mx-auto max-w-[920px]">
        {stage !== "ready" && (
          <h1
            className="mb-[clamp(22px,4vw,36px)] text-center font-serif text-ink-900 print:hidden"
            style={{ fontSize: "clamp(36px,5vw,52px)", lineHeight: 1.08 }}
          >
            {HEADING[stage]}
          </h1>
        )}

        {/* The giver's note is left out on purpose: it belongs to the email. */}
        <GiftCertificate
          service={service}
          toName={gift.toName}
          fromName={gift.fromName}
          code={gift.code}
          stamp={stage === "ready" ? undefined : stage}
          issued={gift.purchase && giftIssued(gift)}
          titleAs={stage === "ready" ? "h1" : "h2"}
        />

        {stage === "ready" && (
          <div className="mt-10 print:hidden">
            <BookingWidget
              certificate={{ code: gift.code, serviceId: service.id, toName: gift.toName }}
            />
          </div>
        )}

        <div className="mx-auto mt-6 max-w-[760px] text-center font-sans text-[19px] leading-[1.7] text-ink-500 print:hidden">
          {stage === "ready" ? (
            <>
              <p className="mx-auto max-w-[46ch]">
                Choose a day and time that suits you. Your certificate covers
                the whole session, so there’s nothing to pay.
              </p>
              <p className="mx-auto mt-3 max-w-[46ch]">
                Prefer to arrange it by phone? Call or text {phone}.
              </p>

              <div className="mt-12 border-t border-[color:var(--border)] pt-10">
                <h2 className="font-serif text-[30px] text-ink-900">About your session</h2>
                <p className="mx-auto mt-3 max-w-[52ch]">{service.blurb}</p>
                <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                  {service.category === "phone" ? (
                    <Link href="/medical-intuition" className="btn btn-secondary btn-md">
                      About medical intuition
                    </Link>
                  ) : (
                    <Link href="/about" className="btn btn-secondary btn-md">
                      Meet Mackensie
                    </Link>
                  )}
                  <PrintButton className="btn btn-ghost btn-md">Print certificate</PrintButton>
                </div>
              </div>
            </>
          ) : (
            <p className="mx-auto mt-10 max-w-[46ch]">
              {stage === "booked"
                ? "The day and time are in your confirmation email. To change them, or for anything else, call or text "
                : "For any questions, call or text "}
              {phone}.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
