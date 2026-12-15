import { buildMergedNavigation } from "@/data/erp-navigation";
import { detectScreenForCard } from "./screen-matcher";
import { supabase } from "./supabase";
import { QA_AUTO_BLOCK_END, QA_AUTO_BLOCK_START } from "./board-card-template";
import {
  isRichHtml,
  richTextToPlainText,
  sanitizeRichHtml,
} from "./rich-text";
import type {
  QaAzureDevOpsSettingsPublic,
  QaAzureMember,
  QaBoardCard,
  QaBoardColumn,
  QaBoardPriority,
  QaBoardWorkItemType,
  QaCustomNode,
  QaDeveloper,
} from "./types";

export interface QaAzureDevOpsSettingsRow {
  id: string;
  enabled: boolean;
  organization: string;
  project: string;
  team: string;
  board_name: string;
  default_work_item_type: string;
  bug_work_item_type: string;
  pat_token: string;
  auto_push_new_cards: boolean;
  last_synced_at: string | null;
  last_sync_status: string | null;
  last_sync_error: string | null;
  updated_at: string;
}

export interface AzureBoardColumnMeta {
  id: string;
  name: string;
  columnType: "incoming" | "inProgress" | "outgoing";
  itemLimit: number | null;
  stateMappings: Record<string, string>;
}

export interface AzureBoardMetadata {
  boardId: string;
  boardName: string;
  columnFieldRef: string;
  columns: AzureBoardColumnMeta[];
  workItemTypes: string[];
  defaultAreaPath: string;
  areaValues: { value: string; includeChildren: boolean }[];
  defaultIterationPath: string;
}

export interface AzureWorkItemAttachmentMeta {
  azureId: string;
  url: string;
  proxyUrl: string;
  fileName: string;
  fileSize: number;
  fileType: "image" | "video" | "file";
  mimeType: string;
}

export interface AzureWorkItemParsed {
  id: number;
  rev: number;
  url: string;
  workItemType: string;
  title: string;
  description: string;
  state: string;
  boardColumn: string;
  tags: string[];
  priority: QaBoardPriority;
  severity: string;
  assignedName: string;
  assignedEmail: string;
  qaResponsibleName: string;
  qaResponsibleEmail: string;
  parentWorkItemId: number | null;
  childWorkItemIds: number[];
  createdDate: string;
  changedDate: string;
  attachments: AzureWorkItemAttachmentMeta[];
}

let cachedAzureMembers: {
  key: string;
  fetchedAt: number;
  members: QaAzureMember[];
} | null = null;

export async function fetchAzureProjectMembers(
  config: Pick<QaAzureDevOpsSettingsRow, "organization" | "project">,
  pat: string
): Promise<QaAzureMember[]> {
  const orgRaw = config.organization?.trim() || "";
  const projRaw = config.project?.trim() || "";
  if (!orgRaw || !projRaw || !pat) return [];

  const cacheKey = `${orgRaw}/${projRaw}`;
  if (
    cachedAzureMembers &&
    cachedAzureMembers.key === cacheKey &&
    Date.now() - cachedAzureMembers.fetchedAt < 5 * 60 * 1000
  ) {
    return cachedAzureMembers.members;
  }

  const org = encodeURIComponent(orgRaw);
  const project = encodeURIComponent(projRaw);

  const teamsRes = await azureFetch<{
    value?: { id: string; name: string }[];
  }>(
    `https://dev.azure.com/${org}/_apis/projects/${project}/teams?api-version=7.1`,
    pat
  );

  const teams = teamsRes.value ?? [];
  const memberLists = await Promise.all(
    teams.map((t) =>
      azureFetch<{
        value?: {
          identity?: {
            id?: string;
            displayName?: string;
            uniqueName?: string;
          };
        }[];
      }>(
        `https://dev.azure.com/${org}/_apis/projects/${project}/teams/${encodeURIComponent(
          t.id
        )}/members?api-version=7.1`,
        pat
      ).catch(() => ({ value: [] }))
    )
  );

  const byKey = new Map<string, QaAzureMember>();
  for (const list of memberLists) {
    for (const item of list.value ?? []) {
      const id = item.identity?.id?.trim() || "";
      const displayName = item.identity?.displayName?.trim() || "";
      const uniqueName = item.identity?.uniqueName?.trim() || "";
      if (!displayName && !uniqueName) continue;
      const dedupeKey = (uniqueName || id || displayName).toLowerCase();
      if (!byKey.has(dedupeKey)) {
        byKey.set(dedupeKey, {
          id: id || dedupeKey,
          displayName: displayName || uniqueName,
          uniqueName: uniqueName || displayName,
        });
      }
    }
  }

  const members = Array.from(byKey.values()).sort((a, b) =>
    a.displayName.localeCompare(b.displayName, "pt-BR")
  );
  cachedAzureMembers = {
    key: cacheKey,
    fetchedAt: Date.now(),
    members,
  };
  return members;
}

export async function fetchAzureWorkItemHierarchyInfo(
  config: Pick<QaAzureDevOpsSettingsRow, "organization" | "project">,
  pat: string,
  workItemId: number
): Promise<{
  areaPath: string;
  iterationPath: string;
  canonicalUrl: string;
}> {
  const org = encodeURIComponent(config.organization.trim());
  const project = encodeURIComponent(config.project.trim());
  const wiUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems/${workItemId}?api-version=7.1`;

  const wi = await azureFetch<{
    id: number;
    url?: string;
    fields?: Record<string, unknown>;
  }>(wiUrl, pat);

  const f = wi.fields ?? {};
  return {
    areaPath:
      typeof f["System.AreaPath"] === "string"
        ? String(f["System.AreaPath"])
        : config.project.trim(),
    iterationPath:
      typeof f["System.IterationPath"] === "string"
        ? String(f["System.IterationPath"])
        : config.project.trim(),
    canonicalUrl:
      wi.url ||
      `https://dev.azure.com/${org}/${project}/_apis/wit/workItems/${workItemId}`,
  };
}

function normalizeMatch(val: string): string {
  return (val || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function slugifyColumn(title: string): string {
  const base = normalizeMatch(title)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "az-col"}-${Date.now().toString(36).slice(-4)}`;
}

export function resolveEffectivePat(row: QaAzureDevOpsSettingsRow): {
  pat: string;
  source: "env" | "db" | "none";
} {
  const envPat = process.env.AZURE_DEVOPS_PAT?.trim();
  if (envPat) return { pat: envPat, source: "env" };
  const dbPat = row.pat_token?.trim();
  if (dbPat) return { pat: dbPat, source: "db" };
  return { pat: "", source: "none" };
}

export function toPublicAzureSettings(
  row: QaAzureDevOpsSettingsRow
): QaAzureDevOpsSettingsPublic {
  const { pat, source } = resolveEffectivePat(row);
  const patMasked =
    pat.length > 8
      ? `${pat.slice(0, 4)}••••••${pat.slice(-4)}`
      : pat
      ? "••••••••"
      : "";

  return {
    id: row.id,
    enabled: row.enabled,
    organization: row.organization,
    project: row.project,
    team: row.team,
    board_name: row.board_name,
    default_work_item_type: row.default_work_item_type,
    bug_work_item_type: row.bug_work_item_type,
    auto_push_new_cards: row.auto_push_new_cards,
    has_token: Boolean(pat),
    token_source: source,
    pat_masked: patMasked,
    last_synced_at: row.last_synced_at,
    last_sync_status: row.last_sync_status,
    last_sync_error: row.last_sync_error,
    updated_at: row.updated_at,
  };
}

const AZURE_SETTINGS_CACHE_TTL_MS = 60_000;
let cachedAzureSettings: {
  row: QaAzureDevOpsSettingsRow;
  expiresAt: number;
} | null = null;

export function invalidateAzureSettingsCache(): void {
  cachedAzureSettings = null;
}

export function isAzureWorkItemNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /TF401232|Work item \d+ does not exist|\(404\).*Work item/i.test(msg);
}

export async function loadAzureSettingsRow(options?: {
  bypassCache?: boolean;
}): Promise<QaAzureDevOpsSettingsRow> {
  if (
    !options?.bypassCache &&
    cachedAzureSettings &&
    Date.now() < cachedAzureSettings.expiresAt
  ) {
    return cachedAzureSettings.row;
  }

  const { data, error } = await supabase
    .from("qa_azure_devops_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();
  if (error) throw error;

  if (data) {
    const row = data as QaAzureDevOpsSettingsRow;
    cachedAzureSettings = {
      row,
      expiresAt: Date.now() + AZURE_SETTINGS_CACHE_TTL_MS,
    };
    return row;
  }

  const { data: created, error: insertErr } = await supabase
    .from("qa_azure_devops_settings")
    .insert({ id: "default" })
    .select("*")
    .single();
  if (insertErr) throw insertErr;
  const row = created as QaAzureDevOpsSettingsRow;
  cachedAzureSettings = {
    row,
    expiresAt: Date.now() + AZURE_SETTINGS_CACHE_TTL_MS,
  };
  return row;
}

async function azureFetch<T>(
  url: string,
  pat: string,
  init: RequestInit = {}
): Promise<T> {
  const auth = Buffer.from(`:${pat}`).toString("base64");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Basic ${auth}`);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (res.status === 401 || res.status === 203) {
    throw new Error(
      "Token PAT do Azure DevOps inválido ou expirado (401/203). Abra 'Azure DevOps' no Board e cole um PAT válido com permissão Work Items (Read & Write) e Work (Read)."
    );
  }

  if (!res.ok) {
    const raw = await res.text().catch(() => "");
    let detail = raw.slice(0, 300);
    try {
      const parsed = JSON.parse(raw) as { message?: string };
      if (parsed?.message) detail = parsed.message;
    } catch {
      // ignore non-json
    }
    if (res.status === 403) {
      throw new Error(
        `Sem permissão no Azure DevOps (403): ${detail || "Verifique os escopos do PAT."}`
      );
    }
    if (res.status === 404) {
      throw new Error(
        `Recurso não encontrado no Azure DevOps (404): verifique Organização, Projeto, Time e Board. (${detail})`
      );
    }
    throw new Error(`Azure DevOps retornou HTTP ${res.status}: ${detail}`);
  }

  const raw = await res.text();
  const contentType = res.headers.get("content-type") || "";
  const trimmed = raw.trim();
  if (!trimmed) {
    return {} as T;
  }

  const looksLikeHtml =
    /^<!DOCTYPE/i.test(trimmed) ||
    /^<html/i.test(trimmed) ||
    trimmed.startsWith("<");

  if (looksLikeHtml) {
    throw new Error(
      "Token PAT do Azure DevOps inválido ou expirado: o Azure DevOps retornou uma página HTML de autenticação em vez de JSON. Abra 'Azure DevOps' e atualize o PAT."
    );
  }

  if (contentType && !contentType.toLowerCase().includes("json")) {
    throw new Error(
      "O Azure DevOps retornou uma resposta inesperada (não JSON). Tente novamente em instantes."
    );
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(
      "O Azure DevOps retornou uma resposta inválida (JSON malformado). Tente novamente em instantes."
    );
  }
}

