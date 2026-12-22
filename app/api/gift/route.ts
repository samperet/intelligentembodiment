import { NextResponse } from "next/server";
import { GiftError, usableGift } from "@/lib/gifts";

export const dynamic = "force-dynamic";

// GET /api/gift?code=7K4M-Q2XH&service=massage-60
// Can this certificate cover that session? Says nothing about whose it is.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  try {
    const { code } = await usableGift(q.get("code"), q.get("service") || "");
    return NextResponse.json({ ok: true, code });
  } catch (err) {
    if (err instanceof GiftError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("gift check failed", err);
    return NextResponse.json(
      { error: "We couldn’t check that code just now. Please try again." },
      { status: 503 },
    );
  }
}
