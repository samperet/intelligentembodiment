"use client";

import { GiftNotice } from "@/components/GiftNotice";
import { site } from "@/lib/site";

export default function GiftError() {
  return (
    <GiftNotice title="We couldn’t open your certificate just now">
      <p>
        It’s safe; this is only a hiccup on our side. Please try again in a
        moment, or call or text{" "}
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
