"use client";

import { useEffect, useState } from "react";
import type { Payments } from "@/lib/payments";
import { services } from "@/lib/site";
import { adminApi } from "./AdminKit";

type Status = { payments: Payments; problem?: string };

/** The page of a payment in Stripe, to see or refund it there. */
export function SeePayment({ payment, test }: { payment: string; test?: boolean }) {
  return (
    <a
      href={`https://dashboard.stripe.com/${test ? "test/" : ""}payments/${payment}`}
      target="_blank"
      rel="noreferrer"
      className="whitespace-nowrap underline"
    >
      See payment
    </a>
  );
}

/** Whether people can pay on the website, and what to do about it if not. */
export function PaymentsNote({
  closed,
  testing,
  children,
}: {
  /** What people can't do while it's off. */
  closed: string;
  /** What only an admin can do in test mode. */
  testing: React.ReactNode;
  /** Shown while everything works. */
  children?: React.ReactNode;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    adminApi("payments", {})
      .then(setStatus)
      .catch(() => {}); // the rest of the section says what's wrong
  }, []);

  if (!status) return null;
  const { payments, problem } = status;
  const works = payments === "on" && !problem;
  if (works && !children) return null;
  const key = <code className="whitespace-nowrap text-[15px]">STRIPE_API</code>;

  return (
    <div
      className={`rounded-lg px-4 py-3 font-sans text-[16px] leading-[1.6] ${
        works ? "bg-sage-bg text-ink-700" : problem ? "bg-copper-50 text-copper-900" : "bg-sand text-ink-700"
      }`}
    >
      {works ? (
        children
      ) : problem ? (
        <p>
          <strong>{closed}</strong> {problem}
        </p>
      ) : payments === "test" ? (
        <p>
          <strong>Stripe is in test mode.</strong> {testing} To take real
          payments, change {key} in Vercel to the key that starts with sk_live_,
          then redeploy.
        </p>
      ) : (
        <p>
          <strong>{closed}</strong> To take payments, copy your secret key from{" "}
          <a
            href="https://dashboard.stripe.com/apikeys"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Stripe
          </a>
          , add it in Vercel as {key}, then redeploy.
        </p>
      )}
    </div>
  );
}

/** When massages are paid for as they're booked, they need payments to work. */
export function MassagePaymentsNote() {
  if (!services.some((s) => s.category === "massage" && s.prepaid)) return null;
  return (
    <PaymentsNote
      closed="Massages can’t be booked online right now, because they’re paid for when they’re booked."
      testing="Until it’s live, only you can book a massage online, while you’re signed in here."
    />
  );
}
