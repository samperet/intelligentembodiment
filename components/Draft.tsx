"use client";

import { useEffect } from "react";

/** The forms that lead to the payment page. */
type Form = "gift" | "booking";

/** Keep what someone typed while they're on the payment page, in case they come back. */
export function saveDraft(form: Form, draft: unknown): void {
  try {
    sessionStorage.setItem(`ie_${form}`, JSON.stringify(draft));
  } catch {
    /* storage unavailable: they'd retype it if they came back */
  }
}

export function readDraft<T>(form: Form): Partial<T> | null {
  try {
    return JSON.parse(sessionStorage.getItem(`ie_${form}`) || "null");
  } catch {
    return null; // storage unavailable: start with an empty form
  }
}

export function forgetDraft(form: Form): void {
  try {
    sessionStorage.removeItem(`ie_${form}`);
  } catch {
    /* nothing was kept */
  }
}

/** Once it's paid for, the next one starts from an empty form. */
export function ForgetDraft({ form }: { form: Form }) {
  useEffect(() => forgetDraft(form), [form]);
  return null;
}
