"use client";

import { useState } from "react";
import {
  COUPON_FOR,
  couponStage,
  couponValue,
  withCoupon,
  type Coupon,
  type CouponFor,
  type CouponStage,
  type CouponUse,
} from "@/lib/couponShared";
import { dollars } from "@/lib/money";
import { services } from "@/lib/site";
import { formatDay } from "@/lib/time";
import {
  Action,
  Actions,
  ChoiceCard,
  CopyAction,
  Item,
  Loading,
  NoStorage,
  OutcomeNote,
  day,
  useAdmin,
} from "./AdminKit";

const KINDS = Object.keys(COUPON_FOR) as CouponFor[];

const BLANK = {
  code: "",
  kind: "percent" as "percent" | "amount",
  value: "",
  for: KINDS,
  often: null as "once" | "many" | null,
  limit: "",
  from: "",
  to: "",
};

type Form = typeof BLANK;

const STAGES = {
  active: { label: "Working now", tone: "sage" },
  upcoming: { label: "Not started", tone: "indigo" },
  used: { label: "Used up", tone: "copper" },
  ended: { label: "Ended", tone: "grey" },
  off: { label: "Turned off", tone: "grey" },
} as const satisfies Record<CouponStage, { label: string; tone: string }>;

export function AdminCoupons() {
  const { data, busy, run, outcome, setOutcome } = useAdmin<{
    coupons: Coupon[];
    r2Configured: boolean;
  }>("coupons");
  const [form, setForm] = useState<Form | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  if (!data) return <Loading outcome={outcome} />;

  function open(coupon?: Coupon) {
    setOutcome(null);
    setEditing(coupon?.code ?? null);
    setForm(
      coupon
        ? {
            code: coupon.code,
            kind: coupon.percent ? "percent" : "amount",
            value: String(coupon.percent ?? coupon.amount),
            for: coupon.for,
            often: coupon.limit === 1 ? "once" : "many",
            limit: coupon.limit && coupon.limit > 1 ? String(coupon.limit) : "",
            from: coupon.from ?? "",
            to: coupon.to ?? "",
          }
        : BLANK,
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const saved = await run({
      action: editing ? "edit" : "create",
      code: form.code,
      [form.kind]: form.value,
      for: form.for,
      limit: form.often === "once" ? 1 : form.limit,
      from: form.from,
      to: form.to,
    });
    if (!saved) return;
    setOutcome({
      ok: true,
      text: editing ? `${editing} has been changed.` : `Your coupon is ready. Its code is ${saved.created}.`,
    });
    setForm(null);
  }

  return (
    <div className="space-y-6">
      {!data.r2Configured && <NoStorage />}
      <OutcomeNote outcome={outcome} />

      {form ? (
        <CouponForm
          form={form}
          setForm={setForm}
          editing={editing}
          busy={busy}
          onSubmit={save}
          onClose={() => setForm(null)}
        />
      ) : (
        <button
          type="button"
          onClick={() => open()}
          disabled={!data.r2Configured}
          className="btn btn-primary btn-md"
        >
          New coupon
        </button>
      )}

      {data.coupons.length === 0 && (
        <p className="font-sans text-[16px] text-ink-500">No coupons yet.</p>
      )}

      <ul className="space-y-3">
        {(Object.keys(STAGES) as CouponStage[]).flatMap((stage) =>
          data.coupons
            .filter((c) => couponStage(c) === stage)
            .map((c) => (
              <Item
                key={c.code}
                title={<span className="lining-nums tracking-[0.06em]">{c.code}</span>}
                status={STAGES[stage].label}
                tone={STAGES[stage].tone}
              >
                <p className="mt-1 font-sans text-[16px] leading-[1.55] text-ink-700">
                  <strong>{couponValue(c)}</strong> · {c.for.map((f) => COUPON_FOR[f]).join(", ")}
                </p>
                <p className="mt-1 font-sans text-[16px] leading-[1.55] text-ink-700">
                  {c.limit === 1 ? "One time" : c.limit ? `Up to ${c.limit} times` : "Any number of times"}
                  {" · "}
                  {couponDays(c)}
                </p>
                <Uses uses={c.uses} />
                <Actions>
                  <CopyAction text={c.code}>Copy code</CopyAction>
                  <Action onClick={() => open(c)}>Edit</Action>
                  <Action
                    disabled={busy}
                    onClick={() => run({ action: c.off ? "on" : "off", code: c.code })}
                  >
                    {c.off ? "Turn on" : "Turn off"}
                  </Action>
                  <Action
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Delete ${c.code} for good, along with the record of who used it?`)) {
                        void run({ action: "delete", code: c.code });
                      }
                    }}
                  >
                    Delete
                  </Action>
                </Actions>
              </Item>
            )),
        )}
      </ul>
    </div>
  );
}

const fullDay = (d: string) => formatDay(d, { month: "long", day: "numeric", year: "numeric" });

/** "December 24, 2026 to January 2, 2027" */
function couponDays({ from, to }: { from?: string; to?: string }): string {
  if (from && to) return from === to ? `${fullDay(from)} only` : `${fullDay(from)} to ${fullDay(to)}`;
  return from ? `From ${fullDay(from)}` : to ? `Through ${fullDay(to)}` : "No end date";
}

function Uses({ uses }: { uses: CouponUse[] }) {
  const style = "mt-2 font-sans text-[15px] leading-[1.6] text-ink-500";
  if (uses.length === 0) return <p className={style}>Not used yet.</p>;
  const total = uses.reduce((sum, u) => sum + u.off, 0);
  return (
    <details className={style}>
      <summary className="cursor-pointer text-ink-700">
        Used {uses.length === 1 ? "once" : `${uses.length} times`}, {dollars(total)} off{" "}
        {uses.length > 1 && "in all"}
      </summary>
      <ul className="mt-2 space-y-1.5">
        {[...uses].reverse().map((u) => (
          <li key={u.id} className="break-words">
            {day(u.at)} · {u.name} · {u.what} · {dollars(u.off)} off
            {u.until && <em> · paying right now</em>}
          </li>
        ))}
      </ul>
    </details>
  );
}

function CouponForm({
  form,
  setForm,
  editing,
  busy,
  onSubmit,
  onClose,
}: {
  form: Form;
  setForm: (form: Form) => void;
  editing: string | null;
  busy: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  const field = (key: "code" | "value" | "limit" | "from" | "to") => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-6 rounded-lg border border-[color:var(--border)] bg-paper-2 p-5 sm:p-6"
    >
      <h3 className="font-serif text-[21px] text-ink-900">{editing ? `Edit ${editing}` : "New coupon"}</h3>

      {!editing && (
        <label className="block">
          <span className="field-label">Code</span>
          <input
            type="text"
            maxLength={24}
            autoComplete="off"
            spellCheck={false}
            placeholder="HOLIDAY20"
            {...field("code")}
            className="field-input uppercase"
          />
          <span className="mt-1.5 block font-sans text-[15px] text-ink-500">
            Letters and numbers. Leave it empty and one is made up for you.
          </span>
        </label>
      )}

      <div className="block">
        <span className="field-label" id="coupon-off">
          What it takes off
        </span>
        <div className="flex flex-wrap gap-3">
          <input
            type="number"
            required
            min={1}
            max={form.kind === "percent" ? 100 : 10000}
            step={1}
            inputMode="numeric"
            aria-labelledby="coupon-off"
            {...field("value")}
            className="field-input !w-[5.5rem] max-w-[8rem] grow"
          />
          <select
            aria-label="Percent or dollars"
            value={form.kind}
            onChange={(e) => setForm({ ...form, kind: e.target.value as Form["kind"] })}
            className="field-input !w-auto"
          >
            <option value="percent">percent</option>
            <option value="amount">dollars</option>
          </select>
        </div>
      </div>

      <fieldset>
        <legend className="field-label">What it’s for</legend>
        <div className="grid gap-3">
          {KINDS.map((kind) => (
            <ChoiceCard
              key={kind}
              type="checkbox"
              title={COUPON_FOR[kind]}
              checked={form.for.includes(kind)}
              onChange={(e) =>
                setForm({
                  ...form,
                  for: KINDS.filter((k) => (k === kind ? e.target.checked : form.for.includes(k))),
                })
              }
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="field-label">How often it works</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            type="radio"
            name="coupon-often"
            required
            title="One time"
            note="It stops working once someone has used it."
            checked={form.often === "once"}
            onChange={() => setForm({ ...form, often: "once" })}
          />
          <ChoiceCard
            type="radio"
            name="coupon-often"
            title="Many times"
            note="Anyone who has the code can use it."
            checked={form.often === "many"}
            onChange={() => setForm({ ...form, often: "many" })}
          />
        </div>
        {form.often === "many" && (
          <label className="mt-4 block">
            <span className="field-label">At most this many times (optional)</span>
            <input
              type="number"
              min={2}
              max={100000}
              step={1}
              inputMode="numeric"
              {...field("limit")}
              className="field-input !w-[8rem]"
            />
          </label>
        )}
      </fieldset>

      <div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">First day (optional)</span>
            <input type="date" {...field("from")} className="field-input" />
          </label>
          <label className="block">
            <span className="field-label">Last day (optional)</span>
            <input type="date" min={form.from} {...field("to")} className="field-input" />
          </label>
        </div>
        <p className="mt-1.5 font-sans text-[15px] text-ink-500">
          The day someone books or buys is what counts, not the day of the
          session. It works until midnight on the last day.
        </p>
      </div>

      <Prices form={form} />

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="btn btn-primary btn-md">
          {busy ? "Saving…" : editing ? "Save changes" : "Create coupon"}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className="btn btn-ghost btn-md">
          Close
        </button>
      </div>
    </form>
  );
}

/** What people would pay with it, so a slip of the finger shows. */
function Prices({ form }: { form: Form }) {
  const value = Number(form.value);
  const covered = services.filter((s) => form.for.includes("gift") || form.for.includes(s.category));
  if (!(value > 0) || covered.length === 0) return null;
  return (
    <div className="rounded-lg bg-sand px-4 py-3 font-sans text-[16px] leading-[1.7] text-ink-700">
      <p>
        <strong>What people pay with it</strong>
      </p>
      <ul>
        {covered.map((s) => {
          const { price } = withCoupon({ [form.kind]: value }, s.price);
          return (
            <li key={s.id}>
              {s.name}: <strong>{price ? dollars(price) : "nothing, it’s free"}</strong> instead of{" "}
              {dollars(s.price)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