export async function fetchAzureBoardMetadata(
  config: Pick<
    QaAzureDevOpsSettingsRow,
    "organization" | "project" | "team" | "board_name"
  >,
  pat: string
): Promise<AzureBoardMetadata> {
  const org = encodeURIComponent(config.organization.trim());
  const project = encodeURIComponent(config.project.trim());
  const team = encodeURIComponent(config.team.trim());

  const listUrl = `https://dev.azure.com/${org}/${project}/${team}/_apis/work/boards?api-version=7.1`;
  const boardsList = await azureFetch<{
    value: { id: string; name: string }[];
  }>(listUrl, pat);

  if (!boardsList.value || boardsList.value.length === 0) {
    throw new Error(
      `Nenhum board encontrado para o time "${config.team}" no projeto "${config.project}".`
    );
  }

  const targetBoard =
    boardsList.value.find(
      (b) => normalizeMatch(b.name) === normalizeMatch(config.board_name)
    ) ?? boardsList.value[0];

  const boardDetailUrl = `https://dev.azure.com/${org}/${project}/${team}/_apis/work/boards/${encodeURIComponent(
    targetBoard.id
  )}?api-version=7.1`;
  const detail = await azureFetch<{
    id: string;
    name: string;
    columns?: {
      id: string;
      name: string;
      itemLimit?: number;
      stateMappings?: Record<string, string>;
      columnType?: "incoming" | "inProgress" | "outgoing";
    }[];
    fields?: {
      columnField?: { referenceName?: string };
    };
  }>(boardDetailUrl, pat);

  const columns: AzureBoardColumnMeta[] = (detail.columns ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    columnType: c.columnType ?? "inProgress",
    itemLimit: c.itemLimit && c.itemLimit > 0 ? c.itemLimit : null,
    stateMappings: c.stateMappings ?? {},
  }));

  const wiTypeSet = new Set<string>();
  for (const col of columns) {
    for (const k of Object.keys(col.stateMappings)) {
      if (k) wiTypeSet.add(k);
    }
  }

  // Fetch team Area Path settings
  let defaultAreaPath = config.project.trim();
  let areaValues: { value: string; includeChildren: boolean }[] = [];
  try {
    const tfvUrl = `https://dev.azure.com/${org}/${project}/${team}/_apis/work/teamsettings/teamfieldvalues?api-version=7.1`;
    const tfv = await azureFetch<{
      defaultValue?: string;
      values?: { value: string; includeChildren?: boolean }[];
    }>(tfvUrl, pat);
    if (tfv.defaultValue) defaultAreaPath = tfv.defaultValue;
    if (Array.isArray(tfv.values)) {
      areaValues = tfv.values.map((v) => ({
        value: v.value,
        includeChildren: Boolean(v.includeChildren),
      }));
    }
  } catch {
    areaValues = [{ value: config.project.trim(), includeChildren: true }];
  }

  // Fetch current or backlog Iteration Path
  let defaultIterationPath = config.project.trim();
  try {
    const iterUrl = `https://dev.azure.com/${org}/${project}/${team}/_apis/work/teamsettings/iterations?$timeframe=current&api-version=7.1`;
    const iterRes = await azureFetch<{
      value?: { path?: string }[];
    }>(iterUrl, pat);
    if (iterRes.value?.[0]?.path) {
      defaultIterationPath = iterRes.value[0].path;
    } else {
      const tsUrl = `https://dev.azure.com/${org}/${project}/${team}/_apis/work/teamsettings?api-version=7.1`;
      const tsRes = await azureFetch<{
        backlogIteration?: { path?: string };
        defaultIteration?: { path?: string };
      }>(tsUrl, pat);
      defaultIterationPath =
        tsRes.defaultIteration?.path ||
        tsRes.backlogIteration?.path ||
        defaultIterationPath;
    }
  } catch {
    // keep project root fallback
  }

  return {
    boardId: detail.id,
    boardName: detail.name,
    columnFieldRef:
      detail.fields?.columnField?.referenceName || "System.BoardColumn",
    columns,
    workItemTypes: Array.from(wiTypeSet),
    defaultAreaPath,
    areaValues,
    defaultIterationPath,
  };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function encodeUrlPartSafe(v: string): string {
  return encodeURIComponent(v).replace(/\(/g, "%28").replace(/\)/g, "%29");
}

function buildAzureAttachmentProxyUrl(
  rawAzureUrl: string,
  fileName?: string
): string {
  const cleanUrl = rawAzureUrl.split("?")[0].trim();
  const namePart = fileName ? `&name=${encodeUrlPartSafe(fileName)}` : "";
  return `/api/azure-devops/attachment?url=${encodeUrlPartSafe(cleanUrl)}${namePart}`;
}

function extractAzureAttachmentGuid(url: string): string {
  const m = url.match(/\/_apis\/wit\/attachments\/([0-9a-f-]+)/i);
  if (m?.[1]) return m[1].toLowerCase();
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = (hash * 31 + url.charCodeAt(i)) >>> 0;
  }
  return `att-${hash.toString(36)}`;
}

function classifyAzureAttachment(fileName: string): {
  fileType: "image" | "video" | "file";
  mimeType: string;
} {
  const lower = (fileName || "").toLowerCase();
  if (/\.png$/.test(lower)) return { fileType: "image", mimeType: "image/png" };
  if (/\.jpe?g$/.test(lower)) return { fileType: "image", mimeType: "image/jpeg" };
  if (/\.gif$/.test(lower)) return { fileType: "image", mimeType: "image/gif" };
  if (/\.webp$/.test(lower)) return { fileType: "image", mimeType: "image/webp" };
  if (/\.bmp$/.test(lower)) return { fileType: "image", mimeType: "image/bmp" };
  if (/\.svg$/.test(lower)) return { fileType: "image", mimeType: "image/svg+xml" };
  if (/\.mp4$/.test(lower)) return { fileType: "video", mimeType: "video/mp4" };
  if (/\.webm$/.test(lower)) return { fileType: "video", mimeType: "video/webm" };
  if (/\.mov$/.test(lower)) return { fileType: "video", mimeType: "video/quicktime" };
  if (/\.pdf$/.test(lower)) return { fileType: "file", mimeType: "application/pdf" };
  if (/\.(txt|log)$/.test(lower)) return { fileType: "file", mimeType: "text/plain" };
  if (/\.json$/.test(lower)) return { fileType: "file", mimeType: "application/json" };
  if (/\.csv$/.test(lower)) return { fileType: "file", mimeType: "text/csv" };
  if (/\.(zip|rar|7z)$/.test(lower)) return { fileType: "file", mimeType: "application/zip" };
  return { fileType: "file", mimeType: "application/octet-stream" };
}

