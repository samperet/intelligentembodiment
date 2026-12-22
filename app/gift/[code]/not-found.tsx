import { GiftNotice } from "@/components/GiftNotice";
import { site } from "@/lib/site";

export default function GiftNotFound() {
  return (
    <GiftNotice title="We couldn’t find that gift certificate">
      <p>
        Please check the code; it’s eight letters and numbers, like 7K4M-Q2XH.
        If it still doesn’t open, call or text{" "}
        <a href={site.phoneHref} className="whitespace-nowrap underline underline-offset-4">
          {site.phone}
        </a>
        .
      </p>
    </GiftNotice>
  );
}
