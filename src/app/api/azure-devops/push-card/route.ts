import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  createAzureWorkItemFromCard,
  fetchAzureBoardMetadata,
  fetchAzureProjectMembers,
  loadAzureSettingsRow,
  resolveEffectivePat,
  syncLocalAttachmentsToAzureWorkItem,
  updateAzureWorkItemFromQualityMaxCard,
} from "@/lib/azure-devops";
import type {
  QaBoardCard,
  QaBoardCardAttachment,
  QaBoardColumn,
  QaDeveloper,
} from "@/lib/types";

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

    // Resolve o card pai no Azure DevOps caso seja um Bug filho
    let parentAzureWorkItemId = card.azure_parent_work_item_id ?? null;
    if (card.parent_card_id && parentAzureWorkItemId == null) {
      const { data: parentRow } = await supabase
        .from("qa_board_cards")
        .select("azure_work_item_id")
        .eq("id", card.parent_card_id)
        .maybeSingle();
      if (parentRow?.azure_work_item_id != null) {
        parentAzureWorkItemId = Number(parentRow.azure_work_item_id);
        await supabase
          .from("qa_board_cards")
          .update({ azure_parent_work_item_id: parentAzureWorkItemId })
          .eq("id", card.id);
      }
    }

    // Resolve e-mail do Dev responsável (best-effort) para System.AssignedTo
    let assignedEmail: string | null = null;
    if (card.developer_id) {
      const { data: devRow } = await supabase
        .from("qa_developers")
        .select("*")
        .eq("id", card.developer_id)
        .maybeSingle();
      const dev = devRow as QaDeveloper | null;
      if (dev?.email?.trim()) {
        assignedEmail = dev.email.trim();
      } else if (dev?.name) {
        try {
          const members = await fetchAzureProjectMembers(config, pat);
          const normDev = dev.name
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
          const matched = members.find((m) =>
            m.displayName
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .toLowerCase()
              .includes(normDev)
          );
          if (matched?.uniqueName) assignedEmail = matched.uniqueName;
        } catch {
          // best-effort
        }
      }
    }

    // Cards criados pelo Quality Max já vinculados: atualiza os dados no Azure DevOps
    if (card.azure_origin === "qualitymax" && card.azure_work_item_id != null) {
      const updated = await updateAzureWorkItemFromQualityMaxCard({
        config,
        pat,
        boardMeta,
        card,
        targetColumn: (colData as QaBoardColumn | null) ?? null,
        assignedEmail,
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

      const { data: localAtts } = await supabase
        .from("qa_board_card_attachments")
        .select("id, file_name, public_url, storage_path")
        .eq("card_id", card.id);
      if (localAtts && localAtts.length > 0) {
        await syncLocalAttachmentsToAzureWorkItem({
          config,
          pat,
          workItemId: updated.id,
          attachments: localAtts as Pick<
            QaBoardCardAttachment,
            "id" | "file_name" | "public_url" | "storage_path"
          >[],
        }).catch(() => 0);
      }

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
      parentAzureWorkItemId,
      assignedEmail,
    });

    const { error: updErr } = await supabase
      .from("qa_board_cards")
      .update({
        azure_work_item_id: created.id,
        azure_work_item_url: created.url,
        azure_work_item_type: created.workItemType,
        azure_origin: "qualitymax",
        azure_parent_work_item_id: parentAzureWorkItemId,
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
      summary: parentAzureWorkItemId
        ? `Bug lançado no Azure DevOps (#${created.id}) vinculado ao card pai #${parentAzureWorkItemId}`
        : `Lançado no Azure DevOps (#${created.id} - ${created.workItemType})`,
      developer_id: card.developer_id,
    });

    const { data: localAtts } = await supabase
      .from("qa_board_card_attachments")
      .select("id, file_name, public_url, storage_path")
      .eq("card_id", card.id);
    if (localAtts && localAtts.length > 0) {
      await syncLocalAttachmentsToAzureWorkItem({
        config,
        pat,
        workItemId: created.id,
        attachments: localAtts as Pick<
          QaBoardCardAttachment,
          "id" | "file_name" | "public_url" | "storage_path"
        >[],
      }).catch(() => 0);
    }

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
