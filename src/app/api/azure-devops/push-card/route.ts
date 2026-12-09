import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  createAzureWorkItemFromCard,
  fetchAzureBoardMetadata,
  loadAzureSettingsRow,
  resolveEffectivePat,
  updateAzureWorkItemFromQualityMaxCard,
} from "@/lib/azure-devops";
import type { QaBoardCard, QaBoardColumn } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { cardId?: string; force?: boolean };
    if (!body.cardId) {
      return NextResponse.json(
        { ok: false, error: "cardId é obrigatório." },
        { status: 400 }
      );
    }

    const config = await loadAzureSettingsRow();
    const { pat } = resolveEffectivePat(config);

    if (!config.enabled && !body.force) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: "disabled",
      });
    }
    if (!pat) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: "no_token",
      });
    }

    const { data: cardData, error: cardErr } = await supabase
      .from("qa_board_cards")
      .select("*")
      .eq("id", body.cardId)
      .single();
    if (cardErr) throw cardErr;

    const card = cardData as QaBoardCard;

    // REGRA DE SEGURANÇA: nunca altera nem duplica cards originados no Azure DevOps
    if (card.azure_origin === "azure") {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: "azure_origin_protected",
        azure_work_item_id: card.azure_work_item_id,
      });
    }

    const { data: colData } = await supabase
      .from("qa_board_columns")
      .select("*")
      .eq("id", card.column_id)
      .maybeSingle();

    const boardMeta = await fetchAzureBoardMetadata(config, pat);
    const now = new Date().toISOString();

    // Cards criados pelo Quality Max já vinculados: atualiza os dados no Azure DevOps
    if (card.azure_origin === "qualitymax" && card.azure_work_item_id != null) {
      const updated = await updateAzureWorkItemFromQualityMaxCard({
        config,
        pat,
        boardMeta,
        card,
        targetColumn: (colData as QaBoardColumn | null) ?? null,
      });

      const { error: updErr } = await supabase
        .from("qa_board_cards")
        .update({
          azure_state: updated.state,
          azure_board_column: updated.boardColumn,
          azure_rev: updated.rev,
          azure_synced_at: now,
          updated_at: now,
        })
        .eq("id", card.id);
      if (updErr) throw updErr;

      await supabase.from("qa_board_card_history").insert({
        card_id: card.id,
        action: "devops",
        summary: `Atualizado no Azure DevOps (#${updated.id})`,
        developer_id: card.developer_id,
      });

      return NextResponse.json({
        ok: true,
        updated: true,
        azure_work_item_id: updated.id,
        azure_work_item_url: updated.url,
        azure_work_item_type: updated.workItemType,
        azure_state: updated.state,
        azure_board_column: updated.boardColumn,
      });
    }

    if (card.azure_work_item_id != null) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: "already_linked",
        azure_work_item_id: card.azure_work_item_id,
      });
    }

    const created = await createAzureWorkItemFromCard({
      config,
      pat,
      boardMeta,
      card,
      targetColumn: (colData as QaBoardColumn | null) ?? null,
    });

    const { error: updErr } = await supabase
      .from("qa_board_cards")
      .update({
        azure_work_item_id: created.id,
        azure_work_item_url: created.url,
        azure_work_item_type: created.workItemType,
        azure_origin: "qualitymax",
        azure_state: created.state,
        azure_board_column: created.boardColumn,
        azure_rev: created.rev,
        azure_synced_at: now,
      })
      .eq("id", card.id);
    if (updErr) throw updErr;

    await supabase.from("qa_board_card_history").insert({
      card_id: card.id,
      action: "devops",
      summary: `Lançado no Azure DevOps (#${created.id} - ${created.workItemType})`,
      developer_id: card.developer_id,
    });

    return NextResponse.json({
      ok: true,
      azure_work_item_id: created.id,
      azure_work_item_url: created.url,
      azure_work_item_type: created.workItemType,
      azure_state: created.state,
      azure_board_column: created.boardColumn,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao lançar card no Azure DevOps.",
      },
      { status: 500 }
    );
  }
}
