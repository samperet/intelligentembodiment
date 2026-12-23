import { site, type Service } from "@/lib/site";
import { script } from "./scriptFont";

/**
 * The certificate on the recipient's page and in print. The email has its own
 * (lib/emails.ts), which also carries the giver's note.
 */
export function GiftCertificate({
  service,
  toName,
  fromName,
  code,
  stamp,
  issued,
  titleAs: Title = "h2",
}: {
  service: Pick<Service, "name" | "category">;
  toName: string;
  fromName?: string;
  code: string;
  /** Stamped on it once it's spoken for, e.g. "Booked". */
  stamp?: string;
  /** The date, on one that was bought: Vermont asks for it (8 V.S.A. § 2702). */
  issued?: string;
  /** "h1" where the certificate is what the page is about. */
  titleAs?: "h1" | "h2";
}) {
  return (
    <article
      data-gift-certificate
      aria-label={`Gift certificate for ${toName}`}
      className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-800 via-indigo-700 to-indigo-900 px-6 pb-10 pt-11 text-center shadow-lg sm:px-12 sm:pb-9 sm:pt-10 lg:pb-10 lg:pt-11"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/mandala.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 w-[620px] max-w-none -translate-x-1/2 -translate-y-1/2 select-none opacity-[0.075] lg:w-[720px]"
        style={{ filter: "brightness(0) invert(1)" }}
      />
      {/* Copper double frame */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-[20px] border border-copper-300/60"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[17px] rounded-[15px] border border-copper-300/25"
      />

      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/wordmark-copper.png"
          alt={site.name}
          width={1080}
          height={300}
          className="mx-auto h-[44px] w-auto lg:h-[50px]"
        />

        <Title className="mt-6 font-serif text-[30px] leading-[1.15] text-copper-300 lg:text-[36px]">
          Gift Certificate
        </Title>
        <p
          className={`${script.className} mx-auto mt-2 text-balance break-words px-2 leading-[1.1] text-white ${
            toName.length > 20 ? "text-[42px] sm:text-[48px] lg:text-[60px]" : "text-[56px] sm:text-[62px] lg:text-[76px]"
          }`}
        >
          {toName}
        </p>

        <div className="mx-auto mt-4 flex w-[150px] items-center gap-2.5 sm:mt-3 lg:mt-4" aria-hidden="true">
          <span className="h-px flex-1 bg-copper-300/60" />
          <span className="h-[5px] w-[5px] rotate-45 bg-copper-300" />
          <span className="h-px flex-1 bg-copper-300/60" />
        </div>

        <p className="mt-5 text-balance font-serif text-[32px] leading-[1.12] text-white sm:text-[34px] lg:text-[40px]">
          One {service.name}
        </p>
        <p className="mt-2 font-sans text-[17px] leading-[1.5] text-indigo-100 lg:text-[18px]">
          {service.category === "phone" ? "by phone with" : "with"} Mackensie Satya Priya
        </p>

        {fromName && (
          <p className="mx-auto mt-6 flex max-w-[42rem] flex-wrap items-baseline justify-center gap-x-3 text-white sm:mt-3 lg:mt-4">
            <span className="font-sans text-[16px] text-copper-300 sm:text-[17px]">From</span>
            <span className={`${script.className} text-balance break-words text-[38px] leading-[1.15] lg:text-[44px]`}>
              {fromName}
            </span>
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-6 sm:mt-5 lg:mt-6">
          {stamp && (
            <span className="-rotate-6 rounded-md border-2 border-copper-300 px-4 py-1.5 font-sans text-[18px] font-medium uppercase tracking-[0.2em] text-copper-300 sm:text-[20px]">
              {stamp}
            </span>
          )}
          <CouponCode code={code} spent={!!stamp} />
        </div>

        {/* For paper and screenshots; on a phone the page itself is the way to book. */}
        {!stamp && (
          <p className="mt-3 hidden font-sans text-[15px] leading-[1.6] text-indigo-100/90 sm:block">
            Book at {new URL(site.url).host}/gift/{code} &nbsp;·&nbsp; {site.phone}
          </p>
        )}
        {issued && (
          <p className="mt-5 font-sans text-[15px] leading-[1.6] text-indigo-100/90 sm:mt-0">
            Issued {issued}
            <span className="hidden sm:inline"> &nbsp;·&nbsp; </span>
            <br className="sm:hidden" />
            No expiration date
          </p>
        )}
      </div>
    </article>
  );
}

/**
 * A copper foil plate, framed like the certificate itself. The indents balance
 * the space that letter-spacing leaves after the last letter, and the uneven
 * padding the room that capitals leave below them, so the lettering is centred.
 */
function CouponCode({ code, spent }: { code: string; spent: boolean }) {
  return (
    <div
      className={`rounded-[13px] bg-gradient-to-br from-copper-100 via-copper-300 to-copper-500 p-[3px] font-sans leading-none ${
        spent ? "opacity-75" : "shadow-[0_8px_20px_rgba(20,18,40,0.35)]"
      }`}
    >
      <div className="rounded-[10px] border border-indigo-700/35 px-[18px] pb-[6.5px] pt-[9.5px]">
        <p className="indent-[0.12em] text-[16px] tracking-[0.12em] text-indigo-700">Coupon Code</p>
        <p className="mt-1.5 indent-[0.14em] text-[24px] font-medium tracking-[0.14em] text-indigo-900">{code}</p>
      </div>
    </div>
  );
}
