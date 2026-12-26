import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingWidget } from "@/components/BookingWidget";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Book a Session",
  description: `Book a massage session or a medical intuition consult with ${site.practitioner} at ${site.name}.`,
};

export default function BookPage({
  searchParams,
}: {
  searchParams: { service?: string };
}) {
  return (
    <div className="px-6 py-16">
      <div className="ie-container mb-10 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mandala.png"
          alt=""
          width={72}
          height={72}
          className="mx-auto mb-6"
        />
        <h1
          className="font-serif text-ink-900"
          style={{ fontSize: "clamp(34px,5vw,54px)", lineHeight: 1.05 }}
        >
          Reserve your session
        </h1>
        <p className="mx-auto mt-4 max-w-[34ch] text-balance font-sans text-[20px] leading-[1.6] text-ink-500">
          When you book, we’ll send you a confirmation email with a calendar
          invite.
        </p>
      </div>
      <Suspense>
        <BookingWidget initialService={searchParams.service} />
      </Suspense>
    </div>
  );
}
