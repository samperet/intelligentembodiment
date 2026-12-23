import { Notice, PhoneLink } from "@/components/Notice";

export default function GiftNotFound() {
  return (
    <Notice title="We couldn’t find that gift certificate">
      <p>
        Please check the code; it’s eight letters and numbers, like 7K4M-Q2XH.
        If it still doesn’t open, call or text{" "}
        <PhoneLink />
        .
      </p>
    </Notice>
  );
}
