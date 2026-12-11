import type { QaBoardCard } from "./types";

export interface TeamsPostDraft {
  cardId: string;
  devopsNumber: string;
  title: string;
  subject: string;
  devopsUrl: string;
  qualityMaxUrl: string;
  linksBody: string;
  fullText: string;
  desktopUrl: string;
  webUrl: string;
  isBug: boolean;
}

interface AzureBoardUrlSettings {
  organization?: string | null;
  project?: string | null;
  team?: string | null;
  board_name?: string | null;
}

const DEFAULT_APP_BASE_URL = "https://quality-max.vercel.app";

export function validateTeamsChannelLink(rawUrl: string): {
  ok: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { ok: true, normalized: "" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      normalized: "",
      error:
        "Link do canal inválido. No Teams Desktop, clique nos '...' do canal Cards → Copiar link do canal.",
    };
  }

  if (parsed.protocol === "msteams:") {
    return { ok: true, normalized: trimmed };
  }

  if (parsed.protocol === "https:") {
    const host = parsed.hostname.toLowerCase();
    if (
      host === "teams.microsoft.com" ||
      host.endsWith(".teams.microsoft.com") ||
      host === "teams.live.com" ||
      host.endsWith(".teams.live.com")
    ) {
      return { ok: true, normalized: parsed.toString() };
    }
  }

  return {
    ok: false,
    normalized: "",
    error:
      "Use o link copiado do canal no Microsoft Teams (https://teams.microsoft.com/... ou msteams://...).",
  };
}

export function toTeamsDesktopProtocolUrl(rawLink?: string | null): string {
  const trimmed = (rawLink || "").trim();
  if (!trimmed) return "msteams:";
  if (trimmed.toLowerCase().startsWith("msteams:")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return `msteams://${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // fallback below
  }
  return trimmed.replace(/^https?:\/\//i, "msteams://");
}

export function toTeamsWebUrl(rawLink?: string | null): string {
  const trimmed = (rawLink || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^msteams:\/\//i.test(trimmed)) {
    return trimmed.replace(/^msteams:\/\//i, "https://");
  }
  return "";
}

export function buildTeamsPostDraft(params: {
  card: Pick<
    QaBoardCard,
    | "id"
    | "code"
    | "title"
    | "work_item_type"
    | "parent_card_id"
    | "azure_parent_work_item_id"
    | "azure_work_item_id"
    | "azure_work_item_url"
  >;
  azureConfig?: AzureBoardUrlSettings | null;
  appBaseUrl?: string | null;
  channelLink?: string | null;
}): TeamsPostDraft {
  const { card, azureConfig, appBaseUrl, channelLink } = params;

  const cleanBase = (appBaseUrl || DEFAULT_APP_BASE_URL)
    .trim()
    .replace(/\/+$/, "");

  const org = (azureConfig?.organization || "").trim();
  const project = (azureConfig?.project || "").trim();
  const team = (azureConfig?.team || "").trim();
  const boardName = (azureConfig?.board_name || "").trim();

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
  const linksBody = [devopsUrl, qualityMaxUrl].filter(Boolean).join("\n");
  const fullText = `${subject}\n${linksBody}`;
  const isBug = Boolean(
    card.work_item_type === "bug" ||
      card.parent_card_id ||
      card.azure_parent_work_item_id != null
  );

  return {
    cardId: card.id,
    devopsNumber,
    title: cleanTitle,
    subject,
    devopsUrl,
    qualityMaxUrl,
    linksBody,
    fullText,
    desktopUrl: toTeamsDesktopProtocolUrl(channelLink),
    webUrl: toTeamsWebUrl(channelLink),
    isBug,
  };
}
