import { NextResponse } from "next/server";
import { liveBanner } from "@/lib/banners";

export const dynamic = "force-dynamic";

// GET → { banner: { message, button?, since } | null }, for the top of every page.
// Kept at the edge for a minute, so a busy day doesn't mean reading storage for
// every visitor. A change in the admin takes up to that long to show.
export async function GET() {
  try {
    const banner = await liveBanner();
    return NextResponse.json(
      { banner },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } },
    );
  } catch (err) {
    console.error("banner", err);
    return NextResponse.json({ banner: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
