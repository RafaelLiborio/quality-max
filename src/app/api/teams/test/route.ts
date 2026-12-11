import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  buildTeamsCardLinks,
  buildTeamsWebhookPayload,
  loadTeamsSettingsRow,
  normalizePayloadMode,
  resolveEffectiveTeamsWebhook,
  sendTeamsWebhook,
  validateTeamsWebhookUrl,
} from "@/lib/teams";
import type { QaTeamsPayloadMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      webhook_url?: string;
      channel_name?: string;
      payload_mode?: QaTeamsPayloadMode;
      app_base_url?: string;
    };

    const existing = await loadTeamsSettingsRow();
    const { webhookUrl: savedWebhook } = resolveEffectiveTeamsWebhook(existing);
    const candidateWebhook = body.webhook_url?.trim() || savedWebhook;

    if (!candidateWebhook) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Informe a URL do Webhook do Microsoft Teams Workflows ou Power Automate para testar.",
        },
        { status: 400 }
      );
    }

    const urlCheck = validateTeamsWebhookUrl(candidateWebhook);
    if (!urlCheck.ok) {
      return NextResponse.json(
        { ok: false, error: urlCheck.error },
        { status: 400 }
      );
    }

    const { data: azureRow } = await supabase
      .from("qa_azure_devops_settings")
      .select("organization, project, team, board_name")
      .eq("id", "default")
      .maybeSingle();

    const links = buildTeamsCardLinks({
      card: {
        id: "teste-integracao",
        code: 4647,
        title: "[TESTE] Integração Quality Max ↔ Microsoft Teams",
        work_item_type: "tarefa",
        azure_work_item_id: 4647,
        azure_work_item_url: null,
      },
      azureSettings: azureRow ?? null,
      appBaseUrl: body.app_base_url || existing.app_base_url,
    });

    const payload = buildTeamsWebhookPayload({
      ...links,
      payloadMode: normalizePayloadMode(
        body.payload_mode || existing.payload_mode
      ),
    });

    const now = new Date().toISOString();

    try {
      await sendTeamsWebhook(urlCheck.normalized, payload);

      await supabase
        .from("qa_teams_settings")
        .update({
          last_sent_at: now,
          last_status: "ok",
          last_error: null,
          updated_at: now,
        })
        .eq("id", "default");

      return NextResponse.json({
        ok: true,
        channelName: (body.channel_name || existing.channel_name || "Cards").trim(),
      });
    } catch (sendErr) {
      const msg =
        sendErr instanceof Error
          ? sendErr.message
          : "Erro ao enviar mensagem de teste ao Microsoft Teams.";
      await supabase
        .from("qa_teams_settings")
        .update({
          last_status: "error",
          last_error: msg,
          updated_at: now,
        })
        .eq("id", "default");
      return NextResponse.json({ ok: false, error: msg }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao testar integração com Microsoft Teams.",
      },
      { status: 500 }
    );
  }
}
