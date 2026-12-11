import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  loadTeamsSettingsRow,
  normalizeDeliveryMode,
  normalizePayloadMode,
  toPublicTeamsSettings,
  validateTeamsWebhookUrl,
} from "@/lib/teams";
import { validateTeamsChannelLink } from "@/lib/teams-links";
import type { QaTeamsDeliveryMode, QaTeamsPayloadMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const row = await loadTeamsSettingsRow();
    return NextResponse.json(toPublicTeamsSettings(row));
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao carregar configurações do Microsoft Teams.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      enabled?: boolean;
      delivery_mode?: QaTeamsDeliveryMode;
      team_name?: string;
      channel_name?: string;
      channel_link?: string;
      webhook_url?: string;
      clear_webhook?: boolean;
      payload_mode?: QaTeamsPayloadMode;
      app_base_url?: string;
      notify_on_card_create?: boolean;
      notify_on_bug_create?: boolean;
    };

    const existing = await loadTeamsSettingsRow();
    const now = new Date().toISOString();

    let nextChannelLink = existing.channel_link || "";
    if (body.channel_link !== undefined) {
      const linkCheck = validateTeamsChannelLink(body.channel_link);
      if (!linkCheck.ok) {
        return NextResponse.json({ error: linkCheck.error }, { status: 400 });
      }
      nextChannelLink = linkCheck.normalized;
    }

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

    const { data, error } = await supabase
      .from("qa_teams_settings")
      .update({
        enabled: body.enabled ?? existing.enabled,
        delivery_mode: normalizeDeliveryMode(
          body.delivery_mode ?? existing.delivery_mode
        ),
        team_name: (body.team_name ?? existing.team_name).trim() || "GerenteMax Geral",
        channel_name: (body.channel_name ?? existing.channel_name).trim() || "Cards",
        channel_link: nextChannelLink,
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
      .eq("id", "default")
      .select("*")
      .single();

    if (error) throw error;

    return NextResponse.json(
      toPublicTeamsSettings(data as typeof existing)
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
