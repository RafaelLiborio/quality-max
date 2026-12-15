import { NextResponse } from "next/server";
import { getSessionUserFromRequest, serverDb } from "@/lib/auth";
import { isFcmConfigured, sendExpoPushToUsers } from "@/lib/expo-push";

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

    const { count, error } = await serverDb
      .from("qa_user_push_tokens")
      .select("id", { count: "exact", head: true })
      .eq("user_id", sessionUser.id);

    if (error) throw error;

    const { sent } = await sendExpoPushToUsers([sessionUser.id], {
      title: "Quality Max Dev • Teste",
      body: "Push instantâneo funcionando neste aparelho!",
      data: { test: "1" },
    });

    return NextResponse.json(
      {
        ok: true,
        tokens_count: count ?? 0,
        sent,
        fcm_configured: isFcmConfigured(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao enviar notificação de teste.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
