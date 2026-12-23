"use client";

import { useEffect, useRef, useState } from "react";
import { browserId } from "@/lib/browserId";
import { giftCertificate } from "@/lib/emails";
import { GIFT_MESSAGE_MAX } from "@/lib/giftShared";
import { dollars } from "@/lib/money";
import { site, type Service } from "@/lib/site";
import { CodeField, useCode } from "./CodeField";
import { readDraft, saveDraft } from "./Draft";

const BLANK = {
  serviceId: "",
  toName: "",
  sendTo: "them" as "them" | "me",
  toEmail: "",
  fromName: "",
  message: "",
  email: "",
};

type Draft = { form: typeof BLANK; code: string | null };

/** Buy a gift certificate: the details here, then the payment on Stripe's page. */
export function GiftShop({ services }: { services: Service[] }) {
  const [form, setForm] = useState({ ...BLANK, serviceId: services[0].id });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const service = services.find((s) => s.id === form.serviceId) ?? services[0];
  const code = useCode(`service=${service.id}&gift=1`);
  const price = code.applied?.price ?? service.price;

  // Back from the payment page: everything is as they left it.
  const typeCode = code.type;
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const draft = readDraft<Draft>("gift");
    if (draft?.form) setForm((f) => ({ ...f, ...draft.form }));
    if (draft?.code) typeCode(draft.code);
  }, [typeCode]);

  // The browser's Back button can bring this page back just as it was left.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/gift/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          serviceId: service.id,
          toEmail: form.sendTo === "me" ? form.email : form.toEmail,
          // As typed: one that isn't accepted stops the sale and says why.
          coupon: code.typed?.trim() || undefined,
          by: browserId(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error);
      const draft: Draft = { form, code: code.typed };
      saveDraft("gift", draft);
      window.location.assign(data.url);
    } catch (err: any) {
      setError(
        err?.message ||
          `We couldn’t open the payment page. Please try again, or call or text ${site.phone}.`,
      );
      setBusy(false);
    }
  }

  const field = (key: "toName" | "toEmail" | "fromName" | "message" | "email") => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm({ ...form, [key]: e.target.value }),
    className: "field-input",
  });

  return (
    <form
      onSubmit={pay}
      className="mx-auto grid max-w-[1120px] gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)]"
    >
      <div className="grid gap-10 rounded-[22px] border border-[color:var(--border)] bg-paper-2 px-5 py-8 shadow-sm sm:px-9 sm:py-10">
        <Group title="The gift">
          {services.map((s) => (
            <Choice
              key={s.id}
              name="gift-session"
              title={s.name}
              checked={s.id === service.id}
              onChange={() => setForm({ ...form, serviceId: s.id })}
            >
              ${s.price}
              {s.category === "phone" ? " · By phone" : ""}
            </Choice>
          ))}
        </Group>

        <Group title="Who it’s for">
          <label className="block">
            <span className="field-label">Their name</span>
            <input type="text" required maxLength={80} autoComplete="off" {...field("toName")} />
          </label>
          <Choice
            name="gift-send"
            title="Email it to them"
            checked={form.sendTo === "them"}
            onChange={() => setForm({ ...form, sendTo: "them" })}
          >
            It arrives right away.
          </Choice>
          {form.sendTo === "them" && (
            <label className="block">
              <span className="field-label">Their email</span>
              <input type="email" required maxLength={200} autoComplete="off" {...field("toEmail")} />
            </label>
          )}
          <Choice
            name="gift-send"
            title="Email it to me"
            checked={form.sendTo === "me"}
            onChange={() => setForm({ ...form, sendTo: "me" })}
          >
            To print, or to forward when the moment is right.
          </Choice>
        </Group>

        <Group title="From you">
          <label className="block">
            <span className="field-label">Your name</span>
            <input type="text" required maxLength={80} autoComplete="name" {...field("fromName")} />
            <span className="mt-1.5 block font-sans text-[16px] text-ink-500">
              As you’d like it to appear on the certificate.
            </span>
          </label>
          <label className="block">
            <span className="field-label">Personal note (optional)</span>
            <textarea rows={4} maxLength={GIFT_MESSAGE_MAX} {...field("message")} />
            {form.message.length > GIFT_MESSAGE_MAX - 60 && (
              <span className="mt-1.5 block font-sans text-[16px] text-ink-500">
                {GIFT_MESSAGE_MAX - form.message.length} characters left.
              </span>
            )}
          </label>
          <label className="block">
            <span className="field-label">Your email</span>
            <input type="email" required maxLength={200} autoComplete="email" {...field("email")} />
            <span className="mt-1.5 block font-sans text-[16px] text-ink-500">
              For your {form.sendTo === "me" ? "certificate and " : ""}confirmation.
            </span>
          </label>
        </Group>
      </div>

      <div className="lg:row-span-2">
        <div className="lg:sticky lg:top-[100px]">
          <div
            data-gift-preview
            dangerouslySetInnerHTML={{
              __html: giftCertificate({
                service,
                toName: form.toName.trim() || "Their name",
                fromName: form.fromName.trim() || "Your name",
                message: form.message.trim(),
                code: "XXXX-XXXX",
              }),
            }}
          />
          <p className="mt-4 text-balance text-center font-sans text-[16px] leading-[1.6] text-ink-500">
            How it will look in the email, with a code of its own in place of
            the X’s.
          </p>
        </div>
      </div>

      <div>
        <div className="mb-6 grid">
          <CodeField code={code} question="Have a coupon?" />
        </div>
        {error && (
          <p role="alert" className="mb-5 rounded-lg bg-copper-50 px-5 py-4 font-sans text-[18px] leading-[1.6] text-copper-900">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn btn-primary btn-lg w-full !px-4">
          {busy ? "One moment…" : price ? "Continue to payment" : "Create the certificate"}
        </button>
        <p className="mt-4 text-balance text-center font-sans text-[16px] leading-[1.6] text-ink-500">
          {price
            ? `You’ll pay ${dollars(price)} on Stripe’s secure page.`
            : "Your coupon covers it, so there’s nothing to pay."}{" "}
          Questions? Call or text{" "}
          <a href={site.phoneHref} className="whitespace-nowrap underline underline-offset-4">
            {site.phone}
          </a>
          .
        </p>
      </div>
    </form>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-5 font-serif text-[28px] leading-tight text-ink-900">{title}</legend>
      <div className="grid gap-5">{children}</div>
    </fieldset>
  );
}

function Choice({
  name,
  title,
  checked,
  onChange,
  children,
}: {
  name: string;
  title: string;
  checked: boolean;
  onChange: () => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3.5 rounded-lg border bg-white px-5 py-4 transition has-[:focus-visible]:shadow-[0_0_0_3px_var(--focus-ring)] ${
        checked
          ? "border-copper-700 ring-1 ring-copper-700"
          : "border-[color:var(--border-strong)] hover:border-copper-700"
      }`}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="mt-[5px] h-[18px] w-[18px] flex-none accent-[#A66B4E] outline-none"
      />
      <span>
        <span className="block font-serif text-[23px] leading-tight text-ink-900">{title}</span>
        <span className="mt-1 block font-sans text-[17px] leading-[1.5] text-ink-500">{children}</span>
      </span>
    </label>
  );
}
