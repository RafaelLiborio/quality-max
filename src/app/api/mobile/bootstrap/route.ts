import { NextResponse } from "next/server";
import {
  getSessionUserFromRequest,
  serverDb,
  toPublicUser,
} from "@/lib/auth";
import type {
  QaBoardCard,
  QaBoardCardAttachment,
  QaBoardCardHistory,
  QaBoardColumn,
  QaDeveloper,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function norm(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export async function GET(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [colsRes, cardsRes, attsRes, histRes, devsRes, unreadRes] =
      await Promise.all([
        serverDb
          .from("qa_board_columns")
          .select("*")
          .order("position", { ascending: true }),
        serverDb
          .from("qa_board_cards")
          .select("*")
          .order("position", { ascending: true })
          .order("created_at", { ascending: false }),
        serverDb
          .from("qa_board_card_attachments")
          .select("*")
          .order("created_at", { ascending: true }),
        serverDb
          .from("qa_board_card_history")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(600),
        serverDb.from("qa_developers").select("*").order("name", { ascending: true }),
        serverDb
          .from("qa_notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", sessionUser.id)
          .is("read_at", null),
      ]);

    if (colsRes.error) throw colsRes.error;
    if (cardsRes.error) throw cardsRes.error;
    if (attsRes.error) throw attsRes.error;
    if (histRes.error) throw histRes.error;
    if (devsRes.error) throw devsRes.error;
    if (unreadRes.error) throw unreadRes.error;

    const attsByCard = new Map<string, QaBoardCardAttachment[]>();
    for (const att of (attsRes.data ?? []) as QaBoardCardAttachment[]) {
      const arr = attsByCard.get(att.card_id) ?? [];
      arr.push(att);
      attsByCard.set(att.card_id, arr);
    }

    const histByCard = new Map<string, QaBoardCardHistory[]>();
    for (const h of (histRes.data ?? []) as QaBoardCardHistory[]) {
      const arr = histByCard.get(h.card_id) ?? [];
      arr.push(h);
      histByCard.set(h.card_id, arr);
    }

    const rawCards = (cardsRes.data ?? []) as QaBoardCard[];
    const childBugSummaries = new Map<
      string,
      Array<{
        id: string;
        code: number;
        title: string;
        column_id: string;
        severity?: string | null;
        azure_work_item_id?: number | null;
      }>
    >();

    for (const c of rawCards) {
      if (c.parent_card_id) {
        const list = childBugSummaries.get(c.parent_card_id) ?? [];
        list.push({
          id: c.id,
          code: c.code,
          title: c.title,
          column_id: c.column_id,
          severity: c.severity ?? null,
          azure_work_item_id: c.azure_work_item_id ?? null,
        });
        childBugSummaries.set(c.parent_card_id, list);
      }
    }

    const cards = rawCards.map((c) => ({
      ...c,
      attachments: attsByCard.get(c.id) ?? [],
      history: histByCard.get(c.id) ?? [],
      child_bugs: childBugSummaries.get(c.id) ?? [],
    }));

    const developers = (devsRes.data ?? []) as QaDeveloper[];
    const userEmail = sessionUser.email.trim().toLowerCase();
    const userNormName = norm(sessionUser.full_name);

    const linkedDeveloperIds = developers
      .filter(
        (d) =>
          (d.user_id && d.user_id === sessionUser.id) ||
          (d.email && d.email.trim().toLowerCase() === userEmail) ||
          (userNormName && norm(d.name) === userNormName)
      )
      .map((d) => d.id);

    return NextResponse.json(
      {
        ok: true,
        user: toPublicUser(sessionUser),
        linked_developer_ids: linkedDeveloperIds,
        columns: (colsRes.data ?? []) as QaBoardColumn[],
        cards,
        developers,
        unread_notifications: unreadRes.count ?? 0,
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
            : "Erro ao carregar dados mobile.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
