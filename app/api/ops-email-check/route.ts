import { NextResponse } from "next/server";
import { mediaPasswordMatches } from "@/lib/media";

export const dynamic = "force-dynamic";

// TEMPORARY: can production send email? Uses Resend's own test inbox, so no
// real person is emailed. Returns statuses only, never the key.
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  if (!mediaPasswordMatches(body?.password)) {
    return NextResponse.json({ error: "No." }, { status: 401 });
  }
  const key = process.env.RESEND_API_KEY || process.env.RESEND_API;
  if (!key) return NextResponse.json({ configured: false });

  const from =
    process.env.EMAIL_FROM ||
    "Intelligent Embodiment <notifications@intelligentembodiment.com>";
  const call = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`https://api.resend.com${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };

  const domains = await call("/domains");
  const send = await call("/emails", {
    method: "POST",
    body: JSON.stringify({
      from,
      to: ["delivered@resend.dev"],
      subject: "Website email check",
      text: "Automated check.",
    }),
  });
  return NextResponse.json({
    configured: true,
    from: from.replace(/^.*</, "").replace(/>$/, ""),
    ownerEmailSet: Boolean(process.env.OWNER_EMAIL),
    domains: {
      status: domains.status,
      list: (domains.data?.data || []).map((d: any) => ({ name: d.name, status: d.status })),
      message: domains.data?.message,
    },
    send: { status: send.status, accepted: Boolean(send.data?.id), message: send.data?.message },
  });
}
