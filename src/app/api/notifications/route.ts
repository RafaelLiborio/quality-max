import { NextResponse } from "next/server";
import { getSessionUserFromRequest, serverDb } from "@/lib/auth";
import type { QaNotification } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [listRes, unreadRes] = await Promise.all([
      serverDb
        .from("qa_notifications")
        .select("*")
        .eq("user_id", sessionUser.id)
        .order("created_at", { ascending: false })
        .limit(40),
      serverDb
        .from("qa_notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", sessionUser.id)
        .is("read_at", null),
    ]);

    if (listRes.error) throw listRes.error;
    if (unreadRes.error) throw unreadRes.error;

    return NextResponse.json(
      {
        ok: true,
        notifications: (listRes.data ?? []) as QaNotification[],
        unread_count: unreadRes.count ?? 0,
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
            : "Erro ao carregar notificações.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      id?: string;
      mark_all_read?: boolean;
    };

    const now = new Date().toISOString();
    if (body.mark_all_read) {
      const { error } = await serverDb
        .from("qa_notifications")
        .update({ read_at: now })
        .eq("user_id", sessionUser.id)
        .is("read_at", null);
      if (error) throw error;
    } else if (typeof body.id === "string" && body.id.trim()) {
      const { error } = await serverDb
        .from("qa_notifications")
        .update({ read_at: now })
        .eq("id", body.id.trim())
        .eq("user_id", sessionUser.id);
      if (error) throw error;
    } else {
      return NextResponse.json(
        { ok: false, error: "Informe id ou mark_all_read." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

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
            : "Erro ao atualizar notificação.",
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
    const id = (url.searchParams.get("id") || "").trim();

    if (id) {
      const { error } = await serverDb
        .from("qa_notifications")
        .delete()
        .eq("id", id)
        .eq("user_id", sessionUser.id);
      if (error) throw error;
    } else {
      const { error } = await serverDb
        .from("qa_notifications")
        .delete()
        .eq("user_id", sessionUser.id)
        .not("read_at", "is", null);
      if (error) throw error;
    }

    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Erro ao remover notificações.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
