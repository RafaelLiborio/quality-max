import { supabase } from "./supabase";
import type {
  QaBoardCard,
  QaTeamsDeliveryMode,
  QaTeamsPayloadMode,
  QaTeamsSettingsPublic,
} from "./types";

export interface QaTeamsSettingsRow {
  id: string;
  enabled: boolean;
  delivery_mode: QaTeamsDeliveryMode;
  team_name: string;
  channel_name: string;
  channel_link: string;
  webhook_url: string;
  payload_mode: QaTeamsPayloadMode;
  app_base_url: string;
  notify_on_card_create: boolean;
  notify_on_bug_create: boolean;
  last_sent_at: string | null;
  last_status: string | null;
  last_error: string | null;
  updated_at: string;
}

interface AzureSettingsPartial {
  organization?: string | null;
  project?: string | null;
  team?: string | null;
  board_name?: string | null;
}

const DEFAULT_APP_BASE_URL = "https://quality-max.vercel.app";

const ALLOWED_TEAMS_WEBHOOK_SUFFIXES = [
  ".webhook.office.com",
  ".logic.azure.com",
  ".powerplatform.com",
  ".api.powerplatform.com",
  ".flow.microsoft.com",
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function normalizeDeliveryMode(
  raw?: string | null
): QaTeamsDeliveryMode {
  return raw === "webhook" ? "webhook" : "desktop";
}

export function normalizePayloadMode(raw?: string | null): QaTeamsPayloadMode {
  if (raw === "adaptive_card" || raw === "power_automate" || raw === "unified") {
    return raw;
  }
  return "unified";
}

export function validateTeamsWebhookUrl(rawUrl: string): {
  ok: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { ok: false, normalized: "", error: "URL do webhook não informada." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      normalized: "",
      error: "URL do webhook inválida. Informe uma URL HTTPS completa do Teams Workflows ou Power Automate.",
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      normalized: "",
      error: "A URL do webhook do Teams deve utilizar protocolo HTTPS.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  const allowed = ALLOWED_TEAMS_WEBHOOK_SUFFIXES.some(
    (suffix) => host.endsWith(suffix) && host.length > suffix.length
  );

  if (!allowed) {
    return {
      ok: false,
      normalized: "",
      error:
        "Domínio não reconhecido para Microsoft Teams. Utilize a URL gerada pelo Teams Workflows ou Power Automate (*.logic.azure.com, *.powerplatform.com, *.webhook.office.com ou *.flow.microsoft.com).",
    };
  }

  return { ok: true, normalized: parsed.toString() };
}

export function resolveEffectiveTeamsWebhook(row: QaTeamsSettingsRow): {
  webhookUrl: string;
  source: "db" | "env" | "none";
} {
  if (row.webhook_url && row.webhook_url.trim().length > 0) {
    return { webhookUrl: row.webhook_url.trim(), source: "db" };
  }
  const envUrl = (process.env.TEAMS_WEBHOOK_URL || "").trim();
  if (envUrl.length > 0) {
    return { webhookUrl: envUrl, source: "env" };
  }
  return { webhookUrl: "", source: "none" };
}

export function maskWebhookUrl(rawUrl: string): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const tail =
      trimmed.length > 12 ? trimmed.slice(-6) : trimmed.slice(-3);
    return `https://${parsed.hostname}/...${tail}`;
  } catch {
    if (trimmed.length <= 12) return "••••••••";
    return `${trimmed.slice(0, 8)}...${trimmed.slice(-4)}`;
  }
}

export function toPublicTeamsSettings(
  row: QaTeamsSettingsRow
): QaTeamsSettingsPublic {
  const { webhookUrl, source } = resolveEffectiveTeamsWebhook(row);
  return {
    id: row.id,
    enabled: Boolean(row.enabled),
    delivery_mode: normalizeDeliveryMode(row.delivery_mode),
    team_name: row.team_name || "GerenteMax Geral",
    channel_name: row.channel_name || "Cards",
    channel_link: (row.channel_link || "").trim(),
    payload_mode: normalizePayloadMode(row.payload_mode),
    app_base_url: (row.app_base_url || DEFAULT_APP_BASE_URL)
      .trim()
      .replace(/\/+$/, ""),
    notify_on_card_create: row.notify_on_card_create ?? true,
    notify_on_bug_create: row.notify_on_bug_create ?? true,
    has_webhook: webhookUrl.length > 0,
    webhook_masked: webhookUrl ? maskWebhookUrl(webhookUrl) : "",
    webhook_source: source,
    last_sent_at: row.last_sent_at ?? null,
    last_status: row.last_status ?? null,
    last_error: row.last_error ?? null,
    updated_at: row.updated_at,
  };
}

