"use client";

import { Notice, PhoneLink } from "@/components/Notice";

export default function GiftError() {
  return (
    <Notice title="We couldn’t open your certificate just now">
      <p>
        It’s safe; this is only a hiccup on our side. Please try again in a
        moment, or call or text{" "}
        <PhoneLink />
        .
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
