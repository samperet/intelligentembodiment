import type { ReactNode } from "react";
import { site, type Service, type ServiceCategory } from "@/lib/site";
import { WhatToExpect } from "./WhatToExpect";

// Massage in the site's brown, medical intuition in its indigo. `accent` is the
// end of the name, which goes on a line of its own in italics.
const LOOKS: Record<
  ServiceCategory,
  {
    accent: string;
    points: string[];
    action: string;
    card: string;
    frame: string;
    foil: string; // the italics, the price and the ornament
    text: string;
    button: string;
  }
> = {
  massage: {
    accent: "Session",
    points: ["In person", site.town],
    action: "Book a massage",
    card: "from-copper-900 via-[#925C42] to-[#66402C]",
    frame: "border-copper-100/40",
    foil: "text-copper-100",
    text: "text-copper-50",
    button: "text-copper-900",
  },
  phone: {
    accent: "Initial Consult",
    points: ["By phone", "Money-back guarantee"],
    action: "Book a consult",
    card: "from-indigo-800 via-indigo-700 to-indigo-900",
    frame: "border-copper-300/40",
    foil: "text-copper-300",
    text: "text-indigo-100",
    button: "text-indigo-800",
  },
};

/** One of the sessions to choose from. */
export function SessionCard({
  service,
  active,
  onBook,
  paused,
}: {
  service: Service;
  active: boolean;
  onBook: () => void;
  /** Said instead of the price and the button when it can't be booked for now. */
  paused?: ReactNode;
}) {
  const look = LOOKS[service.category];
  const accent = service.name.endsWith(look.accent) ? look.accent : "";
  const title = service.name.slice(0, service.name.length - accent.length).trim();

  return (
    <article
      className={`relative overflow-hidden rounded-[28px] bg-gradient-to-br px-7 py-9 text-center shadow-lg transition sm:px-10 sm:py-11 ${look.card} ${
        active ? "ring-2 ring-copper-300 ring-offset-2 ring-offset-sand" : ""
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/mandala.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 w-[260px] select-none opacity-[0.08]"
        style={{ filter: "brightness(0) invert(1)" }}
      />
      {/* Fine inner frame */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-2.5 rounded-[22px] border ${look.frame}`}
      />
      <div className="relative">
        <h3 className="font-serif text-[clamp(27px,8.6vw,34px)] leading-[1.12] text-white sm:text-[42px]">
          {title} {accent && <em className={`block ${look.foil}`}>{accent}</em>}
        </h3>
        <div
          className={`mx-auto mt-4 flex w-[120px] items-center gap-2.5 ${look.foil}`}
          aria-hidden="true"
        >
          <span className="h-px flex-1 bg-current opacity-60" />
          <span className="h-[5px] w-[5px] rotate-45 bg-current" />
          <span className="h-px flex-1 bg-current opacity-60" />
        </div>
        <p className={`mx-auto mt-5 max-w-[42ch] font-sans text-[18px] leading-[1.65] ${look.text}`}>
          {service.blurb}
        </p>
        <ul className={`mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 font-sans text-[16px] ${look.text}`}>
          <li>{look.points[0]}</li>
          <li aria-hidden="true" className={`hidden min-[380px]:list-item ${look.foil}`}>
            ·
          </li>
          <li>{look.points[1]}</li>
        </ul>
        {paused ? (
          <p className="mx-auto mt-7 max-w-[42ch] rounded-2xl bg-black/20 px-5 py-4 font-sans text-[17px] leading-[1.6] text-white">
            {paused}
          </p>
        ) : (
          <>
            <p className={`mt-6 font-serif text-[44px] italic leading-none ${look.foil}`}>
              ${service.price}
            </p>
            <div className="mt-7 flex flex-col items-center gap-4">
              <button
                type="button"
                onClick={onBook}
                className={`btn btn-lg whitespace-nowrap bg-paper-2 shadow-md transition hover:bg-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-copper-100 max-[359px]:px-4 ${look.button}`}
              >
                {look.action}
              </button>
              {service.category === "phone" && (
                <WhatToExpect className="font-sans text-[16px] text-indigo-100 underline underline-offset-4 transition hover:text-white" />
              )}
            </div>
          </>
        )}
      </div>
    </article>
  );
}