export function azureHtmlToMarkdown(html?: string | null): string {
  if (!html) return "";
  let rewritten = html;

  // Converte imagens do Azure DevOps para rota proxy autenticada e preserva data URIs e links externos
  rewritten = rewritten.replace(/<img\b([^>]*)>/gi, (full, attrs: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (!srcMatch?.[1]) return full;
    const cleanSrc = decodeHtmlEntities(srcMatch[1]).trim();
    if (cleanSrc.includes("/_apis/wit/attachments/")) {
      let fileName = "";
      try {
        const parsed = new URL(cleanSrc);
        fileName = parsed.searchParams.get("fileName")?.trim() || "";
      } catch {
        const matchName = cleanSrc.match(/[?&]fileName=([^&]+)/i);
        if (matchName?.[1]) {
          try {
            fileName = decodeURIComponent(matchName[1]).trim();
          } catch {
            fileName = matchName[1].trim();
          }
        }
      }
      const safeAlt = (fileName || "Print").replace(/"/g, "&quot;");
      const proxy = buildAzureAttachmentProxyUrl(cleanSrc, fileName);
      return `<img src="${escapeHtml(proxy)}" alt="${escapeHtml(safeAlt)}" style="max-width: 100%; border-radius: 8px;" />`;
    }
    if (cleanSrc.startsWith("data:image/")) {
      const compact = cleanSrc.replace(/\s+/g, "");
      return `<img src="${escapeHtml(compact)}" alt="Print" style="max-width: 100%; border-radius: 8px;" />`;
    }
    return full;
  });

  if (isRichHtml(rewritten)) {
    return sanitizeRichHtml(rewritten);
  }

  return decodeHtmlEntities(rewritten).trim();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function restoreAzureAttachmentProxyUrl(rawSrc: string): string {
  const trimmed = decodeHtmlEntities(rawSrc).trim();
  if (!trimmed.includes("/api/azure-devops/attachment")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, "https://quality-max.local");
    const origUrl = parsed.searchParams.get("url")?.trim();
    const fileName = parsed.searchParams.get("name")?.trim();
    if (!origUrl) return trimmed;
    if (fileName && !/[?&]fileName=/i.test(origUrl)) {
      return `${origUrl}${origUrl.includes("?") ? "&" : "?"}fileName=${encodeURIComponent(fileName)}`;
    }
    return origUrl;
  } catch {
    return trimmed;
  }
}

export function markdownToAzureHtml(markdown?: string | null): string {
  if (!markdown?.trim()) return "";

  if (isRichHtml(markdown)) {
    const sanitized = sanitizeRichHtml(markdown)
      .replace(/<!--QA_AUTO_START-->|<!--QA_AUTO_END-->/g, "")
      .trim();
    return sanitized.replace(/<img\b([^>]*)>/gi, (full, attrs: string) => {
      const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      if (!srcMatch?.[1]) return full;
      const restored = restoreAzureAttachmentProxyUrl(srcMatch[1]);
      if (restored === srcMatch[1]) return full;
      return full.replace(srcMatch[1], escapeHtml(restored));
    });
  }

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const htmlParts: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (imgMatch) {
      const alt = escapeHtml(imgMatch[1] || "Print QA");
      const url = escapeHtml(restoreAzureAttachmentProxyUrl(imgMatch[2]));
      htmlParts.push(
        `<p><img src="${url}" alt="${alt}" style="max-width:100%;border-radius:8px;" /></p>`
      );
      continue;
    }

    if (trimmed === QA_AUTO_BLOCK_START) {
      htmlParts.push(
        `<hr /><p><strong>Dados do Teste &amp; Checklist QA</strong></p>`
      );
      continue;
    }
    if (trimmed === QA_AUTO_BLOCK_END) {
      htmlParts.push(`<hr />`);
      continue;
    }
    if (!trimmed) {
      htmlParts.push(`<br />`);
      continue;
    }
    if (
      trimmed.startsWith("Tipo de tela:") ||
      trimmed.startsWith("Navegador:") ||
      trimmed.startsWith("Sistema testado:") ||
      trimmed.startsWith("Checklist:")
    ) {
      const colonIdx = trimmed.indexOf(":");
      const label = escapeHtml(trimmed.slice(0, colonIdx + 1));
      const rest = escapeHtml(trimmed.slice(colonIdx + 1));
      htmlParts.push(`<div><strong>${label}</strong>${rest}</div>`);
      continue;
    }
    htmlParts.push(`<div>${escapeHtml(rawLine)}</div>`);
  }

  return htmlParts.join("");
}

function mapAzurePriority(val: unknown): QaBoardPriority {
  const num = Number(val);
  if (num === 1) return "critica";
  if (num === 2) return "alta";
  if (num === 4) return "baixa";
  return "media";
}

function mapLocalPriorityToAzure(p: QaBoardPriority): number {
  if (p === "critica") return 1;
  if (p === "alta") return 2;
  if (p === "baixa") return 4;
  return 3;
}

function mapAzureTypeToLocal(wiType: string): QaBoardWorkItemType {
  const n = normalizeMatch(wiType);
  if (n.includes("bug")) return "bug";
  if (n.includes("feature") || n.includes("melhoria")) return "melhoria";
  if (n.includes("change") || n.includes("alterac")) return "alteracao";
  return "tarefa";
}

function escapeWiqlLiteral(val: string): string {
  return val.replace(/'/g, "''");
}

export async function fetchAzureBoardWorkItems(
  config: Pick<QaAzureDevOpsSettingsRow, "organization" | "project" | "team">,
  pat: string,
  boardMeta: AzureBoardMetadata
): Promise<AzureWorkItemParsed[]> {
  const org = encodeURIComponent(config.organization.trim());
  const project = encodeURIComponent(config.project.trim());
  const team = encodeURIComponent(config.team.trim());

  const conditions: string[] = [
    `[System.TeamProject] = @project`,
    `[System.State] <> 'Removed'`,
  ];

  if (boardMeta.workItemTypes.length > 0) {
    const typesIn = boardMeta.workItemTypes
      .map((t) => `'${escapeWiqlLiteral(t)}'`)
      .join(", ");
    conditions.push(`[System.WorkItemType] IN (${typesIn})`);
  }

  if (boardMeta.areaValues.length > 0) {
    const areaClauses = boardMeta.areaValues.map((a) =>
      a.includeChildren
        ? `[System.AreaPath] UNDER '${escapeWiqlLiteral(a.value)}'`
        : `[System.AreaPath] = '${escapeWiqlLiteral(a.value)}'`
    );
    conditions.push(`(${areaClauses.join(" OR ")})`);
  }

  const wiql = `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(
    " AND "
  )} ORDER BY [System.ChangedDate] DESC`;

  const wiqlUrl = `https://dev.azure.com/${org}/${project}/${team}/_apis/wit/wiql?api-version=7.1`;
  const wiqlRes = await azureFetch<{
    workItems?: { id: number }[];
  }>(wiqlUrl, pat, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: wiql }),
  });

  const ids = (wiqlRes.workItems ?? []).map((w) => w.id).slice(0, 200);
  if (ids.length === 0) return [];

  type RawAzureWorkItem = {
    id: number;
    rev?: number;
    _links?: { html?: { href?: string } };
    fields?: Record<string, unknown>;
    relations?: {
      rel?: string;
      url?: string;
      attributes?: {
        name?: string;
        resourceSize?: number;
      };
    }[];
  };

  const parseRawWorkItem = (wi: RawAzureWorkItem): AzureWorkItemParsed => {
    const f = wi.fields ?? {};
    const wiType = String(f["System.WorkItemType"] ?? "User Story");
    const rawDesc =
      normalizeMatch(wiType).includes("bug") &&
      typeof f["Microsoft.VSTS.TCM.ReproSteps"] === "string" &&
      String(f["Microsoft.VSTS.TCM.ReproSteps"]).trim()
        ? String(f["Microsoft.VSTS.TCM.ReproSteps"])
        : typeof f["System.Description"] === "string"
        ? String(f["System.Description"])
        : "";
    const rawAcceptance =
      typeof f["Microsoft.VSTS.Common.AcceptanceCriteria"] === "string"
        ? String(f["Microsoft.VSTS.Common.AcceptanceCriteria"])
        : "";

    const descHtml = azureHtmlToMarkdown(rawDesc);
    const acHtml = azureHtmlToMarkdown(rawAcceptance);
    const combinedDesc =
      descHtml && acHtml
        ? `${descHtml}<p><br /></p><p><strong>Critérios de Aceite:</strong></p>${acHtml}`
        : descHtml || acHtml;

    const attachments: AzureWorkItemAttachmentMeta[] = [];
    const childWorkItemIds: number[] = [];
    let parentFromRel: number | null = null;

    for (const rel of wi.relations ?? []) {
      if (rel.rel === "AttachedFile" && rel.url) {
        const fileName = rel.attributes?.name?.trim() || `anexo-${wi.id}`;
        const azureId = extractAzureAttachmentGuid(rel.url);
        const { fileType, mimeType } = classifyAzureAttachment(fileName);
        attachments.push({
          azureId,
          url: rel.url,
          proxyUrl: buildAzureAttachmentProxyUrl(rel.url, fileName),
          fileName,
          fileSize: Number(rel.attributes?.resourceSize ?? 0),
          fileType,
          mimeType,
        });
      } else if (rel.rel === "System.LinkTypes.Hierarchy-Forward" && rel.url) {
        const childId = Number(rel.url.split("/").pop());
        if (Number.isFinite(childId) && childId > 0) {
          childWorkItemIds.push(childId);
        }
      } else if (rel.rel === "System.LinkTypes.Hierarchy-Reverse" && rel.url) {
        const pid = Number(rel.url.split("/").pop());
        if (Number.isFinite(pid) && pid > 0) {
          parentFromRel = pid;
        }
      }
    }

    const parentFieldVal = Number(f["System.Parent"]);
    const isBugItem = normalizeMatch(wiType).includes("bug");
    const parentWorkItemId = isBugItem
      ? parentFromRel ??
        (Number.isFinite(parentFieldVal) && parentFieldVal > 0
          ? parentFieldVal
          : null)
      : null;

    const assigned = f["System.AssignedTo"] as
      | { displayName?: string; uniqueName?: string }
      | string
      | undefined;
    const assignedName =
      typeof assigned === "string" ? assigned : assigned?.displayName ?? "";
    const assignedEmail =
      typeof assigned === "object" && assigned?.uniqueName
        ? assigned.uniqueName
        : "";

    const qaResp = f["Custom.QAResponsavel"] as
      | { displayName?: string; uniqueName?: string }
      | string
      | undefined;
    const qaResponsibleName =
      typeof qaResp === "string" ? qaResp : qaResp?.displayName ?? "";
    const qaResponsibleEmail =
      typeof qaResp === "object" && qaResp?.uniqueName
        ? qaResp.uniqueName
        : "";

    const rawTags = typeof f["System.Tags"] === "string" ? f["System.Tags"] : "";
    const tags = rawTags
      .split(";")
      .map((t) => t.trim())
      .filter(Boolean);

    const boardColVal =
      (typeof f[boardMeta.columnFieldRef] === "string"
        ? String(f[boardMeta.columnFieldRef])
        : "") ||
      (typeof f["System.BoardColumn"] === "string"
        ? String(f["System.BoardColumn"])
        : "");

    const htmlUrl =
      wi._links?.html?.href ||
      `https://dev.azure.com/${org}/${project}/_workitems/edit/${wi.id}`;

    return {
      id: wi.id,
      rev: wi.rev ?? 1,
      url: htmlUrl,
      workItemType: wiType,
      title: String(f["System.Title"] ?? `Item #${wi.id}`),
      description: combinedDesc,
      state: String(f["System.State"] ?? ""),
      boardColumn: boardColVal,
      tags,
      priority: mapAzurePriority(f["Microsoft.VSTS.Common.Priority"]),
      severity:
        typeof f["Microsoft.VSTS.Common.Severity"] === "string"
          ? String(f["Microsoft.VSTS.Common.Severity"])
          : "3 - Medium",
      assignedName,
      assignedEmail,
      qaResponsibleName,
      qaResponsibleEmail,
      parentWorkItemId,
      childWorkItemIds,
      createdDate: String(f["System.CreatedDate"] ?? new Date().toISOString()),
      changedDate: String(f["System.ChangedDate"] ?? new Date().toISOString()),
      attachments,
    };
  };

  const parsedItems: AzureWorkItemParsed[] = [];
  const seenIds = new Set<number>();

  const primaryChunks: number[][] = [];
  for (let i = 0; i < ids.length; i += 100) {
    primaryChunks.push(ids.slice(i, i + 100));
  }
  const primaryBatches = await Promise.all(
    primaryChunks.map((chunk) => {
      const batchUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems?ids=${chunk.join(
        ","
      )}&$expand=all&errorPolicy=Omit&api-version=7.1`;
      return azureFetch<{ value?: RawAzureWorkItem[] }>(batchUrl, pat);
    })
  );
  for (const batch of primaryBatches) {
    for (const wi of batch.value ?? []) {
      seenIds.add(wi.id);
      parsedItems.push(parseRawWorkItem(wi));
    }
  }

  // Busca Child Bugs vinculados via Hierarchy-Forward às Stories/Cards do Board (somente leitura)
  const missingChildIds = Array.from(
    new Set(
      parsedItems
        .flatMap((it) => it.childWorkItemIds)
        .filter((cid) => !seenIds.has(cid))
    )
  ).slice(0, 200);

  const childChunks: number[][] = [];
  for (let i = 0; i < missingChildIds.length; i += 100) {
    childChunks.push(missingChildIds.slice(i, i + 100));
  }
  const childBatches = await Promise.all(
    childChunks.map((chunk) => {
      const batchUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems?ids=${chunk.join(
        ","
      )}&$expand=all&errorPolicy=Omit&api-version=7.1`;
      return azureFetch<{ value?: RawAzureWorkItem[] }>(batchUrl, pat).catch(
        () => ({ value: [] as RawAzureWorkItem[] })
      );
    })
  );
  for (const batch of childBatches) {
    for (const wi of batch.value ?? []) {
      const f = wi.fields ?? {};
      const wiType = String(f["System.WorkItemType"] ?? "");
      const wiState = String(f["System.State"] ?? "");
      if (
        normalizeMatch(wiType).includes("bug") &&
        normalizeMatch(wiState) !== "removed"
      ) {
        seenIds.add(wi.id);
        parsedItems.push(parseRawWorkItem(wi));
      }
    }
  }

  return parsedItems;
}

