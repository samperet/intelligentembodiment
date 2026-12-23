"use client";

import { useState } from "react";
import {
  BANNER_MAX,
  bannerRuns,
  bannerSchedule,
  bannerSince,
  bannerToday,
  type Banner,
  type Repeat,
} from "@/lib/bannerShared";
import { TIMEZONE } from "@/lib/site";
import { formatDay, todayInTimeZone } from "@/lib/time";
import {
  Action,
  Actions,
  Item,
  Loading,
  NoStorage,
  OutcomeNote,
  useAdmin,
} from "./AdminKit";
import { BannerBar } from "./SiteBanner";

/** Where a banner's button usually goes, and what it says there. */
const LINKS = [
  { href: "", title: "No button", label: "" },
  { href: "/book", title: "Book a session", label: "Book a session" },
  { href: "/gift", title: "Buy a gift certificate", label: "Give a session" },
  { href: "/medical-intuition", title: "About medical intuition", label: "Learn more" },
];
const ELSEWHERE = "elsewhere";

const BLANK = { id: "", message: "", link: "", href: "", label: "", from: "", to: "", repeat: "" };

export function AdminBanners() {
  const { data, busy, run, outcome, setOutcome } = useAdmin<{
    banners: Banner[];
    r2Configured: boolean;
  }>("banners");
  const [form, setForm] = useState<typeof BLANK | null>(null);

  if (!data) return <Loading outcome={outcome} />;
  const { banners, r2Configured } = data;
  const today = todayInTimeZone(TIMEZONE);
  const showing = bannerToday(banners, today);

  function open(b?: Banner) {
    setOutcome(null);
    const href = b?.button?.href ?? "";
    setForm(
      b
        ? {
            id: b.id,
            message: b.message,
            link: LINKS.some((l) => l.href === href) ? href : ELSEWHERE,
            href,
            label: b.button?.label ?? "",
            from: b.from,
            to: b.to ?? "",
            repeat: b.repeat ?? "",
          }
        : { ...BLANK, from: today },
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const { link: _link, ...input } = form;
    if (!(await run({ action: "save", ...input }))) return;
    setOutcome({ ok: true, text: "Saved. The website catches up within a minute." });
    setForm(null);
  }

  /** Where a banner stands today. */
  function standing(b: Banner): { status: string; tone: "sage" | "indigo" | "copper" | "grey"; note?: string } {
    if (b.off) return { status: "Turned off", tone: "grey" };
    if (b === showing) return { status: "Showing now", tone: "sage" };
    if (bannerSince(b, today)) {
      return {
        status: "Behind another",
        tone: "copper",
        note: "It’s due to show, but there’s only room for one banner, and a newer one is up.",
      };
    }
    const { next } = bannerRuns(b, today);
    if (!next) return { status: "Ended", tone: "grey" };
    return {
      status: "Coming up",
      tone: "indigo",
      note: `Next up on ${formatDay(next, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}.`,
    };
  }

  const ORDER = ["Showing now", "Behind another", "Coming up", "Turned off", "Ended"];
  const listed = banners
    .map((b) => ({ b, ...standing(b) }))
    .sort((x, y) => ORDER.indexOf(x.status) - ORDER.indexOf(y.status));

  return (
    <div className="space-y-6">
      {!r2Configured && <NoStorage />}
      <OutcomeNote outcome={outcome} />

      {form ? (
        <BannerForm
          form={form}
          setForm={setForm}
          busy={busy}
          onSubmit={save}
          onClose={() => setForm(null)}
        />
      ) : (
        <button
          type="button"
          onClick={() => open()}
          disabled={!r2Configured}
          className="btn btn-primary btn-md"
        >
          New banner
        </button>
      )}

      {banners.length === 0 && (
        <p className="font-sans text-[16px] text-ink-500">No banners yet.</p>
      )}

      <ul className="space-y-3">
        {listed.map(({ b, status, tone, note }) => (
          <Item key={b.id} title={b.message} status={status} tone={tone}>
            <p className="mt-1 font-sans text-[16px] leading-[1.55] text-ink-700">{bannerSchedule(b)}</p>
            {b.button && (
              <p className="mt-1 break-words font-sans text-[15px] leading-[1.55] text-ink-500">
                Button: {b.button.label} ({b.button.href})
              </p>
            )}
            {note && <p className="mt-1 font-sans text-[15px] leading-[1.55] text-ink-500">{note}</p>}
            <Actions>
              <Action onClick={() => open(b)}>Edit</Action>
              <Action
                disabled={busy}
                onClick={() => run({ action: b.off ? "on" : "off", id: b.id })}
              >
                {b.off ? "Turn on" : "Turn off"}
              </Action>
              <Action
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Delete this banner for good?")) {
                    void run({ action: "delete", id: b.id });
                  }
                }}
              >
                Delete
              </Action>
            </Actions>
          </Item>
        ))}
      </ul>
    </div>
  );
}