export async function loadTeamsSettingsRow(): Promise<QaTeamsSettingsRow> {
  const { data, error } = await supabase
    .from("qa_teams_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();
  if (error) throw error;

  if (data) return data as QaTeamsSettingsRow;

  const { data: created, error: insertErr } = await supabase
    .from("qa_teams_settings")
    .insert({ id: "default" })
    .select("*")
    .single();
  if (insertErr) throw insertErr;
  return created as QaTeamsSettingsRow;
}

export function buildTeamsCardLinks(params: {
  card: Pick<
    QaBoardCard,
    "id" | "code" | "title" | "work_item_type" | "azure_work_item_id" | "azure_work_item_url"
  >;
  azureSettings?: AzureSettingsPartial | null;
  appBaseUrl?: string | null;
}): {
  devopsNumber: string;
  title: string;
  subject: string;
  devopsUrl: string;
  qualityMaxUrl: string;
  workItemType: string;
} {
  const { card, azureSettings, appBaseUrl } = params;
  const cleanBase = (
    appBaseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    DEFAULT_APP_BASE_URL
  )
    .trim()
    .replace(/\/+$/, "");

  const org = (azureSettings?.organization || "").trim();
  const project = (azureSettings?.project || "").trim();
  const team = (azureSettings?.team || "").trim();
  const boardName = (azureSettings?.board_name || "").trim();

  let devopsUrl = "";
  if (card.azure_work_item_id != null) {
    if (org && project && team && boardName) {
      devopsUrl = `https://dev.azure.com/${encodeURIComponent(
        org
      )}/${encodeURIComponent(project)}/_boards/board/t/${encodeURIComponent(
        team
      )}/${encodeURIComponent(boardName)}?workitem=${card.azure_work_item_id}`;
    } else if (card.azure_work_item_url) {
      devopsUrl = card.azure_work_item_url;
    }
  }

  const qualityMaxUrl = `${cleanBase}/boards?card=${encodeURIComponent(card.id)}`;
  const devopsNumber =
    card.azure_work_item_id != null
      ? String(card.azure_work_item_id)
      : `#${card.code}`;
  const cleanTitle = (card.title || "").trim();
  const subject = `${devopsNumber} - ${cleanTitle}`;

  return {
    devopsNumber,
    title: cleanTitle,
    subject,
    devopsUrl,
    qualityMaxUrl,
    workItemType: card.work_item_type,
  };
}

export function buildTeamsWebhookPayload(params: {
  subject: string;
  devopsNumber: string;
  title: string;
  workItemType: string;
  devopsUrl: string;
  qualityMaxUrl: string;
  payloadMode: QaTeamsPayloadMode;
}): Record<string, unknown> {
  const {
    subject,
    devopsNumber,
    title,
    workItemType,
    devopsUrl,
    qualityMaxUrl,
    payloadMode,
  } = params;

  const htmlLinks: string[] = [];
  const plainLinks: string[] = [];
  const markdownLinks: string[] = [];

  if (devopsUrl) {
    const safeDevops = escapeHtml(devopsUrl);
    htmlLinks.push(`<a href="${safeDevops}">${safeDevops}</a>`);
    plainLinks.push(devopsUrl);
    markdownLinks.push(`[${devopsUrl}](${devopsUrl})`);
  }

  const safeQm = escapeHtml(qualityMaxUrl);
  htmlLinks.push(`<a href="${safeQm}">${safeQm}</a>`);
  plainLinks.push(qualityMaxUrl);
  markdownLinks.push(`[${qualityMaxUrl}](${qualityMaxUrl})`);

  const htmlBody = `<p>${htmlLinks.join("<br />")}</p>`;
  const text = `${subject}\n${plainLinks.join("\n")}`;

  const adaptiveCard = {
    $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
    type: "AdaptiveCard",
    version: "1.4",
    msteams: { width: "Full" },
    body: [
      {
        type: "TextBlock",
        text: subject,
        weight: "Bolder",
        size: "Medium",
        wrap: true,
      },
      {
        type: "TextBlock",
        text: markdownLinks.join("\n\n"),
        wrap: true,
        spacing: "Small",
      },
    ],
  };

  if (payloadMode === "power_automate") {
    return {
      subject,
      devopsNumber,
      title,
      workItemType,
      devopsUrl,
      qualityMaxUrl,
      htmlBody,
      text,
    };
  }

  if (payloadMode === "adaptive_card") {
    return {
      type: "message",
      attachments: [
        {
          contentType: "application/vnd.microsoft.card.adaptive",
          contentUrl: null,
          content: adaptiveCard,
        },
      ],
    };
  }

  // Modo "unified": compatível simultaneamente com Teams Workflows (Adaptive Card)
  // e fluxos customizados do Power Automate ("Postar como: Usuário" com Assunto + htmlBody)
  return {
    type: "message",
    subject,
    devopsNumber,
    title,
    workItemType,
    devopsUrl,
    qualityMaxUrl,
    htmlBody,
    text,
    attachments: [
      {
        contentType: "application/vnd.microsoft.card.adaptive",
        contentUrl: null,
        content: adaptiveCard,
      },
    ],
  };
}

export async function sendTeamsWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<void> {
  const check = validateTeamsWebhookUrl(webhookUrl);
  if (!check.ok) {
    throw new Error(check.error || "URL do webhook do Teams inválida.");
  }

  const res = await fetch(check.normalized, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const raw = await res.text().catch(() => "");
    const snippet = raw.slice(0, 260).trim();
    throw new Error(
      `Microsoft Teams retornou HTTP ${res.status}${
        snippet ? `: ${snippet}` : "."
      }`
    );
  }
}

export async function notifyTeamsForNewCard(cardId: string): Promise<{
  ok: boolean;
  sent?: boolean;
  skipped?: boolean;
  reason?: string;
}> {
  const settings = await loadTeamsSettingsRow();
  const { webhookUrl } = resolveEffectiveTeamsWebhook(settings);

  if (!settings.enabled) {
    return { ok: true, skipped: true, reason: "disabled" };
  }
  if (normalizeDeliveryMode(settings.delivery_mode) === "desktop") {
    return { ok: true, skipped: true, reason: "desktop_mode" };
  }
  if (!webhookUrl) {
    return { ok: true, skipped: true, reason: "no_webhook" };
  }

  const { data: cardData, error: cardErr } = await supabase
    .from("qa_board_cards")
    .select("*")
    .eq("id", cardId)
    .single();
  if (cardErr) throw cardErr;

  const card = cardData as QaBoardCard;

  if (card.teams_notified_at) {
    return { ok: true, skipped: true, reason: "already_notified" };
  }

  const isBug =
    card.work_item_type === "bug" ||
    card.parent_card_id != null ||
    card.azure_parent_work_item_id != null;

  if (isBug && !settings.notify_on_bug_create) {
    return { ok: true, skipped: true, reason: "bug_notifications_disabled" };
  }
  if (!isBug && !settings.notify_on_card_create) {
    return { ok: true, skipped: true, reason: "card_notifications_disabled" };
  }

  // Leitura apenas para montar a URL do board no Azure DevOps (sem escrita/alteração no DevOps)
  const { data: azureRow } = await supabase
    .from("qa_azure_devops_settings")
    .select("organization, project, team, board_name")
    .eq("id", "default")
    .maybeSingle();

  const links = buildTeamsCardLinks({
    card,
    azureSettings: (azureRow as AzureSettingsPartial | null) ?? null,
    appBaseUrl: settings.app_base_url,
  });

  const payload = buildTeamsWebhookPayload({
    ...links,
    payloadMode: normalizePayloadMode(settings.payload_mode),
  });

  const now = new Date().toISOString();

  try {
    await sendTeamsWebhook(webhookUrl, payload);

    await supabase
      .from("qa_board_cards")
      .update({ teams_notified_at: now })
      .eq("id", card.id);

    await supabase.from("qa_board_card_history").insert({
      card_id: card.id,
      action: "teams",
      summary: `Postado no Teams (canal "${settings.channel_name || "Cards"}")`,
      developer_id: card.developer_id,
    });

    await supabase
      .from("qa_teams_settings")
      .update({
        last_sent_at: now,
        last_status: "ok",
        last_error: null,
        updated_at: now,
      })
      .eq("id", "default");

    return { ok: true, sent: true };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Erro desconhecido ao enviar mensagem ao Microsoft Teams.";
    await supabase
      .from("qa_teams_settings")
      .update({
        last_status: "error",
        last_error: msg,
        updated_at: now,
      })
      .eq("id", "default");
    throw err;
  }
}
