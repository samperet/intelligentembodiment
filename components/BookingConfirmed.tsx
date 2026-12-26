import { costLabel, type Cost } from "@/lib/bookingShared";

/** "You're booked", in the booking pop-up and on the page people come back to after paying. */
export function BookingConfirmed({
  service,
  when,
  where,
  email,
  cost,
  byPhone,
  unreached,
  titleAs: Title = "h2",
  children,
}: {
  service: string;
  when: string;
  where: string;
  email: string;
  cost: Cost;
  byPhone: boolean;
  /** Their confirmation couldn't be emailed. */
  unreached?: boolean;
  titleAs?: "h1" | "h2";
  children: React.ReactNode;
}) {
  const settled = cost.gift
    ? "Your gift certificate covers it, so there’s nothing to pay."
    : !cost.price
      ? "Your coupon covers it, so there’s nothing to pay."
      : cost.prepaid
        ? `You’ve paid ${costLabel(cost)}.`
        : cost.coupon && `With your coupon it comes to ${costLabel(cost)}.`;

  return (
    <div className="py-4 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage-bg text-sage">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </div>
      <Title className="mt-5 font-serif text-[32px] text-ink-900">You’re booked</Title>
      <p className="mt-3 text-balance font-sans text-[19px] leading-[1.65] text-ink-500">
        Your <strong>{service}</strong> is confirmed for <strong>{when}</strong>.{" "}
        {settled}
      </p>
      <p className="mt-2 text-balance break-words font-sans text-[18px] leading-[1.65] text-ink-500">
        {unreached ? (
          <>
            We couldn’t email your confirmation to <strong>{email}</strong> just now. We’ll keep
            trying, so please make a note of the day and time.
          </>
        ) : (
          <>
            A confirmation email with a calendar invite is on its way to <strong>{email}</strong>.
          </>
        )}{" "}
        {byPhone ? "This consult is by phone." : `See you at ${where}.`}
      </p>
      {children}
    </div>
  );
}
