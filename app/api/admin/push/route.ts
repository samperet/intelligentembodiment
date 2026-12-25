import { adminRoute, needsStorage, unknownAction } from "@/lib/adminRoute";
import { Problem } from "@/lib/problem";
import { addDevice, removeDevices, testDevice, type Device } from "@/lib/push";

export const dynamic = "force-dynamic";

// POST { action: "on", device }   → notify this device of new bookings
// POST { action: "off", device }  → stop notifying it
// POST { action: "test", device } → send it a test; `sent` says whether it was taken
export const POST = adminRoute("push", async ({ action, device }) => {
  needsStorage();
  if (!isDevice(device)) throw new Problem("That isn’t a device that can be notified.", 400);
  if (action === "on") await addDevice(device);
  else if (action === "off") await removeDevices([device.endpoint]);
  else if (action === "test") return { sent: await testDevice(device) };
  else throw unknownAction();
  return {};
});

const isDevice = (d: any): d is Device =>
  String(d?.endpoint).startsWith("https://") && Boolean(d.keys?.p256dh && d.keys?.auth);
