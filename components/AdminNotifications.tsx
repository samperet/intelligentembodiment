"use client";

import { useCallback, useEffect, useState } from "react";
import { Action, Loading, OutcomeNote, adminApi, type Outcome } from "./AdminKit";

type State = "off" | "on" | "blocked" | "install" | "update" | "browser";

/** This device's sign-up for notifications, if it has one. */
export async function signedUp(): Promise<PushSubscription | null> {
  const app = await navigator.serviceWorker?.getRegistration();
  return (await app?.pushManager?.getSubscription()) ?? null;
}

export async function turnOff(device: PushSubscription) {
  // If this doesn't get through, the site finds out the next time it sends one.
  await adminApi("push", { action: "off", device }).catch(() => {});
  await device.unsubscribe();
}

/** Turns on notifications for new bookings, on the phone or computer this is opened on. */
export function AdminNotifications() {
  const [state, setState] = useState(atFirst);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const act = useCallback(async (what: () => Promise<void>) => {
    setBusy(true);
    setOutcome(null);
    try {
      await what();
    } catch (e: any) {
      setOutcome({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }, []);

  const check = useCallback(async () => {
    const known = atFirst();
    if (known) return setState(known);
    const device = await signedUp();
    // One that signed up with another key can't be reached any more.
    if (!device || keyOf(device) !== (await siteKey())) return setState("off");
    // Said again each time, in case the site has lost track of this device.
    await adminApi("push", { action: "on", device });
    setState("on");
  }, []);

  useEffect(() => void act(check), [act, check]);

  // They may have just allowed them in the settings.
  useEffect(() => {
    if (state !== "blocked") return;
    const back = () => document.visibilityState === "visible" && void act(check);
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [state, act, check]);

  async function turnOn() {
    // Before anything else: phones only let us ask straight after a tap.
    if ((await Notification.requestPermission()) !== "granted") return setState(atFirst());
    await navigator.serviceWorker.register("/sw.js");
    const { pushManager } = await navigator.serviceWorker.ready;
    await (await pushManager.getSubscription())?.unsubscribe(); // from another key
    const device = await pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: await siteKey(),
    });
    await adminApi("push", { action: "on", device });
    setState("on");
    await test();
  }

  async function test() {
    setOutcome({ ok: true, text: "Sending a test to this device…" });
    const device = await signedUp();
    // One that has only just signed up can take some seconds to be known.
    for (let tries = 0; tries < 8; tries++) {
      const { sent } = await adminApi("push", { action: "test", device });
      if (sent) {
        return setOutcome({
          ok: true,
          text: "A test is on its way to this device. If it doesn’t show up within a minute, check that the device’s settings allow notifications.",
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    throw new Error("The test couldn’t be sent. Please turn notifications off and on again.");
  }

  if (!state) return <Loading outcome={outcome} />;
  return (
    <div className="space-y-4">
      {state === "on" ? (
        <div className="flex flex-wrap gap-x-5 gap-y-2 font-sans text-[16px] text-ink-700">
          <p>Booking notifications are on for this device.</p>
          <Action disabled={busy} onClick={() => act(test)}>
            Send a test
          </Action>
          <Action
            disabled={busy}
            onClick={() =>
              act(async () => {
                const device = await signedUp();
                if (device) await turnOff(device);
                setState("off");
              })
            }
          >
            Turn off
          </Action>
        </div>
      ) : (
        <div className="rounded-xl border border-copper-300 bg-copper-50 px-6 py-5">
          <h2 className="font-serif text-[24px] leading-tight text-ink-900">
            {state === "blocked"
              ? "Notifications are blocked on this device"
              : "Get a notification when someone books"}
          </h2>
          <p className="mt-2 font-sans text-[16px] leading-[1.55] text-ink-700">{HOW[state]}</p>
          {state === "off" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => act(turnOn)}
              className="btn btn-primary btn-md mt-4"
            >
              {busy ? "Turning on…" : "Turn on"}
            </button>
          )}
        </div>
      )}
      <OutcomeNote outcome={outcome} />
    </div>
  );
}

const HOW: Record<Exclude<State, "on">, string> = {
  off: "Turn this on for each phone or computer that should get one.",
  blocked:
    "Allow them for IE Admin in your phone’s settings, or for this site in your browser’s settings. Then come back here.",
  install:
    "On an iPhone or iPad, first add this page to your Home Screen. In Safari, tap Share (it may be inside the page menu), then “Add to Home Screen”. Open it from there to turn notifications on.",
  update: "This needs iOS 16.4 or later. To update, open Settings, then General, then Software Update.",
  browser: "This browser can’t show notifications. Open this page on your phone or in another browser.",
};

/** How things stand, or null if notifications are allowed, when there's more to find out. */
function atFirst(): State | null {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
    const { permission } = Notification;
    return permission === "granted" ? null : permission === "denied" ? "blocked" : "off";
  }
  // iPhones and iPads only allow it once the page is on the Home Screen. An
  // iPad says it's a Mac, but no Mac has a touchscreen.
  const { userAgent, maxTouchPoints } = navigator;
  if (!/iPhone|iPad/.test(userAgent) && !(/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return "browser";
  }
  return window.matchMedia("(display-mode: standalone)").matches ? "update" : "install";
}

/** The site's key, for a device to sign up with. */
async function siteKey(): Promise<string> {
  const { key, error } = await fetch("/api/push/public-key")
    .then((res) => res.json())
    .catch(() => ({}));
  if (!key) throw new Error(error ?? "Notifications can’t be reached right now. Please try again in a minute.");
  return key;
}

/** The key a device signed up with, as the site writes it. */
const keyOf = (device: PushSubscription) =>
  btoa(String.fromCharCode(...new Uint8Array(device.options.applicationServerKey!)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
