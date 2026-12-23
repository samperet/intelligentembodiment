"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  services,
  isServiceBookable,
  AVAILABLE_WEEKDAYS,
  BOOKING_WINDOW_DAYS,
  TIMEZONE,
  TIMEZONE_NAME,
  site,
  type Service,
} from "@/lib/site";
import { cancellationPolicy, costLabel, whenLabel, yourTime, type Cost } from "@/lib/bookingShared";
import { browserId } from "@/lib/browserId";
import { dollars } from "@/lib/money";
import { normalizeCell } from "@/lib/phone";
import { knownTimeZone, parseISODate, todayInTimeZone } from "@/lib/time";
import { BookingConfirmed } from "./BookingConfirmed";
import { CodeField, useCode } from "./CodeField";
import { forgetDraft, readDraft, saveDraft } from "./Draft";
import { WhatToExpect } from "./WhatToExpect";
import { readUtmSource } from "./UtmCapture";

type Slot = { start: string; end: string; label: string };

/** Kept while they're on the payment page, in case they come back. */
type Draft = {
  serviceId: string;
  date: string;
  start: string;
  form: { name: string; email: string; phone: string; notes: string };
  code: string | null;
};

const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Today in Vermont: the calendar's days are the practice's, wherever the visitor is. */
function startOfToday(): Date {
  const { year, month, day } = parseISODate(todayInTimeZone(TIMEZONE))!;
  return new Date(year, month - 1, day);
}

