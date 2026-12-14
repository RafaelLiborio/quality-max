import { NextResponse } from "next/server";
import { buildClearAuthSessionCookieHeader } from "@/lib/auth";
import { buildClearTeamsSessionCookieHeader } from "@/lib/teams-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const res = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.headers.append("Set-Cookie", buildClearAuthSessionCookieHeader(req));
  res.headers.append("Set-Cookie", buildClearTeamsSessionCookieHeader(req));
  return res;
}
