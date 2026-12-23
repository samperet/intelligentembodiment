import { site } from "@/lib/site";

/** A page with nothing to show: a kind word and what to do next. */
export function Notice({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="px-6 pb-[clamp(72px,12vw,140px)] pt-[clamp(48px,8vw,96px)] text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/mandala.png" alt="" width={72} height={72} className="mx-auto mb-7" />
      <h1
        className="mx-auto max-w-[18ch] text-balance font-serif text-ink-900"
        style={{ fontSize: "clamp(32px,4.6vw,48px)", lineHeight: 1.1 }}
      >
        {title}
      </h1>
      <div className="mx-auto mt-5 max-w-[46ch] text-balance font-sans text-[19px] leading-[1.7] text-ink-500">
        {children}
      </div>
    </div>
  );
}

export function PhoneLink() {
  return (
    <a href={site.phoneHref} className="whitespace-nowrap underline underline-offset-4">
      {site.phone}
    </a>
  );
}