export function BookingWidget({
  initialService,
  only,
  certificate,
}: {
  initialService?: string;
  /** Show just one kind of session (e.g. "phone" on the consult landing page). */
  only?: Service["category"];
  /** On a gift certificate's own page: a single button books what it covers. */
  certificate?: { code: string; serviceId: string; toName: string };
}) {
  const router = useRouter();
  const blankForm = { name: certificate?.toName ?? "", email: "", phone: "", notes: "" };
  const [service, setService] = useState<Service | null>(
    services.find((s) => s.id === (certificate?.serviceId ?? initialService)) ?? null,
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  // Why the times aren't there, or the one they'd picked isn't any more.
  const [slotsNote, setSlotsNote] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);

  const [form, setForm] = useState(blankForm);
  const code = useCode(service && !certificate ? `service=${service.id}` : null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<null | {
    when: string;
    service: string;
    where: string;
    cost: Cost;
  }>(null);
  // Choosing a session opens the calendar and details in a pop-up.
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const detailsRef = useRef<HTMLDivElement>(null);

  // Which days are selectable / how far ahead — mirrors the server settings
  // (admin-editable). Starts from the code defaults, then refines on load.
  const [weekdays, setWeekdays] = useState<number[]>(AVAILABLE_WEEKDAYS);
  const [windowDays, setWindowDays] = useState<number>(BOOKING_WINDOW_DAYS);
  // Which categories accept new bookings. null = still loading.
  const [accept, setAccept] = useState<{
    massage: boolean;
    phone: boolean;
  } | null>(null);
  // Whether people can pay online, for sessions that are paid for in advance.
  const [canPay, setCanPay] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/booking-settings")
      .then((r) => r.json())
      .then((d) => {
        if (cancelled || !d?.settings) return;
        if (Array.isArray(d.settings.weekdays)) setWeekdays(d.settings.weekdays);
        if (typeof d.settings.bookingWindowDays === "number")
          setWindowDays(d.settings.bookingWindowDays);
        const next = {
          massage: d.settings.acceptingMassage !== false,
          phone: d.settings.acceptingPhone !== false,
        };
        setAccept(next);
        setCanPay(d.canPay !== false);
        // If a preselected service's category is now closed, drop it.
        setService((cur) =>
          cur && !isServiceBookable(cur, {
            acceptingMassage: next.massage,
            acceptingPhone: next.phone,
          })
            ? null
            : cur,
        );
      })
      .catch(() => {
        if (!cancelled) setAccept({ massage: true, phone: true });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const bookableServices = services.filter(
    (s) =>
      (!only || s.category === only) &&
      (!certificate || s.id === certificate.serviceId) &&
      (accept
        ? isServiceBookable(s, {
            acceptingMassage: accept.massage,
            acceptingPhone: accept.phone,
          })
        : true),
  );

  const consult = bookableServices.find((s) => s.category === "phone");
  const massages = bookableServices.filter((s) => s.category === "massage");
  const massagePaused = Boolean(accept && !accept.massage) && only !== "phone";

  // What the session comes to, with whatever covers some or all of it.
  const { applied } = code;
  const cost: Cost = {
    price: applied ? applied.price : (service?.price ?? 0),
    coupon: applied && !applied.gift ? applied.code : undefined,
    off: applied?.off,
    gift: certificate?.code ?? (applied?.gift ? applied.code : undefined),
    prepaid: service?.prepaid,
  };
  const payFirst = Boolean(service?.prepaid && !cost.gift && cost.price);

  // Consults are by phone, so people elsewhere also see each time by their own clock.
  const timeZone =
    service?.category === "phone"
      ? knownTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
      : undefined;
  const theirTimes = useMemo(
    () => slots.map((slot) => yourTime(slot.start, timeZone, { brief: true })),
    [slots, timeZone],
  );
  // On a phone these fit two to a row, unless they name another day ("Fri 4:00 AM your time").
  const widest = Math.max(0, ...theirTimes.map((theirs) => theirs?.length ?? 0));
  const roomy = widest > "10:00 AM your time".length;
  const theirTime = selectedSlot && yourTime(selectedSlot.start, timeZone);

  /** Show a day's times. With `keep`, they'd already picked that one. */
  const loadSlots = useCallback(async (date: string, serviceId: string, keep?: string) => {
    setSlotsLoading(true);
    setSlotsNote(null);
    setError(null);
    if (!keep) setSelectedSlot(null);
    try {
      const query = new URLSearchParams({ date, service: serviceId, by: browserId() });
      const res = await fetch(`/api/availability?${query}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const open: Slot[] = data.slots ?? [];
      const kept = open.find((slot) => slot.start === keep) ?? null;
      setSlots(open);
      setSelectedSlot((now) => (kept && now?.start === kept.start ? now : kept));
      if (keep && !kept) setSlotsNote("Sorry, that time was just taken. Please choose another.");
    } catch (e: any) {
      setSlots([]);
      setSelectedSlot(null);
      setSlotsNote(e.message || "We couldn’t load the times. Please try again.");
    } finally {
      setSlotsLoading(false);
    }
  }, []);

  // Back from the payment page: everything is as they left it.
  const typeCode = code.type;
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || certificate) return;
    restored.current = true;
    const draft = readDraft<Draft>("booking");
    if (!draft) return;
    if (draft.form) setForm(draft.form);
    if (draft.code) typeCode(draft.code);
    const before = services.find(
      (s) =>
        s.id === draft.serviceId &&
        (!only || s.category === only) &&
        (!initialService || s.id === initialService),
    );
    if (!before || !draft.date) return;
    setService(before);
    setSelectedDate(draft.date);
    void loadSlots(draft.date, before.id, draft.start);
    if (new URLSearchParams(window.location.search).has("resume")) setOpen(true);
  }, [certificate, initialService, only, loadSlots, typeCode]);

  // The browser's Back button can bring this page back just as it was left.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setSubmitting(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  function chooseService(s: Service) {
    setOpen(true);
    if (service?.id === s.id && !confirmation) return; // reopen where they left off
    setService(s);
    setConfirmation(null);
    setSelectedSlot(null);
    setSlots([]);
    if (selectedDate) void loadSlots(selectedDate, s.id);
  }

  const clearCode = code.clear;
  const close = useCallback(() => {
    setOpen(false);
    if (!confirmation) return;
    // The certificate's page now shows it as used.
    if (certificate) return router.refresh();
    // After a booking, start fresh next time.
    setConfirmation(null);
    setService(null);
    setSelectedDate(null);
    setSelectedSlot(null);
    setSlots([]);
    setForm({ name: "", email: "", phone: "", notes: "" });
    clearCode();
    forgetDraft("booking");
  }, [confirmation, certificate, router, clearCode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // The "What to expect" dialog handles its own Escape.
      if (e.key === "Escape" && !document.querySelector('[aria-label="What to expect in a session"][role="dialog"]')) close();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // Bring the details form into view once a time is picked.
  useEffect(() => {
    if (selectedSlot) detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectedSlot]);

  function chooseSlot(slot: Slot) {
    setSelectedSlot(slot);
    setSlotsNote(null);
    setError(null);
  }

  function chooseDate(date: string) {
    setSelectedDate(date);
    if (service) void loadSlots(date, service.id);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!service || !selectedSlot) return;
    if (!normalizeCell(form.phone)) {
      setError("Please enter a valid cell phone number, including the area code.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: service.id,
          start: selectedSlot.start,
          timeZone,
          ...form,
          // As typed: one that isn't accepted stops the booking and says why.
          code: certificate?.code ?? (code.typed?.trim() || undefined),
          source: readUtmSource(),
          by: browserId(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.url) {
        const draft: Draft = {
          serviceId: service.id,
          date: selectedDate!,
          start: selectedSlot.start,
          form,
          code: code.typed,
        };
        saveDraft("booking", draft);
        // The browser's Back button leads where Stripe's does: to the open pop-up.
        window.history.replaceState(null, "", "/book?resume=1");
        window.location.assign(data.url);
        return; // still busy, until the payment page is there
      }
      // Someone else may have taken the time, so look at the day again.
      if (res.status === 409) await loadSlots(selectedDate!, service.id, selectedSlot.start);
      if (!res.ok) throw new Error(data.error);
      const { when, service: booked, where, cost } = data;
      setConfirmation({ when, service: booked, where, cost });
    } catch (e: any) {
      setError(
        e?.message ||
          `We couldn’t complete your booking. Please try again, or call or text ${site.phone}.`,
      );
    }
    setSubmitting(false);
  }

  if (accept && bookableServices.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-[color:var(--border)] bg-paper-2 p-10 text-center shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/mandala.png"
          alt=""
          aria-hidden="true"
          width={48}
          height={48}
          className="mx-auto mb-5 opacity-70"
        />
        <h2 className="font-serif text-[28px] text-ink-900">
          Not currently booking
        </h2>
        <p className="mx-auto mt-3 max-w-[40ch] font-sans text-[19px] leading-[1.7] text-ink-500">
          {certificate ? (
            <>
              This session isn&apos;t being booked online right now. Please call
              or text Mackensie to arrange it. Your gift certificate is still
              good.
            </>
          ) : (
            <>
              Mackensie isn&apos;t accepting new appointments online right now.
              Please call or text to be added to the list, and you&apos;ll hear
              as soon as sessions reopen.
            </>
          )}
        </p>
        <a href={site.phoneHref} className="btn btn-secondary btn-md mt-7">
          {site.phone}
        </a>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      {/* Step 1, Session: medical intuition first, then massage. On a gift
          certificate's page the session is already chosen. */}
      {certificate ? (
        <button
          type="button"
          onClick={() => chooseService(bookableServices[0])}
          className="btn btn-primary btn-lg justify-self-center"
        >
          Book your session
        </button>
      ) : (
        <StepCard showHeader={false}>
          <div className="mx-auto grid max-w-[600px] gap-12">
            {consult && (
              <article
                className={`relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-800 via-indigo-700 to-indigo-900 px-7 py-9 text-center shadow-lg transition sm:px-10 sm:py-11 ${
                  service?.id === consult.id ? "ring-2 ring-copper-300 ring-offset-2 ring-offset-sand" : ""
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
                {/* Fine copper inner frame */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2.5 rounded-[22px] border border-copper-300/40"
                />
                <div className="relative">
                  <h3 className="font-serif text-[clamp(27px,8.6vw,34px)] leading-[1.12] text-white sm:text-[42px]">
                    Medical Intuition{" "}
                    <em className="block text-copper-300">Initial Consult</em>
                  </h3>
                  <div className="mx-auto mt-4 flex w-[120px] items-center gap-2.5" aria-hidden="true">
                    <span className="h-px flex-1 bg-copper-300/60" />
                    <span className="h-[5px] w-[5px] rotate-45 bg-copper-300" />
                    <span className="h-px flex-1 bg-copper-300/60" />
                  </div>
                  <p className="mx-auto mt-5 max-w-[42ch] font-sans text-[18px] leading-[1.65] text-indigo-100">
                    {consult.blurb}
                  </p>
                  <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 font-sans text-[16px] text-indigo-100/90">
                    <li>By phone</li>
                    <li aria-hidden="true" className="hidden text-copper-300 min-[380px]:list-item">·</li>
                    <li>Money-back guarantee</li>
                  </ul>
                  <p className="mt-6 font-serif text-[44px] italic leading-none text-copper-300">
                    ${consult.price}
                  </p>
                  <div className="mt-7 flex flex-col items-center gap-4">
                    <button
                      type="button"
                      onClick={() => chooseService(consult)}
                      aria-label={`Book the ${consult.name}`}
                      className="btn btn-lg bg-paper-2 text-indigo-800 shadow-md transition hover:bg-white focus-visible:ring-4 focus-visible:ring-copper-300"
                    >
                      Book a consult
                    </button>
                    <WhatToExpect className="font-sans text-[16px] text-indigo-100 underline underline-offset-4 transition hover:text-white" />
                  </div>
                </div>
              </article>
            )}

            {(massages.length > 0 || massagePaused) && (
              <section>
                <h3 className="mb-4 text-center font-serif text-[26px] text-ink-900">
                  Massage Therapy
                </h3>
                {massages.some((s) => s.prepaid) && !canPay ? (
                  <p className="rounded-lg bg-sand px-5 py-3.5 text-center font-sans text-[17px] leading-[1.6] text-ink-600">
                    To book a massage, please call or text{" "}
                    <a href={site.phoneHref} className="whitespace-nowrap text-copper-800 underline">
                      {site.phone}
                    </a>
                    .
                  </p>
                ) : massagePaused ? (
                  <p className="rounded-lg bg-sand px-5 py-3.5 text-center font-sans text-[17px] leading-[1.6] text-ink-600">
                    Massages are not currently being scheduled. If you&apos;d like
                    to be informed when they return,{" "}
                    <a href="/about#newsletter" className="text-copper-800 underline">
                      sign up for the newsletter
                    </a>
                    .
                  </p>
                ) : (
                  <div className="mx-auto grid max-w-[520px] gap-3.5">
                    {massages.map((s) => {
                      const active = service?.id === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => chooseService(s)}
                          className={`flex items-baseline justify-between gap-4 rounded-full border px-7 py-4 text-left shadow-sm transition ${
                            active
                              ? "border-copper-900 bg-copper-800 shadow-md ring-2 ring-copper-300"
                              : "border-copper-700 bg-copper-700 hover:bg-copper-800"
                          }`}
                        >
                          <span className="font-serif text-[22px] leading-tight text-white">
                            {s.name}
                          </span>
                          <span className="font-serif text-[22px] italic text-copper-100">
                            ${s.price}
                          </span>
                        </button>
                      );
                    })}
                    {massages.some((s) => s.prepaid) && (
                      <p className="text-center font-sans text-[17px] text-ink-500">
                        Paid online when you book.
                      </p>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        </StepCard>
      )}

      {/* Steps 2–3 and the confirmation, in a pop-up */}
      {open && service && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Book: ${service.name}`}
          className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6"
        >
          <div
            className="absolute inset-0 bg-ink-900/55 backdrop-blur-sm"
            onClick={close}
            aria-hidden="true"
          />
          <div className="relative z-10 flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-paper-2 shadow-xl ring-1 ring-[color:var(--border)] sm:max-h-[90vh] sm:rounded-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] px-6 py-4 sm:px-8">
              <div className="min-w-0">
                <p className="font-serif text-[24px] leading-tight text-ink-900">{service.name}</p>
                <p className="mt-1 font-sans text-[16px] text-ink-400">
                  {cost.gift ? "Gift certificate" : costLabel(cost)}
                  {service.category === "phone" ? " · By phone" : payFirst ? " · Paid when you book" : ""}
                </p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                aria-label="Close"
                className="flex h-9 w-9 flex-none items-center justify-center rounded-full text-[24px] leading-none text-ink-400 transition hover:bg-copper-50 hover:text-copper-800"
              >
                ×
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-7 sm:px-8">
              {confirmation ? (
                <BookingConfirmed
                  {...confirmation}
                  email={form.email}
                  byPhone={service.category === "phone"}
                >
                  <button type="button" onClick={close} className="btn btn-secondary btn-md mt-8">
                    Done
                  </button>
                </BookingConfirmed>
              ) : (
                <div className="grid gap-10">
                  <StepCard title="Pick a date & time">
                    <div className="grid gap-8 md:grid-cols-[auto_1fr]">
                      <MonthCalendar
                        selected={selectedDate}
                        onSelect={chooseDate}
                        weekdays={weekdays}
                        windowDays={windowDays}
                      />
                      <div>
                        <p className="mb-3 font-sans text-[17px] font-medium uppercase tracking-[0.16em] text-ink-500">
                          {selectedDate ? `Available times (${TIMEZONE_NAME})` : "Select a date"}
                        </p>
                        {slotsLoading && (
                          <p className="font-sans text-[18px] text-ink-400">Loading times…</p>
                        )}
                        {!slotsLoading && slotsNote && (
                          <p role="alert" className="mb-4 rounded-lg bg-copper-50 px-4 py-3 font-sans text-[17px] leading-[1.6] text-copper-900">
                            {slotsNote}
                          </p>
                        )}
                        {!slotsLoading && !slotsNote && selectedDate && slots.length === 0 && (
                          <p className="font-sans text-[18px] text-ink-400">
                            No openings this day. Try another date, or{" "}
                            <a href={site.phoneHref} className="underline">
                              call to arrange
                            </a>
                            .
                          </p>
                        )}
                        <div
                          className={`grid gap-2 ${
                            !widest
                              ? "grid-cols-3 sm:grid-cols-4"
                              : roomy
                                ? "grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))]"
                                : "grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]"
                          }`}
                        >
                          {slots.map((slot, i) => {
                            const active = selectedSlot?.start === slot.start;
                            const theirs = theirTimes[i];
                            return (
                              <button
                                key={slot.start}
                                type="button"
                                onClick={() => chooseSlot(slot)}
                                className={`rounded-full border px-2 py-2.5 font-sans text-[17px] transition ${
                                  active
                                    ? "border-copper-800 bg-copper-700 text-white shadow-sm"
                                    : "border-copper-300 bg-copper-50 text-ink-700 hover:border-copper-700 hover:bg-copper-100"
                                }`}
                              >
                                {theirs ? (
                                  <span className="flex flex-wrap items-baseline justify-center gap-x-2 leading-[1.3]">
                                    <span>
                                      {slot.label} {TIMEZONE_NAME}
                                    </span>{" "}
                                    <span className="text-[15px]">{theirs}</span>
                                  </span>
                                ) : (
                                  slot.label
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </StepCard>

                  {selectedSlot && (
                    <div ref={detailsRef} className="scroll-mt-4">
                      <StepCard title="Your details">
                        <form onSubmit={submit} className="grid gap-4">
                          <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Name" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
                            <Field label="Email" type="email" required value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
                          </div>
                          <Field
                            label="Cell phone"
                            type="tel"
                            required
                            autoComplete="tel"
                            placeholder="(802) 555-0123"
                            hint="For appointment details and so Mackensie can reach you."
                            value={form.phone}
                            onChange={(v) => setForm({ ...form, phone: v })}
                          />
                          <label className="block">
                            <span className="field-label">What brings you in? (optional)</span>
                            <textarea
                              rows={3}
                              value={form.notes}
                              onChange={(e) => setForm({ ...form, notes: e.target.value })}
                              className="field-input"
                            />
                          </label>

                          {!certificate && (
                            <CodeField code={code} question="Have a coupon or gift certificate?" />
                          )}

                          <div className="mt-2 space-y-1.5 text-balance rounded-lg border border-copper-200 bg-paper-2 p-4 font-sans text-[18px] leading-[1.4] text-ink-700">
                            <p>
                              <strong className="text-ink-900">{service.name}</strong> ·{" "}
                              {cost.gift ? "covered by your gift certificate" : costLabel(cost)}
                            </p>
                            <p>{whenLabel(selectedSlot.start)}</p>
                            {theirTime && <p>{theirTime}</p>}
                          </div>

                          {error && (
                            <p role="alert" className="rounded-lg bg-copper-50 px-4 py-3 font-sans text-[18px] text-copper-900">
                              {error}
                            </p>
                          )}

                          <p className="rounded-lg bg-sand px-4 py-3 font-sans text-[16px] leading-[1.6] text-ink-600">
                            <span className="font-semibold text-ink-700">
                              Cancellation policy:
                            </span>{" "}
                            {cancellationPolicy(cost)}
                          </p>

                          <button type="submit" disabled={submitting} className="btn btn-primary btn-lg mt-1 w-full !px-4 sm:w-auto sm:self-start sm:!px-9">
                            {payFirst
                              ? submitting
                                ? "One moment…"
                                : "Continue to payment"
                              : submitting
                                ? "Confirming…"
                                : "Confirm booking"}
                          </button>
                          {payFirst && (
                            <p className="font-sans text-[16px] leading-[1.6] text-ink-500">
                              You’ll pay {dollars(cost.price)} by card on Stripe’s secure page. We’ll
                              hold this time for you while you do.
                            </p>
                          )}
                        </form>
                      </StepCard>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StepCard({
  title,
  children,
  showHeader = true,
}: {
  title?: string;
  children: React.ReactNode;
  showHeader?: boolean;
}) {
  return (
    <section>
      {showHeader && title && (
        <div className="mb-6 text-center">
          <h2 className="font-serif text-[26px] text-ink-900">{title}</h2>
          <div className="mx-auto mt-3 flex w-[120px] items-center gap-2.5">
            <span className="h-px flex-1 bg-copper-300" />
            <span className="h-[5px] w-[5px] rotate-45 bg-copper-700" />
            <span className="h-px flex-1 bg-copper-300" />
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  autoFocus,
  autoComplete,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  autoFocus?: boolean;
  autoComplete?: string;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <input
        type={type}
        required={required}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="field-input"
      />
      {hint && <span className="mt-1.5 block font-sans text-[15px] text-ink-400">{hint}</span>}
    </label>
  );
}

function MonthCalendar({
  selected,
  onSelect,
  weekdays,
  windowDays,
}: {
  selected: string | null;
  onSelect: (date: string) => void;
  weekdays: number[];
  windowDays: number;
}) {
  const today = startOfToday();
  const [view, setView] = useState({
    year: today.getFullYear(),
    month: today.getMonth(),
  });

  const maxDate = new Date(today);
  maxDate.setDate(maxDate.getDate() + windowDays);

  const firstOfMonth = new Date(view.year, view.month, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();

  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++)
    cells.push(new Date(view.year, view.month, d));

  function isSelectable(d: Date): boolean {
    if (d < today || d > maxDate) return false;
    return weekdays.includes(d.getDay());
  }

  const canPrev =
    new Date(view.year, view.month, 1) >
    new Date(today.getFullYear(), today.getMonth(), 1);
  const canNext = new Date(view.year, view.month, 1) < maxDate;

  function shift(delta: number) {
    const m = view.month + delta;
    setView({
      year: view.year + Math.floor(m / 12),
      month: ((m % 12) + 12) % 12,
    });
  }

  return (
    <div className="w-full min-w-[17rem] max-w-xs">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => shift(-1)}
          disabled={!canPrev}
          className="rounded-md px-2 py-1 text-copper-800 transition hover:bg-copper-50 disabled:opacity-30"
          aria-label="Previous month"
        >
          ‹
        </button>
        <span className="font-serif text-[21px] text-ink-900">
          {MONTHS[view.month]} {view.year}
        </span>
        <button
          type="button"
          onClick={() => shift(1)}
          disabled={!canNext}
          className="rounded-md px-2 py-1 text-copper-800 transition hover:bg-copper-50 disabled:opacity-30"
          aria-label="Next month"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_LABELS.map((w) => (
          <div key={w} className="py-1 font-sans text-[14px] font-medium uppercase tracking-[0.1em] text-ink-400">
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={`empty-${i}`} />;
          const key = ymd(d);
          const selectable = isSelectable(d);
          const isSelected = selected === key;
          return (
            <button
              key={key}
              type="button"
              disabled={!selectable}
              onClick={() => onSelect(key)}
              className={`aspect-square rounded-md font-sans text-[18px] transition ${
                isSelected
                  ? "bg-copper-700 text-white"
                  : selectable
                    ? "text-ink-700 hover:bg-copper-100"
                    : "cursor-default text-ink-400/40"
              }`}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
