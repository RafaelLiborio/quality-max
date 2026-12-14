import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import {
  loadTeamsSettingsRowForUser,
  normalizeDeliveryMode,
  normalizePayloadMode,
  teamsDb,
  toLockedTeamsSettingsSummary,
  toPublicTeamsSettings,
  validateTeamsChannelEmail,
  validateTeamsWebhookUrl,
} from "@/lib/teams";
import { isTeamsAdminRequestForUser } from "@/lib/teams-auth";
import { validateTeamsChannelLink } from "@/lib/teams-links";
import type { QaTeamsDeliveryMode, QaTeamsPayloadMode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const row = await loadTeamsSettingsRowForUser(sessionUser);
    const allowEnvFallback = Boolean(sessionUser.use_legacy_teams_env);
    const payload = isTeamsAdminRequestForUser(req, sessionUser.id)
      ? toPublicTeamsSettings(row, allowEnvFallback)
      : toLockedTeamsSettingsSummary(row, allowEnvFallback);
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao carregar configurações do Microsoft Teams.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(req: Request) {
  const sessionUser = await getSessionUserFromRequest(req);
  if (!sessionUser) {
    return NextResponse.json(
      { error: "Não autenticado." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!isTeamsAdminRequestForUser(req, sessionUser.id)) {
    return NextResponse.json(
      {
        error:
          "Acesso bloqueado. Informe a senha de segurança do seu botão Teams.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await req.json()) as {
      enabled?: boolean;
      delivery_mode?: QaTeamsDeliveryMode;
      team_name?: string;
      channel_name?: string;
      channel_link?: string;
      channel_email?: string;
      smtp_host?: string;
      smtp_port?: number;
      smtp_secure?: boolean;
      smtp_user?: string;
      smtp_pass?: string;
      clear_smtp_pass?: boolean;
      smtp_from?: string;
      webhook_url?: string;
      clear_webhook?: boolean;
      payload_mode?: QaTeamsPayloadMode;
      app_base_url?: string;
      notify_on_card_create?: boolean;
      notify_on_bug_create?: boolean;
    };

    const existing = await loadTeamsSettingsRowForUser(sessionUser);
    const allowEnvFallback = Boolean(sessionUser.use_legacy_teams_env);
    const now = new Date().toISOString();

    let nextChannelLink = existing.channel_link || "";
    if (body.channel_link !== undefined) {
      const linkCheck = validateTeamsChannelLink(body.channel_link);
      if (!linkCheck.ok) {
        return NextResponse.json({ error: linkCheck.error }, { status: 400 });
      }
      nextChannelLink = linkCheck.normalized;
    }

    let nextChannelEmail = existing.channel_email || "";
    if (body.channel_email !== undefined) {
      const trimmedEmail = body.channel_email.trim();
      if (!trimmedEmail) {
        nextChannelEmail = "";
      } else {
        const emailCheck = validateTeamsChannelEmail(trimmedEmail);
        if (!emailCheck.ok) {
          return NextResponse.json(
            { error: emailCheck.error },
            { status: 400 }
          );
        }
        nextChannelEmail = emailCheck.normalized;
      }
    }

    let nextSmtpPass = existing.smtp_pass || "";
    if (body.clear_smtp_pass) {
      nextSmtpPass = "";
    } else if (body.smtp_pass && body.smtp_pass.trim().length > 0) {
      nextSmtpPass = body.smtp_pass.trim();
    }

    const nextSmtpPort =
      body.smtp_port !== undefined && Number(body.smtp_port) > 0
        ? Number(body.smtp_port)
        : Number(existing.smtp_port) || 587;

    let nextWebhook = existing.webhook_url;
    if (body.clear_webhook) {
      nextWebhook = "";
    } else if (body.webhook_url && body.webhook_url.trim().length > 0) {
      const check = validateTeamsWebhookUrl(body.webhook_url);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      nextWebhook = check.normalized;
    }

    const nextAppBaseUrl = (
      body.app_base_url ??
      existing.app_base_url ??
      "https://quality-max.vercel.app"
    )
      .trim()
      .replace(/\/+$/, "");

    const { data, error } = await teamsDb
      .from("qa_teams_settings")
      .update({
        enabled: body.enabled ?? existing.enabled,
        delivery_mode: normalizeDeliveryMode(
          body.delivery_mode ?? existing.delivery_mode
        ),
        team_name: (body.team_name ?? existing.team_name).trim() || "GerenteMax Geral",
        channel_name: (body.channel_name ?? existing.channel_name).trim() || "Cards",
        channel_link: nextChannelLink,
        channel_email: nextChannelEmail,
        smtp_host: (body.smtp_host ?? existing.smtp_host ?? "").trim(),
        smtp_port: nextSmtpPort,
        smtp_secure: body.smtp_secure ?? existing.smtp_secure ?? false,
        smtp_user: (body.smtp_user ?? existing.smtp_user ?? "").trim(),
        smtp_pass: nextSmtpPass,
        smtp_from: (body.smtp_from ?? existing.smtp_from ?? "").trim(),
        webhook_url: nextWebhook,
        payload_mode: normalizePayloadMode(
          body.payload_mode ?? existing.payload_mode
        ),
        app_base_url: nextAppBaseUrl || "https://quality-max.vercel.app",
        notify_on_card_create:
          body.notify_on_card_create ?? existing.notify_on_card_create,
        notify_on_bug_create:
          body.notify_on_bug_create ?? existing.notify_on_bug_create,
        updated_at: now,
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (error) throw error;

    return NextResponse.json(
      toPublicTeamsSettings(data as typeof existing, allowEnvFallback),
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao salvar configurações do Microsoft Teams.",
      },
      { status: 500 }
    );
  }
}
