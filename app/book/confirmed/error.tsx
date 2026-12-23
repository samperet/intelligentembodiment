"use client";

import { Notice, PhoneLink } from "@/components/Notice";

export default function BookingConfirmedError() {
  return (
    <Notice title="One moment more">
      <p>
        We couldn’t show your booking just now. If your payment went through,
        your time is safe, and the confirmation will arrive by email. Please try
        again in a moment, or call or text <PhoneLink />.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="btn btn-primary btn-md mt-8"
      >
        Try again
      </button>
    </Notice>
  );
}
