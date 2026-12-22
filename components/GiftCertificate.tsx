import { site, type Service } from "@/lib/site";
import { script } from "./scriptFont";

/** The certificate itself: on the recipient's page, in print, and as the admin preview. */
export function GiftCertificate({
  service,
  toName,
  fromName,
  message,
  code,
  stamp,
}: {
  service: Pick<Service, "name" | "durationMinutes" | "category">;
  toName: string;
  fromName?: string;
  message?: string;
  code: string;
  /** Stamped on it once it's spoken for, e.g. "Booked". */
  stamp?: string;
}) {
  return (
    <article
      data-gift-certificate
      aria-label={`Gift certificate for ${toName}`}
      className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-800 via-indigo-700 to-indigo-900 px-6 pb-10 pt-12 text-center shadow-lg sm:px-16 sm:pb-12 sm:pt-14"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/mandala.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 w-[620px] max-w-none -translate-x-1/2 -translate-y-1/2 select-none opacity-[0.075]"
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
          className="mx-auto h-[44px] w-auto sm:h-[50px]"
        />

        <p className="mt-9 font-sans text-[15px] font-medium uppercase tracking-[0.2em] text-copper-300 sm:text-[16px] sm:tracking-[0.3em]">
          Gift Certificate
        </p>
        <p
          className={`${script.className} mx-auto mt-3 text-balance break-words px-2 leading-[1.1] text-white ${
            toName.length > 20 ? "text-[42px] sm:text-[56px]" : "text-[56px] sm:text-[76px]"
          }`}
        >
          {toName}
        </p>

        <div className="mx-auto mt-4 flex w-[150px] items-center gap-2.5" aria-hidden="true">
          <span className="h-px flex-1 bg-copper-300/60" />
          <span className="h-[5px] w-[5px] rotate-45 bg-copper-300" />
          <span className="h-px flex-1 bg-copper-300/60" />
        </div>

        <h2 className="mt-6 text-balance font-serif text-[32px] leading-[1.12] text-white sm:text-[40px]">
          One {service.name}
        </h2>
        <p className="mt-2.5 font-sans text-[17px] leading-[1.5] text-indigo-100 sm:text-[18px]">
          {service.durationMinutes} minutes{service.category === "phone" ? " by phone" : ""} with
          Mackensie Satya Priya
        </p>

        {(message || fromName) && (
          <div className="mx-auto mt-7 max-w-[34rem]">
            {message && (
              <p className="whitespace-pre-line text-balance break-words font-serif text-[23px] italic leading-[1.45] text-copper-100 sm:text-[26px]">
                “{message}”
              </p>
            )}
            {fromName && (
              <p className="mt-3 flex flex-wrap items-baseline justify-center gap-x-3 text-white">
                <span className="font-sans text-[15px] uppercase tracking-[0.2em] text-copper-300">
                  From
                </span>
                <span className={`${script.className} break-words text-[38px] leading-[1.15] sm:text-[44px]`}>
                  {fromName}
                </span>
              </p>
            )}
          </div>
        )}

        {stamp ? (
          <p className="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 font-sans font-medium">
            <span className="-rotate-6 rounded-md border-2 border-copper-300 px-4 py-1.5 text-[18px] uppercase tracking-[0.2em] text-copper-300 sm:text-[20px]">
              {stamp}
            </span>
            <span className="text-[17px] tracking-[0.2em] text-indigo-100">{code}</span>
          </p>
        ) : (
          <div className="mt-9">
            <span className="inline-block rounded-full border border-copper-300/60 px-6 py-2.5 font-sans text-[19px] font-medium tracking-[0.2em] text-white">
              {code}
            </span>
            {/* For paper and screenshots; on a phone the page itself is the way to book. */}
            <p className="mt-3 hidden font-sans text-[15px] leading-[1.6] text-indigo-100/90 sm:block">
              Book at {new URL(site.url).host}/gift/{code} &nbsp;·&nbsp; {site.phone}
            </p>
          </div>
        )}
      </div>
    </article>
  );
}
