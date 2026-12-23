"use client";

import { useEffect, useRef, useState } from "react";
import { giftCertificate } from "@/lib/emails";
import { GIFT_MESSAGE_MAX, giftStage, type Gift, type GiftStage } from "@/lib/giftShared";
import { TIMEZONE, getService, services, site } from "@/lib/site";

const BLANK = { serviceId: services[0].id, toName: "", toEmail: "", fromName: "", message: "" };

async function api(payload: unknown) {
  const res = await fetch("/api/admin/gifts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { timeZone: TIMEZONE, dateStyle: "medium" });
const appointment = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    timeZone: TIMEZONE,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const STAGES: { id: GiftStage; label: string; pill: string }[] = [
  { id: "ready", label: "Unused", pill: "bg-copper-100 text-copper-900" },
  { id: "booked", label: "Booked", pill: "bg-indigo-100 text-indigo-700" },
  { id: "used", label: "Used", pill: "bg-sage-bg text-sage" },
  { id: "cancelled", label: "Cancelled", pill: "bg-ink-900/10 text-ink-500" },
];

export function AdminGifts() {
  const [gifts, setGifts] = useState<Gift[] | null>(null);
  const [setup, setSetup] = useState({ r2Configured: true, emailConfigured: true });
  const [sales, setSales] = useState<Sales | null>(null);
  const [form, setForm] = useState(BLANK);
  const [creating, setCreating] = useState(false);
  const [resend, setResend] = useState<{ code: string; toEmail: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const msgRef = useRef<HTMLParagraphElement>(null);

  // The form closes after sending, so bring the outcome back into view.
  useEffect(() => {
    if (msg) msgRef.current?.scrollIntoView({ block: "center" });
  }, [msg]);

  function apply(d: any) {
    setGifts(d.gifts || []);
    setSetup({ r2Configured: d.r2Configured, emailConfigured: d.emailConfigured });
  }

  useEffect(() => {
    api({ action: "list" })
      .then(apply)
      .catch((e) => {
        setGifts([]);
        setMsg({ ok: false, text: e.message });
      });
    api({ action: "sales" })
      .then(setSales)
      .catch(() => {}); // the list says what's wrong
  }, []);

  /** Run an admin action, then show the fresh list. */
  async function run(payload: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      const d = await api(payload);
      apply(d);
      return d;
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const d = await run({ action: "create", ...form });
    if (!d) return;
    setMsg(
      d.emailed
        ? { ok: true, text: `Sent to ${form.toName} at ${form.toEmail}.` }
        : {
            ok: false,
            text: `${form.toName}’s certificate is ready, but the email didn’t go out. Try “Email again” below, or copy the link and send it yourself.`,
          },
    );
    setForm(BLANK);
    setCreating(false);
  }

  async function sendAgain(e: React.FormEvent) {
    e.preventDefault();
    if (!resend) return;
    const d = await run({ action: "email", ...resend });
    if (!d) return;
    setMsg(
      d.emailed
        ? { ok: true, text: `Sent to ${resend.toEmail}.` }
        : { ok: false, text: "The email didn’t go out. Copy the link and send it yourself." },
    );
    if (d.emailed) setResend(null);
  }

  async function copyLink(code: string) {
    const url = `${window.location.origin}/gift/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(code);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      window.prompt("Copy this link:", url);
    }
  }

  const field = (key: keyof typeof BLANK) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm({ ...form, [key]: e.target.value }),
    className: "field-input",
  });

  if (!gifts) return <p className="font-sans text-[16px] text-ink-400">Loading…</p>;

  const byStage = (id: GiftStage) => gifts.filter((g) => giftStage(g) === id);

  return (
    <div className="space-y-6">
      {!setup.r2Configured && (
        <p className="rounded-lg bg-copper-50 px-4 py-3 font-sans text-[16px] text-copper-900">
          Storage (R2) isn’t set up, so certificates can’t be saved yet.
        </p>
      )}
      {setup.r2Configured && !setup.emailConfigured && (
        <p className="rounded-lg bg-copper-50 px-4 py-3 font-sans text-[16px] text-copper-900">
          Email isn’t set up (RESEND_API_KEY), so certificates won’t be emailed.
          You can still create them and send the link yourself.
        </p>
      )}

      {/* At a glance */}
      <dl className="grid grid-cols-3 gap-3 text-center">
        {STAGES.filter((s) => s.id !== "cancelled").map((s) => (
          <div
            key={s.id}
            className="flex flex-col-reverse rounded-lg border border-[color:var(--border)] bg-paper-2 px-2 py-4"
          >
            <dt className="mt-1 font-sans text-[14px] text-ink-500">{s.label}</dt>
            <dd className="font-serif text-[36px] lining-nums leading-none text-ink-900">{byStage(s.id).length}</dd>
          </div>
        ))}
      </dl>

      {sales && <OnlineSales {...sales} gifts={gifts} />}

      {msg && (
        <p
          ref={msgRef}
          role="status"
          className={`rounded-lg px-4 py-3 font-sans text-[16px] ${
            msg.ok ? "bg-sage-bg text-ink-700" : "bg-copper-50 text-copper-900"
          }`}
        >
          {msg.text}
        </p>
      )}

      {!creating ? (
        <button
          type="button"
          onClick={() => {
            setMsg(null);
            setCreating(true);
          }}
          disabled={!setup.r2Configured}
          className="btn btn-primary btn-md"
        >
          New gift certificate
        </button>
      ) : (
        <form
          onSubmit={create}
          className="space-y-5 rounded-lg border border-[color:var(--border)] bg-paper-2 p-5 sm:p-6"
        >
          <h3 className="font-serif text-[21px] text-ink-900">New gift certificate</h3>

          <fieldset>
            <legend className="field-label">Good for one</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {services.map((s) => (
                <label
                  key={s.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 transition ${
                    form.serviceId === s.id
                      ? "border-copper-700 ring-1 ring-copper-700"
                      : "border-[color:var(--border-strong)] hover:border-copper-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="gift-session"
                    checked={form.serviceId === s.id}
                    onChange={() => setForm({ ...form, serviceId: s.id })}
                    className="mt-[5px] h-4 w-4 flex-none accent-[#A66B4E]"
                  />
                  <span>
                    <span className="block font-serif text-[20px] leading-tight text-ink-900">{s.name}</span>
                    <span className="mt-1 block font-sans text-[15px] text-ink-500">
                      {s.category === "phone" ? "By phone · " : ""}${s.price}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Who it’s for</span>
              <input type="text" required maxLength={80} autoComplete="off" {...field("toName")} />
            </label>
            <label className="block">
              <span className="field-label">Their email</span>
              <input type="email" required maxLength={200} autoComplete="off" {...field("toEmail")} />
            </label>
          </div>
          <label className="block">
            <span className="field-label">Who it’s from (optional)</span>
            <input type="text" maxLength={80} autoComplete="off" {...field("fromName")} />
          </label>
          <label className="block">
            <span className="field-label">Personal note (optional)</span>
            <textarea rows={3} maxLength={GIFT_MESSAGE_MAX} {...field("message")} />
            <span className="mt-1.5 block font-sans text-[15px] text-ink-500">
              Appears in the email only, not on the certificate link.
              {form.message.length > GIFT_MESSAGE_MAX - 60 &&
                ` ${GIFT_MESSAGE_MAX - form.message.length} characters left.`}
            </span>
          </label>

          <div className="-mx-3 sm:mx-0">
            <span className="field-label ml-3 sm:ml-0">Preview of the email</span>
            <div
              data-gift-preview
              dangerouslySetInnerHTML={{
                __html: giftCertificate({
                  service: getService(form.serviceId)!,
                  toName: form.toName.trim() || "Their name",
                  fromName: form.fromName.trim(),
                  message: form.message.trim(),
                  code: "XXXX-XXXX",
                }),
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className="btn btn-primary btn-md">
              {busy ? "Sending…" : "Create & email"}
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              disabled={busy}
              className="btn btn-ghost btn-md"
            >
              Close
            </button>
          </div>
        </form>
      )}

      {gifts.length === 0 && (
        <p className="font-sans text-[16px] text-ink-500">No gift certificates yet.</p>
      )}

      <ul className="space-y-3">
        {STAGES.flatMap((s) =>
          byStage(s.id).map((g) => (
            <li
              key={g.code}
              className="rounded-lg border border-[color:var(--border)] bg-white px-4 py-4 sm:px-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <span className="min-w-0 break-words font-serif text-[21px] leading-tight text-ink-900">
                  {g.toName}
                </span>
                <span
                  className={`flex-none rounded-full px-3 py-1 font-sans text-[12px] font-medium uppercase tracking-[0.12em] ${s.pill}`}
                >
                  {s.label}
                </span>
              </div>
              <p className="mt-1 break-words font-sans text-[16px] leading-[1.55] text-ink-700">
                {getService(g.serviceId)?.name ?? g.serviceId}
                {g.fromName ? ` · from ${g.fromName}` : ""}
              </p>

              {g.purchase && (
                <p className="mt-2 break-words font-sans text-[16px] leading-[1.55] text-ink-700">
                  {g.purchase.test ? "Test purchase, no money taken," : `Paid $${g.purchase.amount} online`}{" "}
                  on {day(g.created)} by {g.purchase.name} ·{" "}
                  <a href={`mailto:${g.purchase.email}`} className="underline">
                    {g.purchase.email}
                  </a>{" "}
                  ·{" "}
                  <a
                    href={`https://dashboard.stripe.com/${g.purchase.test ? "test/" : ""}payments/${g.purchase.payment}`}
                    target="_blank"
                    rel="noreferrer"
                    className="whitespace-nowrap underline"
                  >
                    See payment
                  </a>
                  {g.purchase.refunded && (
                    <strong className="block">Refunded {day(g.purchase.refunded)}</strong>
                  )}
                </p>
              )}

              {g.use && (
                <p className="mt-2 break-words rounded-lg bg-paper px-3.5 py-2.5 font-sans text-[16px] leading-[1.55] text-ink-700">
                  {g.use.online && g.use.start ? (
                    <>
                      <strong>{appointment(g.use.start)}</strong>
                      <br />
                      Booked {day(g.use.at)} by {g.use.name} · {g.use.phone} ·{" "}
                      <a href={`mailto:${g.use.email}`} className="underline">
                        {g.use.email}
                      </a>
                    </>
                  ) : (
                    <>Marked used on {day(g.use.at)}</>
                  )}
                </p>
              )}

              <p className="mt-2 break-words font-sans text-[15px] leading-[1.55] text-ink-500">
                <span className="font-medium tracking-[0.08em] text-ink-700">{g.code}</span> ·{" "}
                {g.sent ? (
                  <>
                    Emailed {day(g.sent)} to {g.toEmail}
                  </>
                ) : (
                  <span className="text-copper-900">Not emailed yet ({g.toEmail})</span>
                )}
              </p>

              {resend?.code === g.code ? (
                <form onSubmit={sendAgain} className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="min-w-[15rem] flex-1">
                    <span className="field-label">Email it to</span>
                    <input
                      type="email"
                      required
                      autoFocus
                      value={resend.toEmail}
                      onChange={(e) => setResend({ code: g.code, toEmail: e.target.value })}
                      className="field-input !py-2"
                    />
                  </label>
                  <button type="submit" disabled={busy} className="btn btn-primary btn-sm mb-1">
                    {busy ? "Sending…" : "Send"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResend(null)}
                    className="btn btn-ghost btn-sm mb-1"
                  >
                    Close
                  </button>
                </form>
              ) : (
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 font-sans text-[15px]">
                  <a href={`/gift/${g.code}`} target="_blank" rel="noreferrer" className={ACTION}>
                    View
                  </a>
                  {s.id === "ready" && (
                    <>
                      <button type="button" onClick={() => copyLink(g.code)} className={ACTION}>
                        {copied === g.code ? "Copied!" : "Copy link"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMsg(null);
                          setResend({ code: g.code, toEmail: g.toEmail });
                        }}
                        className={ACTION}
                      >
                        Email again
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run({ action: "use", code: g.code })}
                        className={ACTION}
                      >
                        Mark used
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (
                            !g.purchase ||
                            window.confirm(
                              `Cancel ${g.toName}’s certificate? This doesn’t give the money back. To do both, refund the payment in Stripe instead, and the certificate is cancelled for you.`,
                            )
                          ) {
                            void run({ action: "cancel", code: g.code });
                          }
                        }}
                        className={ACTION}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                  {s.id !== "ready" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        // Their appointment isn't touched, and a refund stays
                        // refunded, so say so first.
                        const but = [
                          g.purchase?.refunded && "The payment was refunded.",
                          s.id === "booked" &&
                            "This doesn’t cancel the appointment; remove that from your calendar yourself.",
                        ].filter(Boolean);
                        if (
                          but.length === 0 ||
                          window.confirm(`Make ${g.toName}’s certificate usable again? ${but.join(" ")}`)
                        ) {
                          void run({ action: "restore", code: g.code });
                        }
                      }}
                      className={ACTION}
                    >
                      Make usable again
                    </button>
                  )}
                  {s.id === "cancelled" && (!g.purchase || g.purchase.test) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Delete ${g.toName}’s certificate for good?`)) {
                          void run({ action: "delete", code: g.code });
                        }
                      }}
                      className={ACTION}
                    >
                      Delete
                    </button>
                  )}
                </div>
              )}
            </li>
          )),
        )}
      </ul>
    </div>
  );
}

type Sales = { sales: "on" | "test" | "off"; problem?: string };

/** Whether people can buy certificates on the website, and what to do if not. */
function OnlineSales({ sales, problem, gifts }: Sales & { gifts: Gift[] }) {
  const page = (
    <a href="/gift" target="_blank" rel="noreferrer" className="whitespace-nowrap underline underline-offset-4">
      {new URL(site.url).host}/gift
    </a>
  );
  const key = <code className="whitespace-nowrap text-[15px]">STRIPE_SECRET_KEY</code>;
  const sold = gifts.flatMap(({ purchase: p }) => (p && !p.test && !p.refunded ? p.amount : []));

  return (
    <div
      className={`rounded-lg px-4 py-3 font-sans text-[16px] leading-[1.6] ${
        problem ? "bg-copper-50 text-copper-900" : sales === "on" ? "bg-sage-bg text-ink-700" : "bg-sand text-ink-700"
      }`}
    >
      {problem ? (
        <p>
          <strong>People can’t buy certificates online right now.</strong> {problem}
        </p>
      ) : sales === "on" ? (
        <p>
          <strong>On sale online</strong> at {page}.{" "}
          {sold.length > 0 && `${sold.length} sold so far, for $${sold.reduce((a, b) => a + b, 0)}.`}
        </p>
      ) : sales === "test" ? (
        <p>
          <strong>Stripe is in test mode.</strong> Only you can open {page}, while
          you’re signed in here. To start selling, change {key} in Vercel to the
          key that starts with sk_live_, then redeploy.
        </p>
      ) : (
        <p>
          <strong>Online sales are off.</strong> To let people buy certificates on
          the website, copy your secret key from{" "}
          <a
            href="https://dashboard.stripe.com/apikeys"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Stripe
          </a>
          , add it in Vercel as {key}, then redeploy.
        </p>
      )}
    </div>
  );
}

const ACTION =
  "text-copper-800 underline underline-offset-4 transition hover:text-copper-900 disabled:opacity-50";
