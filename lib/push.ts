// Server-only: notifications from the admin app, sent to each phone and
// computer that has them turned on.
import webpush from "web-push";
import { getList, updateList } from "./r2";
import { site } from "./site";

const KEYS_KEY = "push/keys.json";
const DEVICES_KEY = "push/subscriptions.json";

/** A browser's sign-up for notifications: where to send them, and how to encrypt them. */
export type Device = { endpoint: string; keys: { p256dh: string; auth: string } };
type SavedDevice = Device & { since: string };

type Keys = { publicKey: string; privateKey: string };
type Notice = { title: string; body: string; url: string; tag?: string };

/**
 * The keys that show a notification really is from this site. It makes its own
 * the first time they're needed. A device that signed up with other ones can't
 * be reached, so they have to stay the same from then on.
 */
export async function pushKeys(): Promise<Keys> {
  const [keys] = await updateList<Keys>(
    KEYS_KEY,
    (saved) => (saved.length ? saved : [webpush.generateVAPIDKeys()]),
    (saved) => saved.length > 0,
  );
  return keys;
}

export async function addDevice({ endpoint, keys }: Device): Promise<void> {
  const it = (d: Device) => d.endpoint === endpoint;
  const since = new Date().toISOString();
  await updateList<SavedDevice>(
    DEVICES_KEY,
    (devices) => (devices.some(it) ? devices : [...devices, { endpoint, keys, since }]),
    (devices) => devices.some(it),
  );
}

export async function removeDevices(endpoints: string[]): Promise<void> {
  const them = (d: Device) => endpoints.includes(d.endpoint);
  await updateList<SavedDevice>(
    DEVICES_KEY,
    (devices) => (devices.some(them) ? devices.filter((d) => !them(d)) : devices),
    (devices) => !devices.some(them),
  );
}

/** Notify every device that has it turned on. Never throws, so it can't get in the way of a booking. */
export async function notifyAdmins(notice: Notice): Promise<void> {
  try {
    const devices = await getList<SavedDevice>(DEVICES_KEY);
    if (devices.length === 0) return;
    const keys = await pushKeys();
    const answers = await Promise.all(devices.map((d) => send(d, notice, keys)));
    // Forget those that have turned it off some other way. For its first few
    // seconds a new device is answered for like that too, so it isn't believed.
    const hourAgo = new Date(Date.now() - 3600_000).toISOString();
    const gone = devices.filter((d, i) => answers[i] === "gone" && d.since < hourAgo);
    if (gone.length > 0) await removeDevices(gone.map((d) => d.endpoint));
  } catch (err) {
    console.error("couldn't send notifications:", err);
  }
}

/** Send one device a test. Returns whether it was taken, which can take a new device a few tries. */
export async function testDevice(device: Device): Promise<boolean> {
  const notice = {
    title: "Notifications are on",
    body: "You’ll get one like this each time someone books.",
    url: "/admin",
  };
  return (await send(device, notice, await pushKeys())) === "sent";
}

/** Hand a notification to the device's own push service (Apple's, Google's or Mozilla's). */
async function send(device: Device, notice: Notice, keys: Keys): Promise<"sent" | "gone" | "failed"> {
  try {
    await webpush.sendNotification(device, JSON.stringify(notice), {
      vapidDetails: { subject: site.origin, ...keys },
      urgency: "high", // right away, even to a phone that's asleep
      timeout: 5000,
    });
    return "sent";
  } catch (err: any) {
    if (err?.statusCode === 404 || err?.statusCode === 410) return "gone";
    console.error("a notification wasn't taken:", err?.statusCode, err?.body || err?.message);
    return "failed";
  }
}
