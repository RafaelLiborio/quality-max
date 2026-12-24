import { API_BASE_URL } from "@/config";
import type {
  QaBoardCard,
  QaBoardPriority,
  QaBoardWorkItemType,
  QaUserPublic,
} from "@/types";

export function normText(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function resolveMediaUrl(url?: string | null): string {
  const clean = decodeHtmlEntities((url || "").trim());
  if (!clean) return "";
  if (
    clean.startsWith("http://") ||
    clean.startsWith("https://") ||
    clean.startsWith("data:")
  ) {
    return clean;
  }
  if (clean.startsWith("//")) {
    return `https:${clean}`;
  }
  return `${API_BASE_URL}${clean.startsWith("/") ? "" : "/"}${clean}`;
}

export type DescriptionSegment =
  | { type: "text"; content: string }
  | { type: "image"; url: string; alt?: string };

const INLINE_MEDIA_REGEX =
  /<img\b[^>]*>|!\[([^\]]*)\]\(\s*<?([^)\s>"]+)>?(?:\s+"[^"]*")?\s*\)/gi;

function extractImgTagAttrs(tag: string): { src: string; alt?: string } | null {
  const srcMatch = /\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(tag);
  const rawSrc = (srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || "").trim();
  if (!rawSrc) return null;
  const altMatch = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
  const rawAlt = (altMatch?.[1] || altMatch?.[2] || altMatch?.[3] || "").trim();
  return { src: rawSrc, alt: rawAlt || undefined };
}

function cleanTextFragment(raw: string): string {
  const stripped = raw
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const decoded = decodeHtmlEntities(stripped);
  return decoded
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function isQaMetadataOrCheckedLine(line: string): boolean {
  if (
    /^-{2,}\s*Dados do Teste/i.test(line) ||
    /^-{2,}\s*Fim Dados QA/i.test(line)
  ) {
    return true;
  }
  if (/^Tipo de tela:\s*.+$/i.test(line)) return true;
  if (/^Navegador:\s*.+$/i.test(line)) return true;
  if (/^Sistema testado:\s*.+$/i.test(line)) return true;
  if (/^(\[\s*x\s*\]|x\s)/i.test(line)) return true;
  return false;
}

export function extractInlineImageUrls(html?: string | null): string[] {
  if (!html) return [];
  const results: string[] = [];
  const seen = new Set<string>();
  const regex = new RegExp(INLINE_MEDIA_REGEX.source, "gi");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    let rawUrl = "";
    if (match[2]) {
      rawUrl = match[2].trim();
    } else {
      rawUrl = extractImgTagAttrs(match[0])?.src ?? "";
    }
    const resolved = resolveMediaUrl(rawUrl);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      results.push(resolved);
    }
  }
  return results;
}

