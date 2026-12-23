import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ForgetDraft } from "@/components/Draft";
import { GiftCertificate } from "@/components/GiftCertificate";
import { Notice, PhoneLink } from "@/components/Notice";
import { PrintButton } from "@/components/PrintButton";
import { giftIssued } from "@/lib/giftShared";
import { completeGiftCheckout, freeGiftOrder } from "@/lib/giftShop";
import { payments } from "@/lib/payments";
import { getService } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export const metadata: Metadata = {
  title: "Thank you",
  robots: { index: false, follow: false },
};

type Param = string | string[] | undefined;

/** Where Stripe sends the buyer after paying, and where a coupon that covers it all leads. */
export default async function GiftThankYouPage({
  searchParams,
}: {
  searchParams: { session_id?: Param; gift?: Param };
}) {
  const order = searchParams.gift
    ? await freeGiftOrder(searchParams.gift)
    : payments() === "off"
      ? null
      : await completeGiftCheckout(searchParams.session_id);
  if (order?.state === "processing") {
    return (
      <Notice title="Thank you. Your payment is on its way">
        <p>
          Your bank is still processing it, which can take a few days. The
          certificate is emailed as soon as it goes through. Questions? Call or
          text <PhoneLink />.
        </p>
      </Notice>
    );
  }
  if (order?.state !== "paid") {
    return (
      <Notice title="We couldn’t find a payment">
        <p>
          If you’ve just paid, your confirmation will arrive by email. For
          anything else, please call or text <PhoneLink />.
        </p>
        <Link href="/gift" className="btn btn-secondary btn-md mt-8">
          Give a gift certificate
        </Link>
      </Notice>
    );
  }

  const { gift } = order;
  const service = getService(gift.serviceId);
  // One that's been used or cancelled has a page that says so.
  if (gift.status !== "active" || !service) redirect(`/gift/${gift.code}`);
  const buyer = gift.purchase?.email ?? "";
  const toBuyer = gift.toEmail === buyer;

  return (
    <div
      data-gift-page
      className="px-5 pb-[clamp(64px,10vw,120px)] pt-[clamp(28px,5vw,56px)] print:p-0"
    >
      <ForgetDraft form="gift" />
      <div className="mx-auto max-w-[920px]">
        <div className="mx-auto mb-[clamp(28px,4vw,44px)] max-w-[720px] text-center print:hidden">
          <h1
            className="font-serif text-ink-900"
            style={{ fontSize: "clamp(40px,5.4vw,60px)", lineHeight: 1.05 }}
          >
            Thank you
          </h1>
          <div className="mt-4 space-y-3 text-balance break-words font-sans text-[20px] leading-[1.6] text-ink-500">
            {order.tried && order.waiting.includes("recipient") ? (
              <p>
                {gift.toName}’s certificate is ready, but we couldn’t email it to{" "}
                <strong>{gift.toEmail}</strong> just now. We’ll keep trying, and
                you can print it here.
              </p>
            ) : toBuyer ? (
              <p>
                {gift.toName}’s certificate is on its way to you at{" "}
                <strong>{buyer}</strong>, ready to forward. You can also print it
                here.
              </p>
            ) : (
              <p>
                {gift.toName}’s certificate is on its way to{" "}
                <strong>{gift.toEmail}</strong>, and your confirmation to{" "}
                <strong>{buyer}</strong>.
              </p>
            )}
          </div>
        </div>

        <GiftCertificate
          service={service}
          toName={gift.toName}
          fromName={gift.fromName}
          code={gift.code}
          issued={giftIssued(gift)}
        />

        <div className="mt-9 text-center font-sans text-[19px] leading-[1.7] text-ink-500 print:hidden">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <PrintButton className="btn btn-primary btn-lg">Print certificate</PrintButton>
            <Link href="/gift" className="btn btn-ghost btn-md">
              Give another
            </Link>
          </div>
          <p className="mx-auto mt-6 max-w-[46ch] text-balance">
            Something to change, or a question? Call or text <PhoneLink />.
          </p>
        </div>
      </div>
    </div>
  );
}
