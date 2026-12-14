import nodemailer from "nodemailer";
import { serverDb, type QaUserRow } from "./auth";
import { supabase } from "./supabase";
import type {
  QaBoardCard,
  QaTeamsDeliveryMode,
  QaTeamsPayloadMode,
  QaTeamsSettingsPublic,
  QaTeamsSettingsSummary,
} from "./types";

export const teamsDb = serverDb;

export interface QaTeamsSettingsRow {
  id: string;
  user_id?: string | null;
  enabled: boolean;
  delivery_mode: QaTeamsDeliveryMode;
  team_name: string;
  channel_name: string;
  channel_link: string;
  channel_email: string;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: boolean;
  smtp_user: string;
  smtp_pass: string;
  smtp_from: string;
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
  if (raw === "email" || raw === "webhook" || raw === "desktop") {
    return raw;
  }
  return "desktop";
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

export function validateTeamsChannelEmail(raw: string): {
  ok: boolean;
  normalized: string;
  error?: string;
} {
  let trimmed = (raw || "").trim();
  if (!trimmed) {
    return {
      ok: false,
      normalized: "",
      error: "E-mail do canal do Microsoft Teams não informado.",
    };
  }

  // Aceita se o usuário colar "Canal <id-do-canal@br.teams.ms>"
  const angleMatch = trimmed.match(/<([^<>]+)>/);
  if (angleMatch?.[1]) {
    trimmed = angleMatch[1].trim();
  }

  const emailRegex = /^[^\s@<>]+@([^\s@<>]+\.teams\.ms)$/i;
  if (!emailRegex.test(trimmed)) {
    return {
      ok: false,
      normalized: "",
      error:
        "Informe um endereço oficial de canal do Microsoft Teams terminando em @*.teams.ms (ex.: ...@br.teams.ms).",
    };
  }

  return { ok: true, normalized: trimmed.toLowerCase() };
}

export function resolveEffectiveSmtpConfig(
  row: QaTeamsSettingsRow,
  allowEnvFallback = false
): {
  channelEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  source: "db" | "env" | "none";
} {
  const dbPass = (row.smtp_pass || "").trim();
  const envPass = allowEnvFallback ? (process.env.TEAMS_SMTP_PASS || "").trim() : "";
  const dbHost = (row.smtp_host || "").trim();
  const envHost = allowEnvFallback ? (process.env.TEAMS_SMTP_HOST || "").trim() : "";
  const dbUser = (row.smtp_user || "").trim();
  const envUser = allowEnvFallback ? (process.env.TEAMS_SMTP_USER || "").trim() : "";
  const dbEmail = (row.channel_email || "").trim();
  const envEmail = allowEnvFallback ? (process.env.TEAMS_CHANNEL_EMAIL || "").trim() : "";

  const channelEmail = dbEmail || envEmail;
  const smtpHost = dbHost || envHost;
  const smtpPort =
    Number(row.smtp_port) > 0
      ? Number(row.smtp_port)
      : allowEnvFallback
      ? Number(process.env.TEAMS_SMTP_PORT) || 587
      : 587;
  const smtpSecure =
    dbHost
      ? Boolean(row.smtp_secure)
      : allowEnvFallback
      ? process.env.TEAMS_SMTP_SECURE === "true" || smtpPort === 465
      : smtpPort === 465;
  const smtpUser = dbUser || envUser;
  const smtpPass = dbPass || envPass;
  const smtpFrom =
    (row.smtp_from || "").trim() ||
    (allowEnvFallback ? (process.env.TEAMS_SMTP_FROM || "").trim() : "");

  const source: "db" | "env" | "none" = dbPass
    ? "db"
    : envPass
    ? "env"
    : "none";

  return {
    channelEmail,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    smtpFrom,
    source,
  };
}

export function resolveEffectiveTeamsWebhook(
  row: QaTeamsSettingsRow,
  allowEnvFallback = false
): {
  webhookUrl: string;
  source: "db" | "env" | "none";
} {
  if (row.webhook_url && row.webhook_url.trim().length > 0) {
    return { webhookUrl: row.webhook_url.trim(), source: "db" };
  }
  const envUrl = allowEnvFallback ? (process.env.TEAMS_WEBHOOK_URL || "").trim() : "";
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
  row: QaTeamsSettingsRow,
  allowEnvFallback = false
): QaTeamsSettingsPublic {
  const { webhookUrl, source } = resolveEffectiveTeamsWebhook(
    row,
    allowEnvFallback
  );
  const smtp = resolveEffectiveSmtpConfig(row, allowEnvFallback);
  const hasEmailConfig = Boolean(
    smtp.channelEmail && smtp.smtpHost && smtp.smtpUser && smtp.smtpPass
  );
  return {
    locked: false,
    id: row.id,
    enabled: Boolean(row.enabled),
    delivery_mode: normalizeDeliveryMode(row.delivery_mode),
    team_name: row.team_name || "GerenteMax Geral",
    channel_name: row.channel_name || "Cards",
    channel_link: (row.channel_link || "").trim(),
    channel_email: smtp.channelEmail,
    smtp_host: smtp.smtpHost,
    smtp_port: smtp.smtpPort,
    smtp_secure: smtp.smtpSecure,
    smtp_user: smtp.smtpUser,
    smtp_from: smtp.smtpFrom,
    has_smtp_pass: smtp.smtpPass.length > 0,
    smtp_pass_masked: smtp.smtpPass ? "••••••••" : "",
    smtp_source: smtp.source,
    has_email_config: hasEmailConfig,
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

export function toLockedTeamsSettingsSummary(
  row: QaTeamsSettingsRow,
  allowEnvFallback = false
): QaTeamsSettingsSummary {
  const mode = normalizeDeliveryMode(row.delivery_mode);
  const { webhookUrl } = resolveEffectiveTeamsWebhook(row, allowEnvFallback);
  const smtp = resolveEffectiveSmtpConfig(row, allowEnvFallback);
  const hasEmailConfig = Boolean(
    smtp.channelEmail && smtp.smtpHost && smtp.smtpUser && smtp.smtpPass
  );
  const desktopLink = (row.channel_link || "").trim();
  const isConfigured =
    mode === "email"
      ? hasEmailConfig
      : mode === "desktop"
      ? Boolean(desktopLink)
      : webhookUrl.length > 0;

  return {
    locked: true,
    enabled: Boolean(row.enabled),
    delivery_mode: mode,
    channel_name: row.channel_name || "Cards",
    notify_on_card_create: row.notify_on_card_create ?? true,
    notify_on_bug_create: row.notify_on_bug_create ?? true,
    is_configured: isConfigured,
    channel_link: mode === "desktop" ? desktopLink : "",
    app_base_url:
      mode === "desktop"
        ? (row.app_base_url || DEFAULT_APP_BASE_URL).trim().replace(/\/+$/, "")
        : "",
  };
}

export async function loadTeamsSettingsRow(): Promise<QaTeamsSettingsRow> {
  const { data, error } = await teamsDb
    .from("qa_teams_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();
  if (error) throw error;

  if (data) return data as QaTeamsSettingsRow;

  const { data: created, error: insertErr } = await teamsDb
    .from("qa_teams_settings")
    .insert({ id: "default" })
    .select("*")
    .single();
  if (insertErr) throw insertErr;
  return created as QaTeamsSettingsRow;
}

export async function loadTeamsSettingsRowForUser(
  user: Pick<QaUserRow, "id" | "use_legacy_teams_env">
): Promise<QaTeamsSettingsRow> {
  const { data: byUser, error: userErr } = await teamsDb
    .from("qa_teams_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  if (userErr) throw userErr;
  if (byUser) return byUser as QaTeamsSettingsRow;

  if (user.use_legacy_teams_env) {
    const legacy = await loadTeamsSettingsRow();
    if (!legacy.user_id) {
      await teamsDb
        .from("qa_teams_settings")
        .update({ user_id: user.id })
        .eq("id", legacy.id);
      legacy.user_id = user.id;
    }
    return legacy;
  }

  const { data: existingById, error: byIdErr } = await teamsDb
    .from("qa_teams_settings")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (byIdErr) throw byIdErr;
  if (existingById) return existingById as QaTeamsSettingsRow;

  const { data: created, error: createErr } = await teamsDb
    .from("qa_teams_settings")
    .insert({
      id: user.id,
      user_id: user.id,
      enabled: false,
      delivery_mode: "desktop",
      team_name: "GerenteMax Geral",
      channel_name: "Cards",
      payload_mode: "unified",
      app_base_url: DEFAULT_APP_BASE_URL,
      notify_on_card_create: true,
      notify_on_bug_create: true,
    })
    .select("*")
    .single();
  if (createErr) throw createErr;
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

export async function sendTeamsChannelEmail(params: {
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpFrom?: string;
  toEmail: string;
  subject: string;
  devopsUrl: string;
  qualityMaxUrl: string;
}): Promise<void> {
  const emailCheck = validateTeamsChannelEmail(params.toEmail);
  if (!emailCheck.ok) {
    throw new Error(emailCheck.error || "E-mail do canal Teams inválido.");
  }

  const host = (params.smtpHost || "").trim();
  const user = (params.smtpUser || "").trim();
  const pass = (params.smtpPass || "").trim();
  const port = Number(params.smtpPort) || 587;
  const secure = Boolean(params.smtpSecure) || port === 465;

  if (!host || !user || !pass) {
    throw new Error(
      "Configure Servidor SMTP, Usuário e Senha (ou Senha de App) para enviar e-mails ao canal."
    );
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 12000,
    greetingTimeout: 12000,
    socketTimeout: 15000,
  });

  const htmlLinks: string[] = [];
  const plainLinks: string[] = [];

  if (params.devopsUrl) {
    const safeDevops = escapeHtml(params.devopsUrl);
    htmlLinks.push(
      `<div><a href="${safeDevops}" style="color:#2563eb;text-decoration:underline;">${safeDevops}</a></div>`
    );
    plainLinks.push(params.devopsUrl);
  }

  const safeQm = escapeHtml(params.qualityMaxUrl);
  htmlLinks.push(
    `<div><a href="${safeQm}" style="color:#4f46e5;text-decoration:underline;">${safeQm}</a></div>`
  );
  plainLinks.push(params.qualityMaxUrl);

  const fromHeader = params.smtpFrom?.trim()
    ? params.smtpFrom.trim()
    : `Quality Max QA <${user}>`;

  await transporter.sendMail({
    from: fromHeader,
    to: emailCheck.normalized,
    subject: params.subject,
    text: plainLinks.join("\n"),
    html: `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.6;">${htmlLinks.join("")}</div>`,
  });
}

export async function notifyTeamsForNewCard(
  cardId: string,
  user: Pick<QaUserRow, "id" | "full_name" | "use_legacy_teams_env">
): Promise<{
  ok: boolean;
  sent?: boolean;
  skipped?: boolean;
  reason?: string;
}> {
  const allowEnvFallback = Boolean(user.use_legacy_teams_env);
  const settings = await loadTeamsSettingsRowForUser(user);
  const mode = normalizeDeliveryMode(settings.delivery_mode);

  if (!settings.enabled) {
    return { ok: true, skipped: true, reason: "disabled" };
  }
  if (mode === "desktop") {
    return { ok: true, skipped: true, reason: "desktop_mode" };
  }

  const { webhookUrl } = resolveEffectiveTeamsWebhook(
    settings,
    allowEnvFallback
  );
  const smtp = resolveEffectiveSmtpConfig(settings, allowEnvFallback);

  if (mode === "webhook" && !webhookUrl) {
    return { ok: true, skipped: true, reason: "no_webhook" };
  }
  if (
    mode === "email" &&
    (!smtp.channelEmail || !smtp.smtpHost || !smtp.smtpUser || !smtp.smtpPass)
  ) {
    return { ok: true, skipped: true, reason: "no_email_config" };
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

  const now = new Date().toISOString();

  try {
    if (mode === "email") {
      await sendTeamsChannelEmail({
        smtpHost: smtp.smtpHost,
        smtpPort: smtp.smtpPort,
        smtpSecure: smtp.smtpSecure,
        smtpUser: smtp.smtpUser,
        smtpPass: smtp.smtpPass,
        smtpFrom: smtp.smtpFrom,
        toEmail: smtp.channelEmail,
        subject: links.subject,
        devopsUrl: links.devopsUrl,
        qualityMaxUrl: links.qualityMaxUrl,
      });
    } else {
      const payload = buildTeamsWebhookPayload({
        ...links,
        payloadMode: normalizePayloadMode(settings.payload_mode),
      });
      await sendTeamsWebhook(webhookUrl, payload);
    }

    await supabase
      .from("qa_board_cards")
      .update({ teams_notified_at: now })
      .eq("id", card.id);

    await supabase.from("qa_board_card_history").insert({
      card_id: card.id,
      action: "teams",
      summary:
        mode === "email"
          ? `Postado no Teams por e-mail (canal "${settings.channel_name || "Cards"}")`
          : `Postado no Teams (canal "${settings.channel_name || "Cards"}")`,
      developer_id: card.developer_id,
      changed_by: user.full_name || "QA",
    });

    await teamsDb
      .from("qa_teams_settings")
      .update({
        last_sent_at: now,
        last_status: "ok",
        last_error: null,
        updated_at: now,
      })
      .eq("id", settings.id);

    return { ok: true, sent: true };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Erro desconhecido ao enviar mensagem ao Microsoft Teams.";
    await teamsDb
      .from("qa_teams_settings")
      .update({
        last_status: "error",
        last_error: msg,
        updated_at: now,
      })
      .eq("id", settings.id);
    throw err;
  }
}