function pickColorForAzureColumn(azCol: AzureBoardColumnMeta): string {
  const n = normalizeMatch(azCol.name);
  if (/reprovad|block|impedid/.test(n)) {
    return "#E11D48";
  }
  if (/aguardando\s*publica/.test(n)) {
    return "#0D9488";
  }
  if (/validac.*po|\bpo\b/.test(n)) {
    return "#0EA5E9";
  }
  if (/aprovad/.test(n)) {
    return "#10B981";
  }
  if (
    azCol.columnType === "outgoing" ||
    /publicad|done|closed|resolvid|concluid/.test(n)
  ) {
    return "#059669";
  }
  if (/aguardando\s*test/.test(n)) {
    return "#D97706";
  }
  if (/em\s*test|test|qa|homolog/.test(n)) {
    return "#7C3AED";
  }
  if (/code\s*review|review/.test(n)) {
    return "#6366F1";
  }
  if (
    azCol.columnType === "incoming" ||
    /a\s*fazer|new|todo|backlog/.test(n)
  ) {
    return "#64748B";
  }
  return "#0052A5";
}

function matchDeveloperId(
  assignedName: string,
  assignedEmail: string,
  developers: QaDeveloper[]
): string | null {
  if (!assignedName && !assignedEmail) return null;
  const emailNorm = normalizeMatch(assignedEmail);
  const nameNorm = normalizeMatch(assignedName);

  if (emailNorm) {
    const byEmail = developers.find(
      (d) => d.email && normalizeMatch(d.email) === emailNorm
    );
    if (byEmail) return byEmail.id;
  }
  if (nameNorm) {
    const byExact = developers.find((d) => normalizeMatch(d.name) === nameNorm);
    if (byExact) return byExact.id;
    const byPartial = developers.find(
      (d) =>
        nameNorm.includes(normalizeMatch(d.name)) ||
        normalizeMatch(d.name).includes(nameNorm)
    );
    if (byPartial) return byPartial.id;
  }
  return null;
}

function resolveLocalColumnForAzureItem(
  item: AzureWorkItemParsed,
  columns: QaBoardColumn[]
): QaBoardColumn {
  if (item.boardColumn) {
    const colNorm = normalizeMatch(item.boardColumn);
    const byAzName = columns.find(
      (c) =>
        (c.azure_column_name &&
          normalizeMatch(c.azure_column_name) === colNorm) ||
        normalizeMatch(c.title) === colNorm
    );
    if (byAzName) return byAzName;
  }

  if (item.state) {
    const stateNorm = normalizeMatch(item.state);
    const byMapping = columns.find((c) => {
      const mappings = c.azure_state_mappings ?? {};
      const mapped =
        mappings[item.workItemType] ??
        Object.entries(mappings).find(
          ([k]) => normalizeMatch(k) === normalizeMatch(item.workItemType)
        )?.[1];
      return mapped && normalizeMatch(mapped) === stateNorm;
    });
    if (byMapping) return byMapping;

    const byAnyMapping = columns.find((c) =>
      Object.values(c.azure_state_mappings ?? {}).some(
        (v) => normalizeMatch(v) === stateNorm
      )
    );
    if (byAnyMapping) return byAnyMapping;
  }

  return columns[0];
}

async function applyAzureOptionalFieldPatches(
  patchUrl: string,
  pat: string,
  optionalOps: { op: "add" | "replace"; path: string; value: unknown }[]
): Promise<{ rev?: number; fields?: Record<string, unknown> } | null> {
  let latest: { rev?: number; fields?: Record<string, unknown> } | null = null;
  for (const op of optionalOps) {
    try {
      latest = await azureFetch<{
        rev?: number;
        fields?: Record<string, unknown>;
      }>(patchUrl, pat, {
        method: "PATCH",
        headers: { "Content-Type": "application/json-patch+json" },
        body: JSON.stringify([op]),
      });
    } catch {
      // ignore individual optional field rejections so others still apply
    }
  }
  return latest;
}

async function applyAzureColumnAndStateMove(params: {
  patchUrl: string;
  pat: string;
  boardMeta: AzureBoardMetadata;
  targetColumn: QaBoardColumn;
  workItemType: string;
  initialRev: number;
  initialState: string;
  initialBoardCol: string;
}): Promise<{ rev: number; state: string; boardColumn: string }> {
  const {
    patchUrl,
    pat,
    boardMeta,
    targetColumn,
    workItemType,
    initialRev,
    initialState,
    initialBoardCol,
  } = params;

  let finalRev = initialRev;
  let finalState = initialState;
  let finalBoardCol = initialBoardCol;

  const azCol =
    boardMeta.columns.find(
      (c) =>
        (targetColumn.azure_column_id && c.id === targetColumn.azure_column_id) ||
        normalizeMatch(c.name) === normalizeMatch(targetColumn.title)
    ) ?? null;

  if (!azCol) {
    return { rev: finalRev, state: finalState, boardColumn: finalBoardCol };
  }

  const targetState =
    azCol.stateMappings[workItemType] ??
    Object.entries(azCol.stateMappings).find(
      ([k]) => normalizeMatch(k) === normalizeMatch(workItemType)
    )?.[1];

  const moveOps: { op: "add" | "replace"; path: string; value: unknown }[] = [];
  if (targetState && normalizeMatch(targetState) !== normalizeMatch(finalState)) {
    moveOps.push({
      op: "replace",
      path: "/fields/System.State",
      value: targetState,
    });
  }
  if (
    boardMeta.columnFieldRef &&
    normalizeMatch(azCol.name) !== normalizeMatch(finalBoardCol)
  ) {
    moveOps.push({
      op: "add",
      path: `/fields/${boardMeta.columnFieldRef}`,
      value: azCol.name,
    });
  }

  if (moveOps.length === 0) {
    return { rev: finalRev, state: finalState, boardColumn: finalBoardCol };
  }

  const applySingle = async (op: {
    op: "add" | "replace";
    path: string;
    value: unknown;
  }) => {
    const res = await azureFetch<{
      rev?: number;
      fields?: Record<string, unknown>;
    }>(patchUrl, pat, {
      method: "PATCH",
      headers: { "Content-Type": "application/json-patch+json" },
      body: JSON.stringify([op]),
    });
    finalRev = res.rev ?? finalRev;
    finalState = String(res.fields?.["System.State"] ?? finalState);
    finalBoardCol = String(
      res.fields?.[boardMeta.columnFieldRef] ??
        res.fields?.["System.BoardColumn"] ??
        azCol.name
    );
  };

  try {
    const moved = await azureFetch<{
      rev?: number;
      fields?: Record<string, unknown>;
    }>(patchUrl, pat, {
      method: "PATCH",
      headers: { "Content-Type": "application/json-patch+json" },
      body: JSON.stringify(moveOps),
    });
    finalRev = moved.rev ?? finalRev;
    finalState = String(moved.fields?.["System.State"] ?? finalState);
    finalBoardCol = String(
      moved.fields?.[boardMeta.columnFieldRef] ??
        moved.fields?.["System.BoardColumn"] ??
        azCol.name
    );
  } catch {
    for (const op of moveOps) {
      try {
        await applySingle(op);
      } catch {
        // ignore individual state/column transition blocks
      }
    }
  }

  return { rev: finalRev, state: finalState, boardColumn: finalBoardCol };
}

