import { NextResponse } from "next/server";
import { failed } from "@/lib/problem";
import { pushKeys } from "@/lib/push";

export const dynamic = "force-dynamic";

// Public: a browser needs this key to sign up for notifications.
export async function GET() {
  try {
    return NextResponse.json({ key: (await pushKeys()).publicKey });
  } catch (err) {
    return failed(err, "push keys", "Notifications can’t be reached right now. Please try again in a minute.");
  }
}
