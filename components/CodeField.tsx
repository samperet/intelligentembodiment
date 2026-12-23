"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { browserId } from "@/lib/browserId";
import { dollars } from "@/lib/money";

/** What an accepted code makes of the price. */
export type AppliedCode = { code: string; price: number; off: number; gift?: boolean };

/**
 * A coupon or gift certificate typed into a form. It's checked when they stop
 * typing, so there's no button to press, and again when they choose something
 * else. The server checks it once more when the form is sent.
 *
 * `what` is what it's for, the way /api/coupon takes it.
 */
export function useCode(what: string | null) {
  const [typed, setTyped] = useState<string | null>(null); // null until the field is opened
  const [applied, setApplied] = useState<AppliedCode | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const timer = useRef<number>();
  const turn = useRef(0);
  // A coupon that came with the link to this page, from a banner or an email.
  const offered = useRef<string | null>(null);

  const forget = useCallback(() => {
    window.clearTimeout(timer.current);
    turn.current += 1;
    setApplied(null);
    setProblem(null);
  }, []);

  const check = useCallback(
    async (code: string, { quietly = false, finished = false } = {}) => {
      forget();
      if (!what || !code.trim()) return;
      const mine = turn.current;
      let message = "We couldn’t check that code just now. Please try again.";
      let patience = 0;
      try {
        const query = new URLSearchParams({ code, by: browserId() });
        const res = await fetch(`/api/coupon?${query}&${what}`);
        const data = await res.json();
        if (mine !== turn.current) return;
        if (res.ok) {
          setTyped(code);
          setApplied(data);
          return;
        }
        message = data.error || message;
        // Not found may only mean they haven't finished typing.
        if (res.status === 404 && !finished) patience = 1500;
      } catch {
        if (mine !== turn.current) return;
      }
      // One they didn't type themselves can go without saying.
      if (!quietly) timer.current = window.setTimeout(() => setProblem(message), patience);
    },
    [what, forget],
  );

  // Choosing something else: the code may not work for that, or only for that.
  const current = useRef(typed);
  current.current = typed;
  useEffect(() => {
    offered.current ??= new URLSearchParams(window.location.search).get("coupon");
    if (current.current) void check(current.current, { finished: true });
    else if (offered.current) void check(offered.current, { quietly: true });
    return () => window.clearTimeout(timer.current);
  }, [check]);

  const type = useCallback(
    (value: string) => {
      forget();
      setTyped(value);
      timer.current = window.setTimeout(() => void check(value), 700);
    },
    [check, forget],
  );

  const clear = useCallback(() => {
    forget();
    setTyped(null);
  }, [forget]);

  /** They've left the field, so what's there is all of it. */
  function finish() {
    if (typed && !applied && !problem) void check(typed, { finished: true });
  }

  return { typed, applied, problem, type, clear, finish };
}

/** A link that opens into the "Coupon Code" field. */
export function CodeField({
  code,
  question,
}: {
  code: ReturnType<typeof useCode>;
  question: string;
}) {
  const { typed, applied, problem } = code;
  if (typed === null) {
    return (
      <button
        type="button"
        onClick={() => code.type("")}
        className="justify-self-start font-sans text-[17px] text-copper-800 underline underline-offset-4 transition hover:text-copper-900"
      >
        {question}
      </button>
    );
  }
  return (
    <div>
      <label className="block">
        <span className="field-label">Coupon Code</span>
        <input
          type="text"
          autoFocus={!typed}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          value={typed}
          onChange={(e) => code.type(e.target.value)}
          onBlur={code.finish}
          className="field-input uppercase"
        />
      </label>
      {(applied || problem) && (
        <p
          role="status"
          className={`mt-1.5 font-sans text-[17px] ${applied ? "text-ink-700" : "text-copper-900"}`}
        >
          {!applied
            ? problem
            : applied.price
              ? `✓ Accepted: ${dollars(applied.off)} off.`
              : "✓ Accepted. There’s nothing to pay."}
        </p>
      )}
    </div>
  );
}