function BannerForm({
  form,
  setForm,
  busy,
  onSubmit,
  onClose,
}: {
  form: typeof BLANK;
  setForm: (form: typeof BLANK) => void;
  busy: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  const field = (key: keyof typeof BLANK) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm({ ...form, [key]: e.target.value }),
    className: "field-input",
  });

  function chooseLink(link: string) {
    const usual = LINKS.find((l) => l.href === link);
    setForm({ ...form, link, href: usual?.href ?? "", label: usual?.label ?? "" });
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-6 rounded-lg border border-[color:var(--border)] bg-paper-2 p-5 sm:p-6"
    >
      <h3 className="font-serif text-[21px] text-ink-900">{form.id ? "Edit banner" : "New banner"}</h3>

      <label className="block">
        <span className="field-label">Message</span>
        <textarea
          rows={2}
          required
          maxLength={BANNER_MAX}
          placeholder="Holiday special: 20% off gift certificates with HOLIDAY20"
          {...field("message")}
        />
        <span className="mt-1.5 block font-sans text-[15px] text-ink-500">
          If you mention one of your coupon codes, the button fills it in for people.
        </span>
      </label>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">Button</span>
          <select value={form.link} onChange={(e) => chooseLink(e.target.value)} className="field-input">
            {LINKS.map((l) => (
              <option key={l.href} value={l.href}>
                {l.title}
              </option>
            ))}
            <option value={ELSEWHERE}>Another page…</option>
          </select>
        </label>
        {form.link && (
          <label className="block">
            <span className="field-label">What the button says</span>
            <input type="text" required maxLength={40} autoComplete="off" {...field("label")} />
          </label>
        )}
        {form.link === ELSEWHERE && (
          <label className="block sm:col-span-2">
            <span className="field-label">Address of the page</span>
            <input
              type="text"
              required
              maxLength={500}
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://"
              {...field("href")}
            />
          </label>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">First day</span>
          <input type="date" required {...field("from")} />
        </label>
        <label className="block">
          <span className="field-label">Last day{form.repeat ? "" : " (optional)"}</span>
          <input type="date" required={Boolean(form.repeat)} min={form.from} {...field("to")} />
        </label>
        <label className="block">
          <span className="field-label">Repeat</span>
          <select {...field("repeat")}>
            <option value="">One time only</option>
            <option value="week">Every week</option>
            <option value="month">Every month</option>
            <option value="year">Every year</option>
          </select>
        </label>
      </div>
      {form.from && (form.to || !form.repeat) && (
        <p className="!mt-3 font-sans text-[16px] leading-[1.6] text-ink-700">
          {bannerSchedule({
            from: form.from,
            to: form.to || undefined,
            repeat: (form.repeat as Repeat) || undefined,
          })}
        </p>
      )}

      <div>
        <span className="field-label">Preview</span>
        <div className="pointer-events-none overflow-hidden rounded-lg">
          <BannerBar
            message={form.message.trim() || "Your message"}
            button={form.link ? { label: form.label || "Button", href: "#" } : undefined}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="btn btn-primary btn-md">
          {busy ? "Saving…" : "Save banner"}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className="btn btn-ghost btn-md">
          Close
        </button>
      </div>
    </form>
  );
}
