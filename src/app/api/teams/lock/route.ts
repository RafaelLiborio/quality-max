import { NextResponse } from "next/server";
import { buildClearTeamsSessionCookieHeader } from "@/lib/teams-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const res = NextResponse.json(
    { ok: true, locked: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.headers.set("Set-Cookie", buildClearTeamsSessionCookieHeader(req));
  return res;
}
