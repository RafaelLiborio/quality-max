import { NextResponse } from "next/server";
import {
  getSessionUserFromRequest,
  serverDb,
  type QaUserRow,
} from "@/lib/auth";
import {
  fetchAzureBoardMetadata,
  loadAzureSettingsRow,
  resolveEffectivePat,
  updateAzureWorkItemFromQualityMaxCard,
} from "@/lib/azure-devops";
import { sendExpoPushToUsers } from "@/lib/expo-push";
import { supabase } from "@/lib/supabase";
import {
  isQaRoleUser,
  type QaBoardCard,
  type QaBoardColumn,
  type QaDeveloper,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function norm(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function findQaQueueColumn(columns: QaBoardColumn[]): QaBoardColumn | null {
  const waiting = columns.find((c) => /aguardando\s*test/i.test(norm(c.title)));
  if (waiting) return waiting;
  const ready = columns.find((c) => /pronto\s*para\s*test/i.test(norm(c.title)));
  if (ready) return ready;
  return (
    columns.find((c) => /\bem\s*test/i.test(norm(c.title))) ?? null
  );
}

async function resolveQaRecipients(card: QaBoardCard): Promise<string[]> {
  const { data: usersData } = await serverDb
    .from("qa_users")
    .select("id, email, full_name, job_title")
    .eq("active", true)
    .eq("approval_status", "approved");

  const users = (usersData ?? []) as Array<
    Pick<QaUserRow, "id" | "email" | "full_name" | "job_title">
  >;
  const qaUsers = users.filter((u) => isQaRoleUser(u));
  const qaEmail = (card.qa_responsible_email || "").trim().toLowerCase();
  const qaName = norm(card.qa_responsible_name);

  const matched = new Set<string>();
  for (const u of qaUsers) {
    if (qaEmail && u.email.trim().toLowerCase() === qaEmail) {
      matched.add(u.id);
    } else if (qaName && norm(u.full_name) === qaName) {
      matched.add(u.id);
    }
  }

  if (matched.size === 0) {
    for (const u of qaUsers) {
      matched.add(u.id);
    }
  }
  return Array.from(matched);
}

async function resolveDevAndQaRecipients(
  card: QaBoardCard,
  excludeUserId: string
): Promise<string[]> {
  const [usersRes, devsRes] = await Promise.all([
    serverDb
      .from("qa_users")
      .select("id, email, full_name, job_title")
      .eq("active", true)
      .eq("approval_status", "approved"),
    card.developer_id
      ? serverDb
          .from("qa_developers")
          .select("id, user_id, email, name")
          .eq("id", card.developer_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const users = (usersRes.data ?? []) as Array<
    Pick<QaUserRow, "id" | "email" | "full_name" | "job_title">
  >;
  const dev = (devsRes.data ?? null) as Pick<
    QaDeveloper,
    "id" | "user_id" | "email" | "name"
  > | null;

  const recipients = new Set<string>();
  if (dev) {
    for (const u of users) {
      if (
        (dev.user_id && u.id === dev.user_id) ||
        (dev.email && u.email.trim().toLowerCase() === dev.email.trim().toLowerCase()) ||
        (dev.name && norm(u.full_name) === norm(dev.name))
      ) {
        recipients.add(u.id);
      }
    }
  }

  const qaIds = await resolveQaRecipients(card);
  for (const qId of qaIds) recipients.add(qId);

  recipients.delete(excludeUserId);
  return Array.from(recipients);
}

async function pushMovedCardToAzureBestEffort(
  card: QaBoardCard,
  targetColumn: QaBoardColumn
): Promise<void> {
  if (card.azure_work_item_id == null) return;
  try {
    const config = await loadAzureSettingsRow();
    const { pat } = resolveEffectivePat(config);
    if (!config.enabled || !pat) return;

    const boardMeta = await fetchAzureBoardMetadata(config, pat);
    const updated = await updateAzureWorkItemFromQualityMaxCard({
      config,
      pat,
      boardMeta,
      card,
      targetColumn,
      mode: "column_only",
    });

    const now = new Date().toISOString();
    await supabase
      .from("qa_board_cards")
      .update({
        azure_state: updated.state,
        azure_board_column: updated.boardColumn,
        azure_rev: updated.rev,
        azure_synced_at: now,
        updated_at: now,
      })
      .eq("id", card.id);
  } catch {
    // Best-effort sync with Azure DevOps
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { id: cardId } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      action?: "send_to_qa" | "move" | "comment";
      target_column_id?: string;
      text?: string;
    };

    const action = body.action;
    if (!action || !["send_to_qa", "move", "comment"].includes(action)) {
      return NextResponse.json(
        { ok: false, error: "Ação inválida." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [cardRes, colsRes] = await Promise.all([
      serverDb.from("qa_board_cards").select("*").eq("id", cardId).maybeSingle(),
      serverDb
        .from("qa_board_columns")
        .select("*")
        .order("position", { ascending: true }),
    ]);

    if (cardRes.error) throw cardRes.error;
    if (colsRes.error) throw colsRes.error;

    const card = cardRes.data as QaBoardCard | null;
    if (!card) {
      return NextResponse.json(
        { ok: false, error: "Card não encontrado." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const columns = (colsRes.data ?? []) as QaBoardColumn[];
    const now = new Date().toISOString();

    if (action === "comment") {
      const text = (body.text || "").trim();
      if (!text) {
        return NextResponse.json(
          { ok: false, error: "Digite um comentário antes de enviar." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const { data: histRow, error: histErr } = await serverDb
        .from("qa_board_card_history")
        .insert({
          card_id: card.id,
          action: "comentario",
          summary: text,
          developer_id: card.developer_id,
          changed_by: sessionUser.full_name,
        })
        .select("*")
        .single();

      if (histErr) throw histErr;

      const recipients = await resolveDevAndQaRecipients(card, sessionUser.id);
      if (recipients.length > 0) {
        const title = `Novo comentário em #${card.code}`;
        const message = `${sessionUser.full_name}: ${text.slice(0, 140)}`;
        await serverDb.from("qa_notifications").insert(
          recipients.map((uid) => ({
            user_id: uid,
            card_id: card.id,
            card_code: card.code,
            card_title: card.title,
            work_item_type: card.work_item_type,
            screen_name: card.screen_name,
            module_name: card.module_name,
            reason: "card_assigned",
            title,
            message,
            actor_name: sessionUser.full_name,
            actor_user_id: sessionUser.id,
          }))
        );
        await sendExpoPushToUsers(recipients, {
          title,
          body: `${card.title} — ${message}`,
          data: { card_id: card.id, card_code: card.code },
        });
      }

      return NextResponse.json(
        { ok: true, history_item: histRow },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const fromCol = columns.find((c) => c.id === card.column_id) ?? null;
    const targetCol =
      action === "send_to_qa"
        ? findQaQueueColumn(columns)
        : columns.find((c) => c.id === body.target_column_id) ?? null;

    if (!targetCol) {
      return NextResponse.json(
        { ok: false, error: "Coluna de destino não encontrada." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (card.column_id === targetCol.id) {
      return NextResponse.json(
        {
          ok: true,
          already_in_column: true,
          column: targetCol,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const { error: updErr } = await serverDb
      .from("qa_board_cards")
      .update({ column_id: targetCol.id, updated_at: now })
      .eq("id", card.id);
    if (updErr) throw updErr;

    await serverDb.from("qa_board_card_history").insert({
      card_id: card.id,
      action: "movido",
      summary:
        action === "send_to_qa"
          ? `Corrigido e enviado para "${targetCol.title}" via app mobile`
          : `Movido para "${targetCol.title}" via app mobile`,
      from_column_title: fromCol?.title ?? null,
      to_column_title: targetCol.title,
      developer_id: card.developer_id,
      changed_by: sessionUser.full_name,
    });

    await pushMovedCardToAzureBestEffort(
      { ...card, column_id: targetCol.id },
      targetCol
    );

    if (action === "send_to_qa") {
      const qaIds = (await resolveQaRecipients(card)).filter(
        (uid) => uid !== sessionUser.id
      );
      if (qaIds.length > 0) {
        const title = `Card #${card.code} enviado para QA`;
        const message = `${sessionUser.full_name} moveu "${card.title}" para ${targetCol.title}`;
        await serverDb.from("qa_notifications").insert(
          qaIds.map((uid) => ({
            user_id: uid,
            card_id: card.id,
            card_code: card.code,
            card_title: card.title,
            work_item_type: card.work_item_type,
            screen_name: card.screen_name,
            module_name: card.module_name,
            reason: "qa_assigned",
            title,
            message,
            actor_name: sessionUser.full_name,
            actor_user_id: sessionUser.id,
          }))
        );
        await sendExpoPushToUsers(qaIds, {
          title,
          body: message,
          data: { card_id: card.id, card_code: card.code },
        });
      }
    }

    return NextResponse.json(
      { ok: true, column: targetCol },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao executar ação no card.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
