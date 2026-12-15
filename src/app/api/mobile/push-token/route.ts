import { NextResponse } from "next/server";
import { getSessionUserFromRequest, serverDb } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      expo_push_token?: unknown;
      platform?: unknown;
      device_name?: unknown;
    };

    const token =
      typeof body.expo_push_token === "string"
        ? body.expo_push_token.trim()
        : "";
    if (!token || token.length < 10) {
      return NextResponse.json(
        { ok: false, error: "expo_push_token inválido." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rawPlatform =
      typeof body.platform === "string"
        ? body.platform.trim().toLowerCase()
        : "android";
    const platform =
      rawPlatform === "ios" || rawPlatform === "web" ? rawPlatform : "android";
    const deviceName =
      typeof body.device_name === "string"
        ? body.device_name.trim().slice(0, 120)
        : "";

    const now = new Date().toISOString();
    const { error } = await serverDb
      .from("qa_user_push_tokens")
      .upsert(
        {
          user_id: sessionUser.id,
          expo_push_token: token,
          platform,
          device_name: deviceName,
          updated_at: now,
        },
        { onConflict: "user_id,expo_push_token" }
      );

    if (error) throw error;

    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao registrar token de notificação.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const url = new URL(req.url);
    let token = (url.searchParams.get("token") || "").trim();
    if (!token) {
      const body = (await req.json().catch(() => ({}))) as {
        expo_push_token?: unknown;
      };
      if (typeof body.expo_push_token === "string") {
        token = body.expo_push_token.trim();
      }
    }

    let query = serverDb
      .from("qa_user_push_tokens")
      .delete()
      .eq("user_id", sessionUser.id);
    if (token) {
      query = query.eq("expo_push_token", token);
    }

    const { error } = await query;
    if (error) throw error;

    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao remover token de notificação.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
