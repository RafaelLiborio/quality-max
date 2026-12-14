import { NextResponse } from "next/server";
import { getSessionUserFromRequest, toPublicUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await getSessionUserFromRequest(req);
    if (!user) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { authenticated: true, user: toPublicUser(user) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        authenticated: false,
        user: null,
        error:
          err instanceof Error ? err.message : "Erro ao verificar sessão.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
