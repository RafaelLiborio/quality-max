import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import {
  buildTeamsCardLinks,
  buildTeamsWebhookPayload,
  loadTeamsSettingsRowForUser,
  normalizeDeliveryMode,
  normalizePayloadMode,
  resolveEffectiveSmtpConfig,
  resolveEffectiveTeamsWebhook,
  sendTeamsChannelEmail,
  sendTeamsWebhook,
  teamsDb,
  validateTeamsChannelEmail,
  validateTeamsWebhookUrl,
} from "@/lib/teams";
import { isTeamsAdminRequestForUser } from "@/lib/teams-auth";
import type { QaTeamsDeliveryMode, QaTeamsPayloadMode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sessionUser = await getSessionUserFromRequest(req);
  if (!sessionUser) {
    return NextResponse.json(
      { ok: false, error: "Não autenticado." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!isTeamsAdminRequestForUser(req, sessionUser.id)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Acesso bloqueado. Informe a senha de segurança do seu botão Teams.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      delivery_mode?: QaTeamsDeliveryMode;
      channel_name?: string;
      channel_email?: string;
      smtp_host?: string;
      smtp_port?: number;
      smtp_secure?: boolean;
      smtp_user?: string;
      smtp_pass?: string;
      smtp_from?: string;
      webhook_url?: string;
      payload_mode?: QaTeamsPayloadMode;
      app_base_url?: string;
    };

    const existing = await loadTeamsSettingsRowForUser(sessionUser);
    const allowEnvFallback = Boolean(sessionUser.use_legacy_teams_env);
    const effectiveMode = normalizeDeliveryMode(
      body.delivery_mode || existing.delivery_mode
    );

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

    const now = new Date().toISOString();
    const resolvedChannelName = (
      body.channel_name ||
      existing.channel_name ||
      "Cards"
    ).trim();

    if (effectiveMode === "email") {
      const savedSmtp = resolveEffectiveSmtpConfig(existing, allowEnvFallback);
      const candidateEmail =
        body.channel_email?.trim() || savedSmtp.channelEmail;
      const candidateHost = body.smtp_host?.trim() || savedSmtp.smtpHost;
      const candidatePort =
        body.smtp_port !== undefined && Number(body.smtp_port) > 0
          ? Number(body.smtp_port)
          : savedSmtp.smtpPort;
      const candidateSecure =
        body.smtp_secure !== undefined
          ? Boolean(body.smtp_secure)
          : savedSmtp.smtpSecure;
      const candidateUser = body.smtp_user?.trim() || savedSmtp.smtpUser;
      const candidatePass = body.smtp_pass?.trim() || savedSmtp.smtpPass;
      const candidateFrom = body.smtp_from?.trim() || savedSmtp.smtpFrom;

      const emailCheck = validateTeamsChannelEmail(candidateEmail);
      if (!emailCheck.ok) {
        return NextResponse.json(
          { ok: false, error: emailCheck.error },
          { status: 400 }
        );
      }

      try {
        await sendTeamsChannelEmail({
          smtpHost: candidateHost,
          smtpPort: candidatePort,
          smtpSecure: candidateSecure,
          smtpUser: candidateUser,
          smtpPass: candidatePass,
          smtpFrom: candidateFrom,
          toEmail: emailCheck.normalized,
          subject: links.subject,
          devopsUrl: links.devopsUrl,
          qualityMaxUrl: links.qualityMaxUrl,
        });

        await teamsDb
          .from("qa_teams_settings")
          .update({
            last_sent_at: now,
            last_status: "ok",
            last_error: null,
            updated_at: now,
          })
          .eq("id", existing.id);

        return NextResponse.json({
          ok: true,
          mode: "email",
          channelName: resolvedChannelName,
          channelEmail: emailCheck.normalized,
        });
      } catch (emailErr) {
        const msg =
          emailErr instanceof Error
            ? emailErr.message
            : "Erro ao enviar e-mail de teste ao Microsoft Teams.";
        await teamsDb
          .from("qa_teams_settings")
          .update({
            last_status: "error",
            last_error: msg,
            updated_at: now,
          })
          .eq("id", existing.id);
        return NextResponse.json({ ok: false, error: msg }, { status: 400 });
      }
    }

    const { webhookUrl: savedWebhook } = resolveEffectiveTeamsWebhook(
      existing,
      allowEnvFallback
    );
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

    const payload = buildTeamsWebhookPayload({
      ...links,
      payloadMode: normalizePayloadMode(
        body.payload_mode || existing.payload_mode
      ),
    });

    try {
      await sendTeamsWebhook(urlCheck.normalized, payload);

      await teamsDb
        .from("qa_teams_settings")
        .update({
          last_sent_at: now,
          last_status: "ok",
          last_error: null,
          updated_at: now,
        })
        .eq("id", existing.id);

      return NextResponse.json({
        ok: true,
        mode: "webhook",
        channelName: resolvedChannelName,
      });
    } catch (sendErr) {
      const msg =
        sendErr instanceof Error
          ? sendErr.message
          : "Erro ao enviar mensagem de teste ao Microsoft Teams.";
      await teamsDb
        .from("qa_teams_settings")
        .update({
          last_status: "error",
          last_error: msg,
          updated_at: now,
        })
        .eq("id", existing.id);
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
