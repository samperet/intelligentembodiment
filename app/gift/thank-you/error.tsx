"use client";

import { GiftNotice } from "@/components/GiftNotice";
import { site } from "@/lib/site";

export default function GiftThankYouError() {
  return (
    <GiftNotice title="One moment more">
      <p>
        We couldn’t show your certificate just now. If your payment went
        through, it’s safe, and the certificate will arrive by email. Please try
        again in a moment, or call or text{" "}
        <a href={site.phoneHref} className="whitespace-nowrap underline underline-offset-4">
          {site.phone}
        </a>
        .
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="btn btn-primary btn-md mt-8"
      >
        Try again
      </button>
    </GiftNotice>
  );
}