export function stripHtmlToText(html?: string | null): string {
  if (!html) return "";
  // Strip inline <img> tags and Markdown ![alt](url) images BEFORE decoding or tag scanning
  const stripped = html
    .replace(new RegExp(INLINE_MEDIA_REGEX.source, "gi"), " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const decoded = decodeHtmlEntities(stripped);
  return decoded
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function parseDescriptionSegments(
  html?: string | null
): DescriptionSegment[] {
  if (!html) return [];
  const images: Array<{ url: string; alt?: string }> = [];
  const markerPrefix = "@@QMAX_IMG_";
  const markerSuffix = "@@";

  const tokenized = html.replace(
    new RegExp(INLINE_MEDIA_REGEX.source, "gi"),
    (fullMatch, mdAlt?: string, mdUrl?: string) => {
      let rawUrl = "";
      let alt: string | undefined;
      if (mdUrl) {
        rawUrl = mdUrl.trim();
        alt = (mdAlt || "").trim() || undefined;
      } else {
        const attrs = extractImgTagAttrs(fullMatch);
        if (!attrs) return " ";
        rawUrl = attrs.src;
        alt = attrs.alt;
      }
      const resolved = resolveMediaUrl(rawUrl);
      if (!resolved) return " ";
      const idx = images.length;
      images.push({ url: resolved, alt });
      return `\n${markerPrefix}${idx}${markerSuffix}\n`;
    }
  );

  const cleaned = cleanTextFragment(tokenized);
  if (!cleaned) return [];

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const segments: DescriptionSegment[] = [];
  let textBuffer: string[] = [];
  const flushText = () => {
    if (textBuffer.length > 0) {
      segments.push({ type: "text", content: textBuffer.join("\n") });
      textBuffer = [];
    }
  };

  const markerRegex = /^@@QMAX_IMG_(\d+)@@$/;
  for (const line of lines) {
    const markerMatch = markerRegex.exec(line);
    if (markerMatch) {
      flushText();
      const img = images[Number(markerMatch[1])];
      if (img) {
        segments.push({ type: "image", url: img.url, alt: img.alt });
      }
      continue;
    }
    if (isQaMetadataOrCheckedLine(line)) continue;
    textBuffer.push(line);
  }
  flushText();

  return segments;
}

export interface ParsedQaMetadata {
  screenTypes?: string;
  browser?: string;
  testedSystem?: string;
  bodyText: string;
  checkedLines: string[];
}

export function parseQaMetadataAndBody(html?: string | null): ParsedQaMetadata {
  const plain = stripHtmlToText(html);
  if (!plain) {
    return { bodyText: "", checkedLines: [] };
  }

  const lines = plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let screenTypes: string | undefined;
  let browser: string | undefined;
  let testedSystem: string | undefined;
  const checkedLines: string[] = [];
  const bodyLines: string[] = [];

  for (const line of lines) {
    if (/^-{2,}\s*Dados do Teste/i.test(line) || /^-{2,}\s*Fim Dados QA/i.test(line)) {
      continue;
    }
    const screenMatch = /^Tipo de tela:\s*(.+)$/i.exec(line);
    if (screenMatch) {
      screenTypes = screenMatch[1].trim();
      continue;
    }
    const browserMatch = /^Navegador:\s*(.+)$/i.exec(line);
    if (browserMatch) {
      browser = browserMatch[1].trim();
      continue;
    }
    const sysMatch = /^Sistema testado:\s*(.+)$/i.exec(line);
    if (sysMatch) {
      testedSystem = sysMatch[1].trim();
      continue;
    }
    if (/^(\[\s*x\s*\]|x\s)/i.test(line)) {
      checkedLines.push(line);
      continue;
    }
    bodyLines.push(line);
  }

  return {
    screenTypes,
    browser,
    testedSystem,
    bodyText: bodyLines.join("\n"),
    checkedLines,
  };
}

export function extractCheckedChecklistLines(plainText: string): string[] {
  if (!plainText) return [];
  const lines = plainText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.filter((line) => /^(\[\s*x\s*\]|x\s)/i.test(line));
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return "";
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  const diffMin = Math.floor((Date.now() - time) / 60000);
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `há ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "ontem";
  if (diffDay < 7) return `há ${diffDay} d`;
  return new Date(iso).toLocaleDateString("pt-BR");
}

export function getDeadlineBadgeInfo(
  dueDate?: string | null,
  owner?: "dev" | "qa" | null
): {
  label: string;
  tone: "danger" | "warning" | "neutral";
} | null {
  if (!dueDate) return null;
  const d = new Date(dueDate.length === 10 ? `${dueDate}T12:00:00` : dueDate);
  if (Number.isNaN(d.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);

  const diffDays = Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  const prefix = owner === "qa" ? "Prazo QA" : "Prazo Dev";

  if (diffDays < 0) {
    return {
      label: `${prefix}: Atrasado (${Math.abs(diffDays)}d)`,
      tone: "danger",
    };
  }
  if (diffDays === 0) {
    return { label: `${prefix}: Hoje`, tone: "danger" };
  }
  if (diffDays === 1) {
    return { label: `${prefix}: Amanhã`, tone: "warning" };
  }
  return {
    label: `${prefix}: ${target.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
    })}`,
    tone: "neutral",
  };
}

export function isRejectedColumnTitle(title?: string | null): boolean {
  return /reprovad/i.test(normText(title));
}

export function isQaColumnTitle(title?: string | null): boolean {
  return /aguardando\s*test|pronto\s*para\s*test|para\s*test|em\s*test|homolog|\bqa\b/i.test(
    normText(title)
  );
}

export function isApprovedColumnTitle(title?: string | null): boolean {
  return /aprovad|publicad|validacao\s*po|concluid/i.test(normText(title));
}

export function isDevColumnTitle(title?: string | null): boolean {
  return /desenvolv|a\s*fazer|code\s*review|refinamento|doing|todo|novo|new|active|backlog|em\s*andamento|progresso|correcao|ajuste/i.test(
    normText(title)
  );
}

export function isQaRoleUser(
  user?: Pick<QaUserPublic, "job_title"> | null
): boolean {
  const title = (user?.job_title || "").trim();
  if (!title) return false;
  return /\bqa\b/i.test(title);
}

export function isCardLinkedToUser(params: {
  card: QaBoardCard;
  user: QaUserPublic | null;
  linkedDeveloperIds: string[];
  columnTitle?: string | null;
}): boolean {
  const { card, user, linkedDeveloperIds, columnTitle } = params;
  if (card.developer_id && linkedDeveloperIds.includes(card.developer_id)) {
    return true;
  }
  if (!user) return false;

  const userEmail = (user.email || "").trim().toLowerCase();
  const userNormName = normText(user.full_name);
  const qaEmail = (card.qa_responsible_email || "").trim().toLowerCase();
  const qaNormName = normText(card.qa_responsible_name);

  if (userEmail && qaEmail && qaEmail === userEmail) {
    return true;
  }
  if (userNormName && qaNormName && qaNormName === userNormName) {
    return true;
  }

  // Fila livre do time de QA: cards em colunas de QA sem responsável QA atribuído
  if (
    isQaRoleUser(user) &&
    !isApprovedColumnTitle(columnTitle) &&
    !isRejectedColumnTitle(columnTitle) &&
    isQaColumnTitle(columnTitle) &&
    !qaEmail &&
    !qaNormName
  ) {
    return true;
  }

  return false;
}

export function getInitials(name?: string | null): string {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "QM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function isImageAttachment(att: {
  file_type?: string | null;
  mime_type?: string | null;
  file_name?: string | null;
}): boolean {
  if (att.file_type === "image") return true;
  if ((att.mime_type || "").toLowerCase().startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(att.file_name || "");
}

export interface CardPreviewMeta {
  previewText: string;
  previewImageUrl: string | null;
  nonImageCount: number;
  totalAttachmentCount: number;
  commentCount: number;
  searchText: string;
}

export function getWorkItemTypeMeta(type?: QaBoardWorkItemType): {
  label: string;
  tone: "danger" | "warning" | "success" | "sky";
} {
  switch (type) {
    case "bug":
      return { label: "Bug", tone: "danger" };
    case "alteracao":
      return { label: "Alteração", tone: "warning" };
    case "melhoria":
      return { label: "Melhoria", tone: "success" };
    case "tarefa":
    default:
      return { label: "Tarefa", tone: "sky" };
  }
}

export function getPriorityMeta(priority?: QaBoardPriority): {
  label: string;
  weight: number;
  tone: "danger" | "warning" | "sky" | "neutral";
} {
  switch (priority) {
    case "critica":
      return { label: "Crítica", weight: 4, tone: "danger" };
    case "alta":
      return { label: "Alta", weight: 3, tone: "warning" };
    case "media":
      return { label: "Média", weight: 2, tone: "sky" };
    case "baixa":
    default:
      return { label: "Baixa", weight: 1, tone: "neutral" };
  }
}

export function getChecklistProgress(card: QaBoardCard): {
  checked: number;
  total: number;
} {
  let checked = 0;
  let total = 0;
  for (const snap of card.card_checklists ?? []) {
    for (const item of snap.items ?? []) {
      const optCount = item.options?.length ?? 0;
      if (optCount > 0) {
        total += optCount;
        checked += Math.min(optCount, item.checked_options?.length ?? 0);
      }
    }
  }
  if (total > 0) {
    return { checked, total };
  }
  const parsed = parseQaMetadataAndBody(card.description);
  if (parsed.checkedLines.length > 0) {
    return {
      checked: parsed.checkedLines.length,
      total: parsed.checkedLines.length,
    };
  }
  return { checked: 0, total: 0 };
}

export function getDueDateDiffDays(dueDate?: string | null): number | null {
  if (!dueDate) return null;
  const d = new Date(dueDate.length === 10 ? `${dueDate}T12:00:00` : dueDate);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  return Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
}

export function isCardOverdue(card: QaBoardCard): boolean {
  const diff = getDueDateDiffDays(card.due_date);
  return diff !== null && diff < 0;
}

export function isDueToday(card: QaBoardCard): boolean {
  const diff = getDueDateDiffDays(card.due_date);
  return diff !== null && diff === 0;
}

export function formatSyncTimestamp(iso?: string | null): string {
  if (!iso) return "Nunca sincronizado";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
  if (diffSec < 30) return "Agora mesmo";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Há ${diffMin} min`;
  return dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function buildCardPreviewData(card: QaBoardCard): CardPreviewMeta {
  const parsed = parseQaMetadataAndBody(card.description);
  const inlineImgs = extractInlineImageUrls(card.description);
  const atts = card.attachments ?? [];

  let firstAttImg: string | null = null;
  let nonImageCount = 0;
  for (const att of atts) {
    if (isImageAttachment(att)) {
      if (!firstAttImg) {
        const resolved = resolveMediaUrl(att.public_url);
        if (resolved) firstAttImg = resolved;
      }
    } else {
      nonImageCount += 1;
    }
  }

  let commentCount = 0;
  for (const h of card.history ?? []) {
    if (h.action === "comentario") commentCount += 1;
  }

  const rawBody = parsed.bodyText;
  const previewText =
    rawBody.length > 220 ? `${rawBody.slice(0, 217)}...` : rawBody;

  const searchText = normText(
    `${card.code} ${card.azure_work_item_id || ""} ${card.title} ${card.screen_name || ""} ${card.module_name || ""} ${card.qa_responsible_name || ""} ${rawBody}`
  );

  return {
    previewText,
    previewImageUrl: firstAttImg || inlineImgs[0] || null,
    nonImageCount,
    totalAttachmentCount: atts.length + inlineImgs.length,
    commentCount,
    searchText,
  };
}
