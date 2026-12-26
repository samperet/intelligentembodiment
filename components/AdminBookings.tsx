"use client";

import { costLabel, costOf, type Booking } from "@/lib/bookingShared";
import { getService } from "@/lib/site";
import { ACTION, Action, Actions, Item, Loading, OutcomeNote, appointment, useAdmin } from "./AdminKit";
import { MassagePaymentsNote, SeePayment } from "./AdminPayments";

/** `addLink` is for adding one to Google's calendar by hand, if it isn't on it. */
type Listed = Booking & { addLink?: string };

/** The sessions ahead that were booked on the website. */
export function AdminBookings() {
  const { data, busy, run, outcome } = useAdmin<{ bookings: Listed[] }>("bookings");
  if (!data) return <Loading outcome={outcome} />;

  function cancel(b: Booking) {
    const money = b.payment
      ? " This doesn’t give the money back. To do both, refund the payment in Stripe instead, and the session is cancelled for you."
      : b.gift
        ? " To give the certificate back too, choose “Make usable again” under Gift Certificates instead."
        : "";
    const sure = `Cancel ${b.name}’s session, so its time can be booked again? ${b.name} isn’t told, so please let them know.${money}`;
    if (window.confirm(sure)) void run({ action: "cancel", id: b.id });
  }

  return (
    <div className="space-y-6">
      <MassagePaymentsNote />
      <OutcomeNote outcome={outcome} />
      {data.bookings.length === 0 && (
        <p className="font-sans text-[16px] text-ink-500">
          No sessions ahead that were booked on the website.
        </p>
      )}
      <ul className="space-y-3">
        {data.bookings.map((b) => (
          <Item
            key={b.id}
            title={appointment(b.start)}
            status={b.test ? "Test" : b.payment ? "Paid" : b.gift || !b.price ? "Covered" : "Pays later"}
            tone={b.payment && !b.test ? "sage" : b.gift || !b.price ? "indigo" : "copper"}
          >
            <p className="mt-1 break-words font-sans text-[16px] leading-[1.55] text-ink-700">
              <strong>{b.name}</strong> · {getService(b.serviceId)?.name ?? b.serviceId} ·{" "}
              {b.gift ? (
                <>
                  gift certificate <span className="whitespace-nowrap">{b.gift}</span>
                </>
              ) : (
                costLabel(costOf(b))
              )}
              {b.payment && (
                <>
                  {" "}
                  · <SeePayment payment={b.payment} test={b.test} />
                </>
              )}
            </p>
            <p className="mt-1 break-words font-sans text-[16px] leading-[1.55] text-ink-700">
              <a href={`tel:${b.phone.replace(/[^\d+]/g, "")}`} className="whitespace-nowrap underline">
                {b.phone}
              </a>{" "}
              ·{" "}
              <a href={`mailto:${b.email}`} className="underline">
                {b.email}
              </a>
            </p>
            {b.notes && (
              <p className="mt-1 whitespace-pre-line break-words font-sans text-[16px] leading-[1.55] text-ink-700">
                Notes: {b.notes}
              </p>
            )}
            {b.onCalendar ? (
              <p className="mt-2 font-sans text-[15px] leading-[1.55] text-ink-500">
                On your Google calendar. To move or cancel it, change it there.
              </p>
            ) : (
              <>
                <p className="mt-2 font-sans text-[15px] leading-[1.55] text-copper-900">
                  The website couldn’t add this to your Google calendar, so please check that it’s
                  there.
                </p>
                <Actions>
                  {b.addLink && (
                    <a href={b.addLink} target="_blank" rel="noopener" className={ACTION}>
                      Add it yourself
                    </a>
                  )}
                  <Action disabled={busy} onClick={() => cancel(b)}>
                    Cancel session
                  </Action>
                </Actions>
              </>
            )}
          </Item>
        ))}
      </ul>
    </div>
  );
}
