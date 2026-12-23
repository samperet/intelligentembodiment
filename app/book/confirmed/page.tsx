import type { Metadata } from "next";
import Link from "next/link";
import { BookingConfirmed } from "@/components/BookingConfirmed";
import { ForgetDraft } from "@/components/Draft";
import { Notice, PhoneLink } from "@/components/Notice";
import { completeBooking } from "@/lib/bookingDesk";
import { cancellationPolicy, costOf, whenLabel } from "@/lib/bookingShared";
import { serviceLocation } from "@/lib/office";
import { payments } from "@/lib/payments";
import { getService } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export const metadata: Metadata = {
  title: "Your booking",
  robots: { index: false, follow: false },
};

/** Where Stripe sends clients after paying for a session. */
export default async function BookingConfirmedPage({
  searchParams,
}: {
  searchParams: { session_id?: string | string[] };
}) {
  const order = payments() === "off" ? null : await completeBooking(searchParams.session_id);
  if (order?.state === "processing") {
    return (
      <Notice title="Thank you. Your payment is on its way">
        <p>
          We’ll email your confirmation as soon as it goes through. Questions?
          Call or text <PhoneLink />.
        </p>
      </Notice>
    );
  }
  if (order?.state !== "paid") {
    return (
      <Notice title="We couldn’t find a payment">
        <p>
          If you’ve just paid, your confirmation will arrive by email. If not,
          your session isn’t booked yet. Questions? Call or text <PhoneLink />.
        </p>
        <Link href="/book?resume=1" className="btn btn-primary btn-md mt-8">
          Book a session
        </Link>
      </Notice>
    );
  }

  const { booking } = order;
  const service = getService(booking.serviceId)!;
  const when = whenLabel(booking.start, booking.timeZone);
  const another = (
    <Link href="/book" className="btn btn-secondary btn-md mt-8">
      Book a session
    </Link>
  );
  if (booking.cancelled) {
    return (
      <Notice title="This session was cancelled">
        <p>
          To arrange another time, book below or call or text <PhoneLink />.
        </p>
        {another}
      </Notice>
    );
  }
  if (new Date(booking.start) < new Date()) {
    return (
      <Notice title="This session is in the past">
        <p>
          Your {service.name} was on {when}.
        </p>
        {another}
      </Notice>
    );
  }

  const cost = costOf(booking);
  return (
    <div className="px-5 py-[clamp(36px,7vw,88px)]">
      <ForgetDraft form="booking" />
      <div className="mx-auto max-w-[680px] rounded-2xl bg-paper-2 px-6 py-8 shadow-md ring-1 ring-[color:var(--border)] sm:px-12 sm:py-10">
        <BookingConfirmed
          service={service.name}
          when={when}
          where={serviceLocation(service)}
          email={booking.email}
          cost={cost}
          byPhone={service.category === "phone"}
          unreached={order.tried && !booking.confirmed}
          titleAs="h1"
        >
          <p className="mt-7 rounded-lg bg-sand px-5 py-4 text-left font-sans text-[16px] leading-[1.6] text-ink-600">
            <span className="font-semibold text-ink-700">Need to change your time?</span> Reply to
            your confirmation email, or call or text <PhoneLink />. {cancellationPolicy(cost)}
          </p>
          <Link href="/" className="btn btn-secondary btn-md mt-8">
            Done
          </Link>
        </BookingConfirmed>
      </div>
    </div>
  );
}
