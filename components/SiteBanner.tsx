"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { LiveBanner } from "@/lib/banners";

/** Pages with a job of their own: the admin, the listening room, and the consult landing page. */
const WITHOUT = ["/admin", "/media", "/share", "/consult"];

const CLOSED = "ie_banner";

/** The banner managed from Admin → Website Banner. It slides in above the menu. */
export function SiteBanner() {
  const pathname = usePathname() ?? "";
  const hidden = WITHOUT.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const [banner, setBanner] = useState<LiveBanner | null>(null);

  useEffect(() => {
    if (hidden) return;
    let left = false;
    fetch("/api/banner")
      .then((res) => res.json())
      .then(({ banner }: { banner: LiveBanner | null }) => {
        if (!left && banner && wasClosed() !== nameOf(banner)) setBanner(banner);
      })
      .catch(() => {}); // the page does fine without it
    return () => {
      left = true;
    };
  }, [hidden]);

  if (!banner || hidden) return null;
  return (
    <div className="ie-slide-open print:hidden">
      <div>
        <BannerBar
          {...banner}
          onClose={() => {
            setBanner(null);
            try {
              localStorage.setItem(CLOSED, nameOf(banner));
            } catch {
              /* storage unavailable: it'll be back on the next page */
            }
          }}
        />
      </div>
    </div>
  );
}

// Once closed it stays closed, until it says something new or goes up again.
const nameOf = (b: LiveBanner) => `${b.since} ${b.message}`;

function wasClosed(): string | null {
  try {
    return localStorage.getItem(CLOSED);
  } catch {
    return null;
  }
}

export function BannerBar({
  message,
  button,
  onClose,
}: Pick<LiveBanner, "message" | "button"> & { onClose?: () => void }) {
  return (
    <aside
      aria-label="Announcement"
      className="relative overflow-hidden bg-indigo-700 px-14 py-4 text-center text-paper-2 sm:py-3.5"
    >
      <div className="mx-auto flex max-w-[1050px] flex-wrap items-center justify-center gap-x-7 gap-y-3">
        <p className="min-w-0 max-w-full text-balance break-words font-serif text-[22px] font-medium lining-nums leading-[1.3] sm:text-[24px]">
          {message}
        </p>
        {button && (
          // A full page load, so a coupon in the address is picked up even on the page it leads to.
          <a
            href={button.href}
            className="btn btn-sm flex-none border border-paper-2 bg-paper-2 text-indigo-800 hover:bg-white hover:text-indigo-900"
          >
            {button.label}
          </a>
        )}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full text-[28px] leading-none text-paper-2/80 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper-300 sm:right-3 sm:top-1/2 sm:-translate-y-1/2"
        >
          ×
        </button>
      )}
    </aside>
  );
}