export async function createAzureWorkItemFromCard(params: {
  config: QaAzureDevOpsSettingsRow;
  pat: string;
  boardMeta: AzureBoardMetadata;
  card: QaBoardCard;
  targetColumn?: QaBoardColumn | null;
  parentAzureWorkItemId?: number | null;
  assignedEmail?: string | null;
}): Promise<{
  id: number;
  rev: number;
  url: string;
  workItemType: string;
  state: string;
  boardColumn: string;
}> {
  const {
    config,
    pat,
    boardMeta,
    card,
    targetColumn,
    parentAzureWorkItemId,
    assignedEmail,
  } = params;
  // REGRA DE SEGURANÇA: nunca recria um card que já existe no Azure DevOps
  if (card.azure_origin === "azure" || card.azure_work_item_id != null) {
    throw new Error(
      "Este card já está vinculado ou originado no Azure DevOps e não pode ser recriado."
    );
  }

  const org = encodeURIComponent(config.organization.trim());
  const project = encodeURIComponent(config.project.trim());

  const effectiveParentId =
    parentAzureWorkItemId ?? card.azure_parent_work_item_id ?? null;
  const isChildBug =
    effectiveParentId != null || Boolean(card.parent_card_id);

  // Apenas Bugs filhos (lançados dentro de um card) criam Work Item "Bug" no DevOps; cards raiz usam o tipo padrão do board (User Story)
  const desiredType = isChildBug
    ? config.bug_work_item_type || "Bug"
    : config.default_work_item_type || "User Story";

  const matchedBoardType = isChildBug
    ? desiredType
    : boardMeta.workItemTypes.find(
        (t) => normalizeMatch(t) === normalizeMatch(desiredType)
      ) ??
      boardMeta.workItemTypes[0] ??
      desiredType;

  let areaPath = boardMeta.defaultAreaPath;
  let iterationPath = boardMeta.defaultIterationPath;
  let parentCanonicalUrl: string | null = null;

  if (effectiveParentId != null) {
    try {
      const parentInfo = await fetchAzureWorkItemHierarchyInfo(
        config,
        pat,
        effectiveParentId
      );
      areaPath = parentInfo.areaPath || areaPath;
      iterationPath = parentInfo.iterationPath || iterationPath;
      parentCanonicalUrl = parentInfo.canonicalUrl;
    } catch {
      parentCanonicalUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workItems/${effectiveParentId}`;
    }
  }

  const htmlBody = markdownToAzureHtml(card.description);
  const isBug = normalizeMatch(matchedBoardType).includes("bug");
  const descFieldPath = isBug
    ? "/fields/Microsoft.VSTS.TCM.ReproSteps"
    : "/fields/System.Description";
  const qaIdentity = (
    card.qa_responsible_email ||
    card.qa_responsible_name ||
    ""
  ).trim();

  const buildOptionalOps = (): {
    op: "add";
    path: string;
    value: unknown;
  }[] => {
    const optional: { op: "add"; path: string; value: unknown }[] = [
      {
        op: "add",
        path: "/fields/Microsoft.VSTS.Common.Priority",
        value: mapLocalPriorityToAzure(card.priority),
      },
    ];
    if (isBug && card.severity) {
      optional.push({
        op: "add",
        path: "/fields/Microsoft.VSTS.Common.Severity",
        value: card.severity,
      });
    }
    if (qaIdentity) {
      optional.push({
        op: "add",
        path: "/fields/Custom.QAResponsavel",
        value: qaIdentity,
      });
    }
    if (assignedEmail?.trim()) {
      optional.push({
        op: "add",
        path: "/fields/System.AssignedTo",
        value: assignedEmail.trim(),
      });
    }
    return optional;
  };

  const buildOps = (includeOptionals: boolean, descPath: string) => {
    const ops: { op: "add"; path: string; value: unknown }[] = [
      { op: "add", path: "/fields/System.Title", value: card.title.trim() },
    ];
    if (htmlBody) {
      ops.push({ op: "add", path: descPath, value: htmlBody });
    }
    if (areaPath) {
      ops.push({
        op: "add",
        path: "/fields/System.AreaPath",
        value: areaPath,
      });
    }
    if (iterationPath) {
      ops.push({
        op: "add",
        path: "/fields/System.IterationPath",
        value: iterationPath,
      });
    }
    const cleanTags = Array.from(
      new Set(
        [...(card.tags ?? []), "QualityMax QA"].filter(
          (t) => Boolean(t) && t !== "Azure DevOps"
        )
      )
    );
    if (cleanTags.length > 0) {
      ops.push({
        op: "add",
        path: "/fields/System.Tags",
        value: cleanTags.join("; "),
      });
    }
    if (parentCanonicalUrl) {
      ops.push({
        op: "add",
        path: "/relations/-",
        value: {
          rel: "System.LinkTypes.Hierarchy-Reverse",
          url: parentCanonicalUrl,
          attributes: { name: "Parent" },
        },
      });
    }
    if (includeOptionals) {
      ops.push(...buildOptionalOps());
    }
    return ops;
  };

  const createUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems/$${encodeURIComponent(
    matchedBoardType
  )}?api-version=7.1`;

  let createdWi: {
    id: number;
    rev?: number;
    _links?: { html?: { href?: string } };
    fields?: Record<string, unknown>;
  };

  try {
    createdWi = await azureFetch(createUrl, pat, {
      method: "POST",
      headers: { "Content-Type": "application/json-patch+json" },
      body: JSON.stringify(buildOps(true, descFieldPath)),
    });
  } catch {
    createdWi = await azureFetch(createUrl, pat, {
      method: "POST",
      headers: { "Content-Type": "application/json-patch+json" },
      body: JSON.stringify(buildOps(false, descFieldPath)),
    });
    const createdPatchUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems/${createdWi.id}?api-version=7.1`;
    const optRes = await applyAzureOptionalFieldPatches(
      createdPatchUrl,
      pat,
      buildOptionalOps()
    );
    if (optRes?.rev) createdWi.rev = optRes.rev;
  }

  let finalRev = createdWi.rev ?? 1;
  let finalState = String(createdWi.fields?.["System.State"] ?? "");
  let finalBoardCol = String(
    createdWi.fields?.[boardMeta.columnFieldRef] ??
      createdWi.fields?.["System.BoardColumn"] ??
      ""
  );

  if (targetColumn && !isChildBug) {
    const patchUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems/${createdWi.id}?api-version=7.1`;
    const moved = await applyAzureColumnAndStateMove({
      patchUrl,
      pat,
      boardMeta,
      targetColumn,
      workItemType: matchedBoardType,
      initialRev: finalRev,
      initialState: finalState,
      initialBoardCol: finalBoardCol,
    });
    finalRev = moved.rev;
    finalState = moved.state;
    finalBoardCol = moved.boardColumn;
  }

  const htmlUrl =
    createdWi._links?.html?.href ||
    `https://dev.azure.com/${org}/${project}/_workitems/edit/${createdWi.id}`;

  return {
    id: createdWi.id,
    rev: finalRev,
    url: htmlUrl,
    workItemType: matchedBoardType,
    state: finalState,
    boardColumn: finalBoardCol,
  };
}

export async function updateAzureWorkItemFromQualityMaxCard(params: {
  config: QaAzureDevOpsSettingsRow;
  pat: string;
  boardMeta: AzureBoardMetadata;
  card: QaBoardCard;
  targetColumn?: QaBoardColumn | null;
  assignedEmail?: string | null;
  mode?: "full" | "column_only";
}): Promise<{
  id: number;
  rev: number;
  url: string;
  workItemType: string;
  state: string;
  boardColumn: string;
}> {
  const {
    config,
    pat,
    boardMeta,
    card,
    targetColumn,
    assignedEmail,
    mode = "full",
  } = params;

  if (card.azure_work_item_id == null) {
    throw new Error(
      "Este card ainda não possui vínculo com o Azure DevOps."
    );
  }

  const org = encodeURIComponent(config.organization.trim());
  const project = encodeURIComponent(config.project.trim());
  const wiType =
    card.azure_work_item_type ||
    (card.work_item_type === "bug"
      ? config.bug_work_item_type || "Bug"
      : config.default_work_item_type || "User Story");

  const patchUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems/${card.azure_work_item_id}?api-version=7.1`;

  let finalRev = card.azure_rev ?? 1;
  let finalState = card.azure_state ?? "";
  let finalBoardCol = card.azure_board_column ?? "";
  let latestHtmlHref = "";

  if (mode !== "column_only") {
    const isBug = normalizeMatch(wiType).includes("bug");
    const descFieldPath = isBug
      ? "/fields/Microsoft.VSTS.TCM.ReproSteps"
      : "/fields/System.Description";
    const htmlBody = markdownToAzureHtml(card.description);
    const qaIdentity = (
      card.qa_responsible_email ||
      card.qa_responsible_name ||
      ""
    ).trim();

    const baseTags = (card.tags ?? []).filter(
      (t) => Boolean(t) && t !== "Azure DevOps"
    );
    const cleanTags = Array.from(
      new Set(
        card.azure_origin === "qualitymax"
          ? [...baseTags, "QualityMax QA"]
          : baseTags
      )
    );

    const buildOptionalOps = (): {
      op: "add" | "replace";
      path: string;
      value: unknown;
    }[] => {
      const optional: { op: "add" | "replace"; path: string; value: unknown }[] =
        [
          {
            op: "add",
            path: "/fields/Microsoft.VSTS.Common.Priority",
            value: mapLocalPriorityToAzure(card.priority),
          },
        ];
      if (isBug && card.severity) {
        optional.push({
          op: "add",
          path: "/fields/Microsoft.VSTS.Common.Severity",
          value: card.severity,
        });
      }
      if (qaIdentity) {
        optional.push({
          op: "add",
          path: "/fields/Custom.QAResponsavel",
          value: qaIdentity,
        });
      }
      if (assignedEmail?.trim()) {
        optional.push({
          op: "add",
          path: "/fields/System.AssignedTo",
          value: assignedEmail.trim(),
        });
      }
      return optional;
    };

    const buildOps = (includeOptionals: boolean, descPath: string) => {
      const ops: { op: "add" | "replace"; path: string; value: unknown }[] = [
        { op: "replace", path: "/fields/System.Title", value: card.title.trim() },
        { op: "add", path: descPath, value: htmlBody },
      ];
      if (cleanTags.length > 0) {
        ops.push({
          op: "add",
          path: "/fields/System.Tags",
          value: cleanTags.join("; "),
        });
      }
      if (includeOptionals) {
        ops.push(...buildOptionalOps());
      }
      return ops;
    };

    let patchedWi: {
      id: number;
      rev?: number;
      _links?: { html?: { href?: string } };
      fields?: Record<string, unknown>;
    };

    try {
      patchedWi = await azureFetch(patchUrl, pat, {
        method: "PATCH",
        headers: { "Content-Type": "application/json-patch+json" },
        body: JSON.stringify(buildOps(true, descFieldPath)),
      });
    } catch {
      patchedWi = await azureFetch(patchUrl, pat, {
        method: "PATCH",
        headers: { "Content-Type": "application/json-patch+json" },
        body: JSON.stringify(buildOps(false, descFieldPath)),
      });
      const optRes = await applyAzureOptionalFieldPatches(
        patchUrl,
        pat,
        buildOptionalOps()
      );
      if (optRes?.rev) patchedWi.rev = optRes.rev;
    }

    finalRev = patchedWi.rev ?? finalRev;
    finalState = String(patchedWi.fields?.["System.State"] ?? finalState);
    finalBoardCol = String(
      patchedWi.fields?.[boardMeta.columnFieldRef] ??
        patchedWi.fields?.["System.BoardColumn"] ??
        finalBoardCol
    );
    latestHtmlHref = patchedWi._links?.html?.href || "";
  }

  if (
    targetColumn &&
    card.azure_parent_work_item_id == null &&
    !card.parent_card_id
  ) {
    const moved = await applyAzureColumnAndStateMove({
      patchUrl,
      pat,
      boardMeta,
      targetColumn,
      workItemType: wiType,
      initialRev: finalRev,
      initialState: finalState,
      initialBoardCol: finalBoardCol,
    });
    finalRev = moved.rev;
    finalState = moved.state;
    finalBoardCol = moved.boardColumn;
  }

  const htmlUrl =
    card.azure_work_item_url ||
    latestHtmlHref ||
    `https://dev.azure.com/${org}/${project}/_workitems/edit/${card.azure_work_item_id}`;

  return {
    id: card.azure_work_item_id,
    rev: finalRev,
    url: htmlUrl,
    workItemType: wiType,
    state: finalState,
    boardColumn: finalBoardCol,
  };
}

/**
 * Envia anexos locais (PDFs, documentos, imagens, vídeos) de um card criado pelo Quality Max
 * para o Work Item correspondente no Azure DevOps, evitando duplicações pelo nome.
 */
export async function syncLocalAttachmentsToAzureWorkItem(params: {
  config: Pick<QaAzureDevOpsSettingsRow, "organization" | "project">;
  pat: string;
  workItemId: number;
  attachments: {
    id: string;
    file_name: string;
    public_url: string;
    storage_path: string;
  }[];
}): Promise<number> {
  const { config, pat, workItemId, attachments } = params;
  const localAtts = attachments.filter(
    (a) =>
      a.public_url &&
      a.storage_path &&
      !a.storage_path.startsWith("azure:")
  );
  if (localAtts.length === 0) return 0;

  const org = encodeURIComponent(config.organization.trim());
  const project = encodeURIComponent(config.project.trim());
  const wiUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems/${workItemId}?$expand=relations&api-version=7.1`;

  const wi = await azureFetch<{
    relations?: { rel?: string; attributes?: { name?: string } }[];
  }>(wiUrl, pat);

  const existingNames = new Set(
    (wi.relations ?? [])
      .filter((r) => r.rel === "AttachedFile")
      .map((r) => (r.attributes?.name || "").trim().toLowerCase())
      .filter(Boolean)
  );

  const relationsOps: { op: "add"; path: string; value: unknown }[] = [];

  for (const att of localAtts) {
    const cleanName = (att.file_name || "anexo.pdf").trim();
    if (existingNames.has(cleanName.toLowerCase())) continue;

    try {
      const fileRes = await fetch(att.public_url, { cache: "no-store" });
      if (!fileRes.ok) continue;
      const bytes = await fileRes.arrayBuffer();
      if (!bytes || bytes.byteLength === 0) continue;

      const uploadUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/attachments?fileName=${encodeURIComponent(
        cleanName
      )}&api-version=7.1`;
      const auth = Buffer.from(`:${pat}`).toString("base64");
      const upRes = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/octet-stream",
        },
        body: Buffer.from(bytes),
        cache: "no-store",
      });
      if (!upRes.ok) continue;

      const uploaded = (await upRes.json()) as { id?: string; url?: string };
      if (!uploaded?.url) continue;

      existingNames.add(cleanName.toLowerCase());
      relationsOps.push({
        op: "add",
        path: "/relations/-",
        value: {
          rel: "AttachedFile",
          url: uploaded.url,
          attributes: { comment: "Anexo Quality Max QA" },
        },
      });
    } catch {
      // ignora erro pontual de upload sem travar o salvamento do card
    }
  }

  if (relationsOps.length === 0) return 0;

  const patchUrl = `https://dev.azure.com/${org}/${project}/_apis/wit/workitems/${workItemId}?api-version=7.1`;
  await azureFetch(patchUrl, pat, {
    method: "PATCH",
    headers: { "Content-Type": "application/json-patch+json" },
    body: JSON.stringify(relationsOps),
  });

  return relationsOps.length;
}

