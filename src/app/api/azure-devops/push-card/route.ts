import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  createAzureWorkItemFromCard,
  fetchAzureBoardMetadata,
  fetchAzureProjectMembers,
  isAzureWorkItemNotFoundError,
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

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      cardId?: string;
      force?: boolean;
      mode?: "full" | "column_only" | "attachments_only";
    };
    const mode = body.mode ?? "full";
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

    // Qualquer card ou bug já vinculado ao Azure DevOps (originado aqui ou no DevOps) sincroniza alterações/colunas/anexos
    if (card.azure_work_item_id != null) {
      try {
        if (mode === "attachments_only") {
          const { data: localAtts } = await supabase
            .from("qa_board_card_attachments")
            .select("id, file_name, public_url, storage_path")
            .eq("card_id", card.id);
          const attachmentsUploaded =
            localAtts && localAtts.length > 0
              ? await syncLocalAttachmentsToAzureWorkItem({
                  config,
                  pat,
                  workItemId: card.azure_work_item_id,
                  attachments: localAtts as Pick<
                    QaBoardCardAttachment,
                    "id" | "file_name" | "public_url" | "storage_path"
                  >[],
                })
              : 0;

          await supabase
            .from("qa_board_cards")
            .update({ azure_synced_at: now, updated_at: now })
            .eq("id", card.id);

          return NextResponse.json({
            ok: true,
            updated: true,
            attachmentsUploaded,
            azure_work_item_id: card.azure_work_item_id,
            azure_work_item_url: card.azure_work_item_url,
          });
        }

        const updated = await updateAzureWorkItemFromQualityMaxCard({
          config,
          pat,
          boardMeta,
          card,
          targetColumn: (colData as QaBoardColumn | null) ?? null,
          assignedEmail,
          mode,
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
          summary:
            mode === "column_only"
              ? `Coluna atualizada no Azure DevOps (#${updated.id} → ${
                  updated.boardColumn || updated.state
                })`
              : `Atualizado no Azure DevOps (#${updated.id})`,
          developer_id: card.developer_id,
        });

        let attachmentsUploaded = 0;
        if (mode !== "column_only") {
          const { data: localAtts } = await supabase
            .from("qa_board_card_attachments")
            .select("id, file_name, public_url, storage_path")
            .eq("card_id", card.id);
          if (localAtts && localAtts.length > 0) {
            attachmentsUploaded = await syncLocalAttachmentsToAzureWorkItem({
              config,
              pat,
              workItemId: updated.id,
              attachments: localAtts as Pick<
                QaBoardCardAttachment,
                "id" | "file_name" | "public_url" | "storage_path"
              >[],
            }).catch(() => 0);
          }
        }

        return NextResponse.json({
          ok: true,
          updated: true,
          attachmentsUploaded,
          azure_work_item_id: updated.id,
          azure_work_item_url: updated.url,
          azure_work_item_type: updated.workItemType,
          azure_state: updated.state,
          azure_board_column: updated.boardColumn,
        });
      } catch (pushErr) {
        if (isAzureWorkItemNotFoundError(pushErr)) {
          const prevId = card.azure_work_item_id;
          await supabase
            .from("qa_board_cards")
            .update({
              azure_work_item_id: null,
              azure_work_item_url: null,
              azure_state: null,
              azure_board_column: null,
              azure_rev: null,
              azure_origin: "local",
              azure_synced_at: now,
            })
            .eq("id", card.id);

          await supabase.from("qa_board_card_history").insert({
            card_id: card.id,
            action: "devops",
            summary: `Vínculo com Azure DevOps #${prevId} removido automaticamente (item excluído ou inacessível no DevOps)`,
            developer_id: card.developer_id,
          });

          return NextResponse.json({
            ok: true,
            unlinked: true,
            reason: "work_item_deleted",
            previous_azure_work_item_id: prevId,
          });
        }
        throw pushErr;
      }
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
        updated_at: now,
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
