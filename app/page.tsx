import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { Rule, Stat } from "@/components/brand";
import { TestimonialCarousel } from "@/components/TestimonialCarousel";
import { Suspense } from "react";
import { BookingWidget } from "@/components/BookingWidget";
import { OfficeLocation } from "@/components/OfficeLocation";
import { giftSales } from "@/lib/giftSales";
import { site } from "@/lib/site";
import { getStats } from "@/lib/content";

// Regenerate at most daily so the auto-calculated year figures stay current.
export const revalidate = 86400;

// Resolve Mackensie's portrait at build time so we never render a broken
// image. Drop a file at one of these paths in public/imagery to have it
// appear automatically beside the "Meet Mackensie" button.
const portrait =
  [
    "mackensie-portrait.jpg",
    "mackensie.jpg",
    "mackensie.jpeg",
    "mackensie.png",
    "mackensie.webp",
  ]
    .map((f) => `/imagery/${f}`)
    .find((p) => fs.existsSync(path.join(process.cwd(), "public", p))) ?? null;

export default function HomePage() {
  const stats = getStats();
  return (
    <>
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section
        id="top"
        className="relative flex min-h-[calc(100vh-75px)] items-center justify-center overflow-hidden px-6 py-12 text-center"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mandala.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[-10%] w-[min(820px,130%)] -translate-x-1/2 select-none opacity-[0.05]"
        />
        <div className="relative mx-auto flex max-w-[880px] animate-fade-up flex-col items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mandala.png" alt="" width={104} height={104} className="mb-7" />
          <h1
            className="font-serif text-ink-900"
            style={{ fontSize: "clamp(40px,6.6vw,78px)", lineHeight: 1.02 }}
          >
            Intelligent Embodiment
          </h1>
          <p
            className="mt-4 font-serif italic text-copper-800"
            style={{ fontSize: "clamp(20px,2.8vw,30px)", lineHeight: 1.3 }}
          >
            Awake in the Body
          </p>
          <p className="mt-4 font-sans text-[19px] leading-[1.6] text-ink-500">
            Massage · Yoga · Qigong · Guide
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3.5">
            <Link href="/#book" className="btn btn-primary btn-lg">
              Book a Session
            </Link>
          </div>
        </div>
      </section>

      {/* ── Book a Session (inline booking) ──────────────────────────────── */}
      <section id="book" className="ie-section relative overflow-hidden bg-sand px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mandala.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute left-[-120px] top-[-80px] w-[380px] select-none opacity-[0.05]"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mandala.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[-100px] right-[-110px] w-[380px] select-none opacity-[0.05]"
        />
        <div className="relative mx-auto max-w-container">
          <div className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/mandala.png"
              alt=""
              width={56}
              height={56}
              className="mx-auto mb-5"
            />
            <h2
              className="font-serif text-ink-900"
              style={{ fontSize: "clamp(30px,4vw,48px)", lineHeight: 1.08 }}
            >
              Book a Session
            </h2>
            <div className="mx-auto mt-5 flex w-[min(360px,70%)] items-center gap-3">
              <span className="h-px flex-1 bg-copper-300" />
              <span className="h-[6px] w-[6px] rotate-45 bg-copper-700" />
              <span className="h-px flex-1 bg-copper-300" />
            </div>
          </div>
          <div className="mt-[clamp(32px,4vw,48px)]">
            <Suspense>
              <BookingWidget />
            </Suspense>
          </div>
          <p className="mt-8 text-center font-sans text-[18px] text-ink-500">
            Call or text for additional availability{" "}
            <a href={site.phoneHref} className="underline">
              {site.phone}
            </a>
            .
          </p>

          <div className="mx-auto mt-[clamp(52px,8vw,96px)] max-w-[720px] text-center">
            <h3
              className="font-serif text-ink-900"
              style={{ fontSize: "clamp(26px,3.4vw,40px)", lineHeight: 1.12 }}
            >
              Experienced bodywork, intuitive insight
            </h3>
            <div className="mt-5 space-y-4 font-sans text-[20px] leading-[1.75] text-ink-500">
              <p>
                Specializing with women, Mackensie brings a skilled
                understanding of physical and energetic anatomy to every
                session, drawing on craniosacral therapy, polarity therapy,
                Temple Lomi and her deep intuition. Sessions address physical
                tension and pain, yet often lead to insight around emotional
                root causes.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Gift certificates, while they're on sale ─────────────────────── */}
      {giftSales() === "on" && (
        <section id="gift" className="ie-section px-6">
          <div className="mx-auto grid max-w-[1040px] items-center gap-[clamp(28px,5vw,64px)] text-center md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:text-left">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/imagery/gift-certificate.jpg"
              alt="A gift certificate for one massage session, made out to someone you love."
              width={1600}
              height={887}
              loading="lazy"
              className="h-auto w-full rounded-[18px] shadow-md"
            />
            <div>
              <h2
                className="text-balance font-serif text-ink-900"
                style={{ fontSize: "clamp(30px,4vw,46px)", lineHeight: 1.1 }}
              >
                Give someone a session
              </h2>
              <p className="mt-5 font-sans text-[20px] leading-[1.75] text-ink-500">
                A gift certificate for a massage or a medical intuition consult,
                emailed right away with a note from you. They choose the day and
                time.
              </p>
              <Link href="/gift" className="btn btn-secondary btn-md mt-8">
                Give a gift certificate
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ── About teaser + stats ─────────────────────────────────────────── */}
      <section className="ie-section bg-paper-2 px-6">
        <div className="mx-auto max-w-container">
          {portrait ? (
            <div className="mx-auto grid max-w-[880px] items-center gap-[clamp(28px,5vw,64px)] text-center md:grid-cols-[minmax(0,300px)_1fr] md:text-left">
              <div className="relative mx-auto w-[220px] md:w-full">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-3 -right-3 h-full w-full rounded-[16px] border border-copper-300"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={portrait}
                  alt="Mackensie Satya Priya Grant"
                  width={300}
                  height={375}
                  className="relative aspect-[4/5] w-full rounded-[16px] object-cover shadow-md"
                />
              </div>
              <div>
                <h2
                  className="text-balance font-serif text-ink-900"
                  style={{ fontSize: "clamp(30px,4vw,46px)", lineHeight: 1.1 }}
                >
                  Three decades of devoted practice
                </h2>
                <p className="mt-5 font-sans text-[20px] leading-[1.75] text-ink-500">
                  Some practitioners accumulate credentials. Others accumulate
                  wisdom. A rare few are devoted enough to gather both, and to
                  live what they teach.
                </p>
                <Link href="/about" className="btn btn-secondary btn-md mt-8">
                  Meet Mackensie
                </Link>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-[720px] text-center">
              <h2
                className="font-serif text-ink-900"
                style={{ fontSize: "clamp(30px,4vw,46px)", lineHeight: 1.1 }}
              >
                Three decades of devoted practice
              </h2>
              <p className="mt-5 font-sans text-[20px] leading-[1.75] text-ink-500">
                Some practitioners accumulate credentials. Others accumulate
                wisdom. A rare few are devoted enough to gather both, and to live
                what they teach.
              </p>
              <Link href="/about" className="btn btn-secondary btn-md mt-8">
                Meet Mackensie
              </Link>
            </div>
          )}
          <div className="mt-[clamp(44px,6vw,72px)]">
            <Rule ornament="mandala" />
            <div className="mt-[clamp(36px,5vw,56px)] grid grid-cols-2 gap-6 md:grid-cols-4">
              {stats.map((s) => (
                <Stat key={s.label} value={s.value} label={s.label} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── The office ───────────────────────────────────────────────────── */}
      <OfficeLocation />

      {/* ── Testimonials ─────────────────────────────────────────────────── */}
      <section className="ie-section relative overflow-hidden bg-paper-2 px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mandala.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[-24%] right-[-8%] w-[440px] opacity-[0.05]"
        />
        <div className="relative mx-auto max-w-container">
          <h2
            className="text-center font-serif text-ink-900"
            style={{ fontSize: "clamp(28px,3.8vw,44px)", lineHeight: 1.1 }}
          >
            Testimonials from previous work
          </h2>
          <div className="mt-[clamp(32px,5vw,56px)]">
            <TestimonialCarousel />
          </div>
        </div>
      </section>
    </>
  );
}