export async function syncAzureDevOpsBoard(options?: {
  pushLocalPending?: boolean;
}): Promise<{
  boardName: string;
  columnsSynced: number;
  columnsCreated: number;
  cardsImported: number;
  cardsUpdated: number;
  cardsPushed: number;
  cardsUnlinked: number;
  attachmentsImported: number;
  screensLinked: number;
}> {
  const config = await loadAzureSettingsRow({ bypassCache: true });
  const { pat } = resolveEffectivePat(config);
  if (!pat) {
    throw new Error(
      "Token PAT do Azure DevOps não configurado. Abra 'Azure DevOps' no Board para informar seu PAT."
    );
  }

  const now = new Date().toISOString();

  try {
    const boardMeta = await fetchAzureBoardMetadata(config, pat);

    const [colsRes, cardsRes, devsRes, attsRes, customNodesRes, hiddenRes] =
      await Promise.all([
        supabase
          .from("qa_board_columns")
          .select("*")
          .order("position", { ascending: true }),
        supabase.from("qa_board_cards").select("*"),
        supabase.from("qa_developers").select("*"),
        supabase
          .from("qa_board_card_attachments")
          .select("id, card_id, storage_path"),
        supabase.from("qa_custom_nodes").select("*"),
        supabase.from("qa_hidden_screens").select("screen_key"),
      ]);

    if (colsRes.error) throw colsRes.error;
    if (cardsRes.error) throw cardsRes.error;
    if (devsRes.error) throw devsRes.error;
    if (attsRes.error) throw attsRes.error;
    if (customNodesRes.error) throw customNodesRes.error;

    const existingCols = (colsRes.data ?? []) as QaBoardColumn[];
    const existingCards = (cardsRes.data ?? []) as QaBoardCard[];
    const developers = (devsRes.data ?? []) as QaDeveloper[];
    const hiddenKeys = hiddenRes.error
      ? []
      : ((hiddenRes.data ?? []) as { screen_key: string }[]).map(
          (h) => h.screen_key
        );
    const { allScreens } = buildMergedNavigation(
      (customNodesRes.data ?? []) as QaCustomNode[],
      hiddenKeys
    );
    const existingAttKeys = new Set<string>(
      (attsRes.data ?? []).map(
        (r: { card_id: string; storage_path: string }) =>
          `${r.card_id}::${r.storage_path}`
      )
    );

    const workItemsPromise = fetchAzureBoardWorkItems(config, pat, boardMeta);

    let columnsCreated = 0;
    let columnsSynced = 0;
    let columnsChanged = false;
    const syncedLocalColIds = new Set<string>();
    const colOps: Promise<void>[] = [];

    for (let idx = 0; idx < boardMeta.columns.length; idx++) {
      const azCol = boardMeta.columns[idx];
      const targetPos = idx + 1;
      const targetIsDone = azCol.columnType === "outgoing";
      const matched =
        existingCols.find((c) => c.azure_column_id === azCol.id) ??
        existingCols.find(
          (c) => normalizeMatch(c.title) === normalizeMatch(azCol.name)
        );

      if (matched) {
        syncedLocalColIds.add(matched.id);
        const colDirty =
          matched.title !== azCol.name ||
          (matched.wip_limit ?? null) !== (azCol.itemLimit ?? null) ||
          matched.position !== targetPos ||
          Boolean(matched.is_done) !== targetIsDone ||
          matched.azure_column_id !== azCol.id ||
          matched.azure_column_name !== azCol.name ||
          matched.azure_column_type !== azCol.columnType ||
          JSON.stringify(matched.azure_state_mappings ?? {}) !==
            JSON.stringify(azCol.stateMappings ?? {});

        if (colDirty) {
          columnsChanged = true;
          colOps.push(
            (async () => {
              const { error: updColErr } = await supabase
                .from("qa_board_columns")
                .update({
                  title: azCol.name,
                  wip_limit: azCol.itemLimit,
                  position: targetPos,
                  is_done: targetIsDone,
                  azure_column_id: azCol.id,
                  azure_column_name: azCol.name,
                  azure_column_type: azCol.columnType,
                  azure_state_mappings: azCol.stateMappings,
                  updated_at: now,
                })
                .eq("id", matched.id);
              if (updColErr) throw updColErr;
            })()
          );
        }
        columnsSynced++;
      } else {
        columnsChanged = true;
        colOps.push(
          (async () => {
            const { data: newCol, error: insColErr } = await supabase
              .from("qa_board_columns")
              .insert({
                title: azCol.name,
                slug: slugifyColumn(azCol.name),
                color: pickColorForAzureColumn(azCol),
                wip_limit: azCol.itemLimit,
                position: targetPos,
                is_done: targetIsDone,
                azure_column_id: azCol.id,
                azure_column_name: azCol.name,
                azure_column_type: azCol.columnType,
                azure_state_mappings: azCol.stateMappings,
              })
              .select("*")
              .single();
            if (insColErr) throw insColErr;
            const createdCol = newCol as QaBoardColumn;
            existingCols.push(createdCol);
            syncedLocalColIds.add(createdCol.id);
            columnsCreated++;
          })()
        );
      }
    }

    if (colOps.length > 0) {
      await Promise.all(colOps);
    }

    // Mantém eventuais colunas locais manuais sem excluí-las, posicionando-as após as colunas do DevOps
    let extraPos = boardMeta.columns.length + 1;
    const extraOps: Promise<void>[] = [];
    for (const col of existingCols) {
      if (!col.azure_column_id && !syncedLocalColIds.has(col.id)) {
        if (col.position !== extraPos) {
          columnsChanged = true;
          const nextExtraPos = extraPos;
          extraOps.push(
            (async () => {
              const { error: extraErr } = await supabase
                .from("qa_board_columns")
                .update({ position: nextExtraPos, updated_at: now })
                .eq("id", col.id);
              if (extraErr) throw extraErr;
            })()
          );
        }
        extraPos += 1;
      }
    }
    if (extraOps.length > 0) {
      await Promise.all(extraOps);
    }

    // Re-fetch columns apenas se houve mudança de colunas; caso contrário usa cache ordenado em memória
    let allCols: QaBoardColumn[];
    if (columnsChanged) {
      const { data: freshColsData, error: freshColsErr } = await supabase
        .from("qa_board_columns")
        .select("*")
        .order("position", { ascending: true });
      if (freshColsErr) throw freshColsErr;
      allCols = (freshColsData ?? []) as QaBoardColumn[];
    } else {
      allCols = [...existingCols].sort((a, b) => a.position - b.position);
    }

    const workItems = await workItemsPromise;
    const colById = new Map(allCols.map((c) => [c.id, c]));
    const cardByAzureId = new Map<number, QaBoardCard>();
    for (const c of existingCards) {
      if (c.azure_work_item_id != null) {
        cardByAzureId.set(c.azure_work_item_id, c);
      }
    }

    let cardsImported = 0;
    let cardsUpdated = 0;
    let cardsPushed = 0;
    let cardsUnlinked = 0;
    let screensLinked = 0;
    const handledQualityMaxIds = new Set<string>();

    const unlinkDeletedAzureCard = async (card: QaBoardCard) => {
      const deletedId = card.azure_work_item_id;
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
        summary: `Vínculo com Azure DevOps #${deletedId} removido automaticamente (item excluído ou inacessível no DevOps)`,
        developer_id: card.developer_id,
        changed_by: "Azure Sync",
      });
      cardsUnlinked++;
    };
    const attachmentsToInsert: {
      card_id: string;
      file_name: string;
      file_type: "image" | "video" | "file";
      mime_type: string;
      file_size: number;
      storage_path: string;
      public_url: string;
    }[] = [];

    const queueMissingAttachments = (
      cardId: string,
      atts: AzureWorkItemAttachmentMeta[]
    ) => {
      for (const att of atts) {
        const storagePath = `azure:${att.azureId}`;
        const key = `${cardId}::${storagePath}`;
        if (existingAttKeys.has(key)) continue;
        existingAttKeys.add(key);
        attachmentsToInsert.push({
          card_id: cardId,
          file_name: att.fileName,
          file_type: att.fileType,
          mime_type: att.mimeType,
          file_size: att.fileSize,
          storage_path: storagePath,
          public_url: att.proxyUrl,
        });
      }
    };

    // Processa primeiro itens raiz e depois Child Bugs para garantir vínculo com parent_card_id local
    const orderedWorkItems = [...workItems].sort((a, b) => {
      const ap = a.parentWorkItemId ? 1 : 0;
      const bp = b.parentWorkItemId ? 1 : 0;
      return ap - bp;
    });

    for (const wi of orderedWorkItems) {
      const parentLocalCard = wi.parentWorkItemId
        ? cardByAzureId.get(wi.parentWorkItemId) ?? null
        : null;
      const isChildBug = normalizeMatch(wi.workItemType).includes("bug") && parentLocalCard != null;
      const targetCol = isChildBug
        ? colById.get(parentLocalCard.column_id) ??
          resolveLocalColumnForAzureItem(wi, allCols)
        : !wi.boardColumn && parentLocalCard
        ? colById.get(parentLocalCard.column_id) ??
          resolveLocalColumnForAzureItem(wi, allCols)
        : resolveLocalColumnForAzureItem(wi, allCols);
      const devId = matchDeveloperId(
        wi.assignedName,
        wi.assignedEmail,
        developers
      );
      const existing = cardByAzureId.get(wi.id);
      const plainDesc = richTextToPlainText(wi.description);

      if (!existing) {
        const detectedScreen =
          detectScreenForCard(
            { title: wi.title, description: plainDesc, tags: wi.tags },
            allScreens
          ) ??
          (parentLocalCard?.screen_key
            ? allScreens.find((s) => s.screenKey === parentLocalCard.screen_key) ??
              null
            : null);
        if (detectedScreen) screensLinked++;

        const { data: insertedCard, error: insCardErr } = await supabase
          .from("qa_board_cards")
          .insert({
            column_id: targetCol.id,
            lane_id: null,
            title: wi.title,
            description: wi.description,
            work_item_type: mapAzureTypeToLocal(wi.workItemType),
            priority: wi.priority,
            severity: wi.severity || "3 - Medium",
            screen_key: detectedScreen?.screenKey ?? null,
            screen_name: detectedScreen?.label ?? "",
            module_name: detectedScreen?.moduleName ?? "",
            developer_id: devId,
            qa_responsible_name: wi.qaResponsibleName,
            qa_responsible_email: wi.qaResponsibleEmail,
            parent_card_id: parentLocalCard?.id ?? null,
            azure_parent_work_item_id: wi.parentWorkItemId,
            occurred_at: wi.changedDate || wi.createdDate || now,
            due_date: null,
            tags: Array.from(new Set([...wi.tags, "Azure DevOps"])),
            position: 1,
            azure_work_item_id: wi.id,
            azure_work_item_url: wi.url,
            azure_work_item_type: wi.workItemType,
            azure_origin: "azure",
            azure_state: wi.state,
            azure_board_column: wi.boardColumn,
            azure_rev: wi.rev,
            azure_synced_at: now,
            updated_at: now,
          })
          .select("*")
          .single();
        if (insCardErr) throw insCardErr;

        const createdRow = insertedCard as QaBoardCard;
        cardByAzureId.set(wi.id, createdRow);
        queueMissingAttachments(createdRow.id, wi.attachments);

        await supabase.from("qa_board_card_history").insert({
          card_id: createdRow.id,
          action: "importado",
          summary: `Importado do Azure DevOps #${wi.id} (${wi.workItemType}) em "${targetCol.title}"`,
          to_column_title: targetCol.title,
          developer_id: devId,
        });
        cardsImported++;
      } else if (existing.azure_origin === "azure") {
        queueMissingAttachments(existing.id, wi.attachments);

        const detectedScreen = !existing.screen_key
          ? detectScreenForCard(
              { title: wi.title, description: plainDesc, tags: wi.tags },
              allScreens
            ) ??
            (parentLocalCard?.screen_key
              ? allScreens.find((s) => s.screenKey === parentLocalCard.screen_key) ??
                null
              : null)
          : null;

        const revChanged = existing.azure_rev !== wi.rev;
        const colChanged =
          existing.column_id !== targetCol.id &&
          (Boolean(wi.boardColumn) || isChildBug);
        const descMissingMedia =
          !existing.description?.includes(QA_AUTO_BLOCK_START) &&
          (wi.description.includes("<img") || wi.description.includes("![")) &&
          existing.description !== wi.description;
        const qaMissing =
          Boolean(wi.qaResponsibleName || wi.qaResponsibleEmail) &&
          !existing.qa_responsible_name &&
          !existing.qa_responsible_email;
        const parentMissing =
          (isChildBug && existing.parent_card_id !== parentLocalCard.id) ||
          (!normalizeMatch(wi.workItemType).includes("bug") &&
            existing.azure_parent_work_item_id != null);

        if (revChanged || colChanged || descMissingMedia || qaMissing || parentMissing) {
          if (detectedScreen) screensLinked++;
          const { error: updCardErr } = await supabase
            .from("qa_board_cards")
            .update({
              column_id: targetCol.id,
              title: wi.title,
              description: existing.description?.includes(QA_AUTO_BLOCK_START)
                ? existing.description
                : wi.description,
              work_item_type: mapAzureTypeToLocal(wi.workItemType),
              priority: wi.priority,
              severity: wi.severity || existing.severity || "3 - Medium",
              screen_key: detectedScreen
                ? detectedScreen.screenKey
                : existing.screen_key,
              screen_name: detectedScreen
                ? detectedScreen.label
                : existing.screen_name,
              module_name: detectedScreen
                ? detectedScreen.moduleName
                : existing.module_name,
              developer_id: devId ?? existing.developer_id,
              qa_responsible_name:
                wi.qaResponsibleName || existing.qa_responsible_name || "",
              qa_responsible_email:
                wi.qaResponsibleEmail || existing.qa_responsible_email || "",
              parent_card_id: isChildBug
                ? parentLocalCard.id
                : normalizeMatch(wi.workItemType).includes("bug")
                ? existing.parent_card_id ?? null
                : null,
              azure_parent_work_item_id: isChildBug
                ? wi.parentWorkItemId
                : normalizeMatch(wi.workItemType).includes("bug")
                ? wi.parentWorkItemId ?? existing.azure_parent_work_item_id ?? null
                : null,
              tags: Array.from(new Set([...wi.tags, "Azure DevOps"])),
              azure_work_item_url: wi.url,
              azure_work_item_type: wi.workItemType,
              azure_state: wi.state,
              azure_board_column: wi.boardColumn,
              azure_rev: wi.rev,
              azure_synced_at: now,
              updated_at: now,
            })
            .eq("id", existing.id);
          if (updCardErr) throw updCardErr;
          if (colChanged && !isChildBug) {
            const oldColTitle = colById.get(existing.column_id)?.title ?? null;
            await supabase.from("qa_board_card_history").insert({
              card_id: existing.id,
              action: "movido",
              summary: `Azure DevOps: "${oldColTitle ?? "—"}" → "${targetCol.title}"`,
              from_column_title: oldColTitle,
              to_column_title: targetCol.title,
              developer_id: devId ?? existing.developer_id,
              changed_by: "Azure Sync",
            });
          }
          cardsUpdated++;
        } else if (detectedScreen) {
          screensLinked++;
          const { error: screenUpdErr } = await supabase
            .from("qa_board_cards")
            .update({
              screen_key: detectedScreen.screenKey,
              screen_name: detectedScreen.label,
              module_name: detectedScreen.moduleName,
            })
            .eq("id", existing.id);
          if (screenUpdErr) throw screenUpdErr;
        }
      } else {
        // Card originado no Quality Max: preenche tela se ausente e sincroniza edições locais de volta ao DevOps
        handledQualityMaxIds.add(existing.id);
        queueMissingAttachments(existing.id, wi.attachments);

        const detectedScreen = !existing.screen_key
          ? detectScreenForCard(
              {
                title: existing.title,
                description: richTextToPlainText(existing.description),
                tags: existing.tags,
              },
              allScreens
            )
          : null;
        if (detectedScreen) screensLinked++;

        const hasLocalEdits =
          existing.azure_origin === "qualitymax" &&
          (!existing.azure_synced_at ||
            new Date(existing.updated_at).getTime() >
              new Date(existing.azure_synced_at).getTime() + 1500);

        if (hasLocalEdits) {
          try {
            const pushed = await updateAzureWorkItemFromQualityMaxCard({
              config,
              pat,
              boardMeta,
              card: existing,
              targetColumn: colById.get(existing.column_id) ?? null,
            });

            const { data: localAtts } = await supabase
              .from("qa_board_card_attachments")
              .select("id, file_name, public_url, storage_path")
              .eq("card_id", existing.id);
            if (localAtts && localAtts.length > 0) {
              await syncLocalAttachmentsToAzureWorkItem({
                config,
                pat,
                workItemId: pushed.id,
                attachments: localAtts as Pick<
                  import("./types").QaBoardCardAttachment,
                  "id" | "file_name" | "public_url" | "storage_path"
                >[],
              }).catch(() => 0);
            }

            await supabase
              .from("qa_board_cards")
              .update({
                ...(detectedScreen
                  ? {
                      screen_key: detectedScreen.screenKey,
                      screen_name: detectedScreen.label,
                      module_name: detectedScreen.moduleName,
                    }
                  : {}),
                azure_state: pushed.state,
                azure_board_column: pushed.boardColumn,
                azure_rev: pushed.rev,
                azure_synced_at: now,
                updated_at: now,
              })
              .eq("id", existing.id);
            cardsPushed++;
          } catch (pushErr) {
            if (isAzureWorkItemNotFoundError(pushErr)) {
              await unlinkDeletedAzureCard(existing);
            } else {
              throw pushErr;
            }
          }
        } else {
          const metaChanged =
            Boolean(detectedScreen) ||
            existing.azure_state !== wi.state ||
            existing.azure_board_column !== wi.boardColumn ||
            existing.azure_rev !== wi.rev;

          if (metaChanged) {
            await supabase
              .from("qa_board_cards")
              .update({
                ...(detectedScreen
                  ? {
                      screen_key: detectedScreen.screenKey,
                      screen_name: detectedScreen.label,
                      module_name: detectedScreen.moduleName,
                    }
                  : {}),
                azure_state: wi.state,
                azure_board_column: wi.boardColumn,
                azure_rev: wi.rev,
                azure_synced_at: now,
              })
              .eq("id", existing.id);
          }
        }
      }
    }

    // Garante envio de edições locais pendentes de cards qualitymax mesmo que tenham saído da query WIQL
    for (const c of existingCards) {
      if (
        c.azure_origin !== "qualitymax" ||
        c.azure_work_item_id == null ||
        handledQualityMaxIds.has(c.id)
      ) {
        continue;
      }
      const hasLocalEdits =
        !c.azure_synced_at ||
        new Date(c.updated_at).getTime() >
          new Date(c.azure_synced_at).getTime() + 1500;
      if (!hasLocalEdits) continue;

      try {
        const pushed = await updateAzureWorkItemFromQualityMaxCard({
          config,
          pat,
          boardMeta,
          card: c,
          targetColumn: colById.get(c.column_id) ?? null,
        });

        const { data: localAtts } = await supabase
          .from("qa_board_card_attachments")
          .select("id, file_name, public_url, storage_path")
          .eq("card_id", c.id);
        if (localAtts && localAtts.length > 0) {
          await syncLocalAttachmentsToAzureWorkItem({
            config,
            pat,
            workItemId: pushed.id,
            attachments: localAtts as Pick<
              import("./types").QaBoardCardAttachment,
              "id" | "file_name" | "public_url" | "storage_path"
            >[],
          }).catch(() => 0);
        }

        await supabase
          .from("qa_board_cards")
          .update({
            azure_state: pushed.state,
            azure_board_column: pushed.boardColumn,
            azure_rev: pushed.rev,
            azure_synced_at: now,
            updated_at: now,
          })
          .eq("id", c.id);
        cardsPushed++;
      } catch (pushErr) {
        if (isAzureWorkItemNotFoundError(pushErr)) {
          await unlinkDeletedAzureCard(c);
        } else {
          throw pushErr;
        }
      }
    }

    let attachmentsImported = 0;
    for (let i = 0; i < attachmentsToInsert.length; i += 50) {
      const batch = attachmentsToInsert.slice(i, i + 50);
      const { error: attInsErr } = await supabase
        .from("qa_board_card_attachments")
        .insert(batch);
      if (attInsErr) throw attInsErr;
      attachmentsImported += batch.length;
    }

    if (options?.pushLocalPending) {
      const pendingLocal = existingCards.filter(
        (c) => c.azure_work_item_id == null && c.azure_origin !== "azure"
      );

      for (const localCard of pendingLocal) {
        const targetCol = colById.get(localCard.column_id) ?? null;
        const created = await createAzureWorkItemFromCard({
          config,
          pat,
          boardMeta,
          card: localCard,
          targetColumn: targetCol,
        });

        await supabase
          .from("qa_board_cards")
          .update({
            azure_work_item_id: created.id,
            azure_work_item_url: created.url,
            azure_work_item_type: created.workItemType,
            azure_origin: "qualitymax",
            azure_state: created.state,
            azure_board_column: created.boardColumn,
            azure_rev: created.rev,
            azure_synced_at: now,
          })
          .eq("id", localCard.id);

        await supabase.from("qa_board_card_history").insert({
          card_id: localCard.id,
          action: "devops",
          summary: `Lançado automaticamente no Azure DevOps (#${created.id} - ${created.workItemType})`,
          developer_id: localCard.developer_id,
        });

        cardsPushed++;
      }
    }

    await supabase
      .from("qa_azure_devops_settings")
      .update({
        last_synced_at: now,
        last_sync_status: "ok",
        last_sync_error: null,
        updated_at: now,
      })
      .eq("id", "default");
    invalidateAzureSettingsCache();

    return {
      boardName: boardMeta.boardName,
      columnsSynced,
      columnsCreated,
      cardsImported,
      cardsUpdated,
      cardsPushed,
      cardsUnlinked,
      attachmentsImported,
      screensLinked,
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Erro desconhecido na sincronização.";
    await supabase
      .from("qa_azure_devops_settings")
      .update({
        last_sync_status: "error",
        last_sync_error: msg,
        updated_at: new Date().toISOString(),
      })
      .eq("id", "default");
    invalidateAzureSettingsCache();
    throw err;
  }
}
