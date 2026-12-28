import {
  DEFAULT_QA_FALLBACK,
  findDefaultQaIdentityFromUsers,
  type DefaultQaIdentity,
} from "./default-qa";
import { QA_ATTACHMENTS_BUCKET, supabase } from "./supabase";
import {
  extractAllImageUrls,
  richTextToPlainText,
} from "./rich-text";
import {
  QA_AUTO_BLOCK_END,
  QA_AUTO_BLOCK_START,
  checklistRunToCardSnapshot,
  syncQaAutoBlockIntoDescription,
} from "./board-card-template";
import {
  BOARD_PRIORITY_META,
  BOARD_TYPE_META,
  QA_STATUS_META,
  type QaAzureDevOpsSettingsPublic,
  type QaAzureMember,
  type QaBoardCard,
  type QaBoardCardAttachment,
  type QaBoardCardHistory,
  type QaBoardColumn,
  type QaBoardLane,
  type QaBoardPriority,
  type QaBoardWorkItemType,
  type QaCardChecklistSnapshot,
  type QaChecklistRun,
  type QaDueDateOwner,
  type QaScreenReview,
  type QaScreenStatus,
} from "./types";

export interface BoardDataSnapshot {
  columns: QaBoardColumn[];
  lanes: QaBoardLane[];
  cards: QaBoardCard[];
  fetchedAt?: number;
}

const BOARD_SESSION_CACHE_KEY = "qualitymax_board_cache_v1";
let boardMemoryCache: BoardDataSnapshot | null = null;
let dashboardMemoryCache: BoardDataSnapshot | null = null;
let boardFetchInFlight: Promise<BoardDataSnapshot> | null = null;
let dashboardFetchInFlight: Promise<BoardDataSnapshot> | null = null;

export function getBoardMemoryCache(): BoardDataSnapshot | null {
  return boardMemoryCache;
}

export function setBoardMemoryCache(data: BoardDataSnapshot | null): void {
  if (!data) {
    boardMemoryCache = null;
    dashboardMemoryCache = null;
    return;
  }
  dashboardMemoryCache = null;
  boardMemoryCache = {
    ...data,
    fetchedAt: data.fetchedAt ?? Date.now(),
  };
}

export function getDashboardMemoryCache(): BoardDataSnapshot | null {
  if (
    boardMemoryCache &&
    (boardMemoryCache.fetchedAt ?? 0) >= (dashboardMemoryCache?.fetchedAt ?? 0)
  ) {
    return boardMemoryCache;
  }
  return dashboardMemoryCache;
}

export function setDashboardMemoryCache(data: BoardDataSnapshot | null): void {
  if (!data) {
    dashboardMemoryCache = null;
    return;
  }
  dashboardMemoryCache = {
    ...data,
    fetchedAt: data.fetchedAt ?? Date.now(),
  };
}

export function clearBoardMemoryCache(): void {
  boardMemoryCache = null;
  dashboardMemoryCache = null;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem(BOARD_SESSION_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

export function isBoardCacheFresh(maxAgeMs = 20000): boolean {
  const cached = getBoardMemoryCache();
  if (!cached || !cached.fetchedAt) return false;
  return Date.now() - cached.fetchedAt < maxAgeMs;
}

export function isDashboardCacheFresh(maxAgeMs = 30000): boolean {
  const cached = getDashboardMemoryCache();
  if (!cached || !cached.fetchedAt) return false;
  return Date.now() - cached.fetchedAt < maxAgeMs;
}

function slugifyItem(title: string, fallback = "item"): string {
  const base = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || fallback}-${Date.now().toString(36).slice(-4)}`;
}

function sanitizeFileName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-80);
}

async function emitCardNotificationEvent(payload: {
  event: "created" | "assigned";
  card_id: string;
  card_code?: number | null;
  card_title: string;
  work_item_type?: string;
  screen_name?: string;
  module_name?: string;
  column_title?: string;
  developer_id?: string | null;
  qa_responsible_name?: string;
  qa_responsible_email?: string;
  due_date_owner?: QaDueDateOwner | null;
  previous_developer_id?: string | null;
  previous_qa_responsible_name?: string;
  previous_qa_responsible_email?: string;
}): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await fetch("/api/notifications/card-event", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    window.dispatchEvent(new CustomEvent("qa:notifications-updated"));
  } catch {
    // Best-effort notification dispatch
  }
}

export async function fetchBoardData(): Promise<{
  columns: QaBoardColumn[];
  lanes: QaBoardLane[];
  cards: QaBoardCard[];
}> {
  if (boardFetchInFlight) {
    return boardFetchInFlight;
  }

  boardFetchInFlight = (async () => {
    const [colsRes, cardsRes, attsRes, histRes] = await Promise.all([
      supabase
        .from("qa_board_columns")
        .select("*")
        .order("position", { ascending: true }),
      supabase
        .from("qa_board_cards")
        .select("*")
        .order("position", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("qa_board_card_attachments")
        .select("*")
        .order("created_at", { ascending: true }),
      supabase
        .from("qa_board_card_history")
        .select("*")
        .order("created_at", { ascending: false }),
    ]);

    if (colsRes.error) throw colsRes.error;
    if (cardsRes.error) throw cardsRes.error;
    if (attsRes.error) throw attsRes.error;
    if (histRes.error) throw histRes.error;

    const attsByCard = new Map<string, QaBoardCardAttachment[]>();
    for (const att of (attsRes.data ?? []) as QaBoardCardAttachment[]) {
      const arr = attsByCard.get(att.card_id) ?? [];
      arr.push(att);
      attsByCard.set(att.card_id, arr);
    }

    const histByCard = new Map<string, QaBoardCardHistory[]>();
    for (const h of (histRes.data ?? []) as QaBoardCardHistory[]) {
      const arr = histByCard.get(h.card_id) ?? [];
      arr.push(h);
      histByCard.set(h.card_id, arr);
    }

    const cards = ((cardsRes.data ?? []) as QaBoardCard[]).map((c) => ({
      ...c,
      attachments: attsByCard.get(c.id) ?? [],
      history: histByCard.get(c.id) ?? [],
    }));

    return {
      columns: (colsRes.data ?? []) as QaBoardColumn[],
      lanes: [],
      cards,
    };
  })().finally(() => {
    boardFetchInFlight = null;
  });

  return boardFetchInFlight;
}

export async function fetchDashboardBoardData(): Promise<BoardDataSnapshot> {
  if (dashboardFetchInFlight) {
    return dashboardFetchInFlight;
  }

  dashboardFetchInFlight = (async () => {
    const [colsRes, cardsRes, histRes] = await Promise.all([
      supabase
        .from("qa_board_columns")
        .select(
          "id, title, slug, color, wip_limit, position, is_done, created_at, updated_at"
        )
        .order("position", { ascending: true }),
      supabase
        .from("qa_board_cards")
        .select(
          "id, code, column_id, lane_id, title, work_item_type, priority, screen_key, screen_name, module_name, developer_id, qa_responsible_name, qa_responsible_email, parent_card_id, azure_parent_work_item_id, occurred_at, due_date, due_date_owner, azure_work_item_id, position, created_at, updated_at"
        )
        .order("position", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("qa_board_card_history")
        .select(
          "id, card_id, action, from_column_title, to_column_title, created_at"
        )
        .eq("action", "movido")
        .order("created_at", { ascending: false }),
    ]);

    if (colsRes.error) throw colsRes.error;
    if (cardsRes.error) throw cardsRes.error;
    if (histRes.error) throw histRes.error;

    const histByCard = new Map<string, QaBoardCardHistory[]>();
    for (const h of (histRes.data ?? []) as Array<{
      id: string;
      card_id: string;
      action: string;
      from_column_title: string | null;
      to_column_title: string | null;
      created_at: string;
    }>) {
      const arr = histByCard.get(h.card_id) ?? [];
      arr.push({
        id: h.id,
        card_id: h.card_id,
        action: h.action,
        summary: "",
        from_column_title: h.from_column_title,
        to_column_title: h.to_column_title,
        from_lane_title: null,
        to_lane_title: null,
        developer_id: null,
        changed_by: "",
        created_at: h.created_at,
      });
      histByCard.set(h.card_id, arr);
    }

    const cards: QaBoardCard[] = ((cardsRes.data ?? []) as Array<
      Omit<QaBoardCard, "description" | "tags" | "attachments" | "history">
    >).map((c) => ({
      ...c,
      description: "",
      tags: [],
      attachments: [],
      history: histByCard.get(c.id) ?? [],
    }));

    return {
      columns: (colsRes.data ?? []) as QaBoardColumn[],
      lanes: [],
      cards,
      fetchedAt: Date.now(),
    };
  })().finally(() => {
    dashboardFetchInFlight = null;
  });

  return dashboardFetchInFlight;
}

// ============================================================================
// COLUMNS CRUD
// ============================================================================

export async function createBoardColumn(payload: {
  title: string;
  color: string;
  wip_limit: number | null;
  position: number;
  is_done: boolean;
}): Promise<QaBoardColumn> {
  const { data, error } = await supabase
    .from("qa_board_columns")
    .insert({
      title: payload.title.trim(),
      slug: slugifyItem(payload.title, "coluna"),
      color: payload.color || "#0052A5",
      wip_limit: payload.wip_limit,
      position: payload.position,
      is_done: payload.is_done,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as QaBoardColumn;
}

export async function updateBoardColumn(
  id: string,
  payload: Partial<{
    title: string;
    color: string;
    wip_limit: number | null;
    position: number;
    is_done: boolean;
  }>
): Promise<QaBoardColumn> {
  const { data, error } = await supabase
    .from("qa_board_columns")
    .update({
      ...payload,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as QaBoardColumn;
}

export async function reorderBoardColumns(
  orderedIds: string[]
): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all(
    orderedIds.map((id, idx) =>
      supabase
        .from("qa_board_columns")
        .update({ position: idx + 1, updated_at: now })
        .eq("id", id)
    )
  );
}

export async function deleteBoardColumn(
  columnId: string,
  fallbackColumnId?: string
): Promise<void> {
  if (fallbackColumnId && fallbackColumnId !== columnId) {
    const { error: moveErr } = await supabase
      .from("qa_board_cards")
      .update({
        column_id: fallbackColumnId,
        updated_at: new Date().toISOString(),
      })
      .eq("column_id", columnId);
    if (moveErr) throw moveErr;
  }

  const { error } = await supabase
    .from("qa_board_columns")
    .delete()
    .eq("id", columnId);
  if (error) throw error;
}

// ============================================================================
// STATUS LANES (SWIMLANES) CRUD
// ============================================================================

export async function createBoardLane(payload: {
  title: string;
  color: string;
  position: number;
}): Promise<QaBoardLane> {
  const { data, error } = await supabase
    .from("qa_board_lanes")
    .insert({
      title: payload.title.trim(),
      slug: slugifyItem(payload.title, "status"),
      color: payload.color || "#0052A5",
      position: payload.position,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as QaBoardLane;
}

export async function updateBoardLane(
  id: string,
  payload: Partial<{
    title: string;
    color: string;
    position: number;
  }>
): Promise<QaBoardLane> {
  const { data, error } = await supabase
    .from("qa_board_lanes")
    .update({
      ...payload,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as QaBoardLane;
}

export async function reorderBoardLanes(orderedIds: string[]): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all(
    orderedIds.map((id, idx) =>
      supabase
        .from("qa_board_lanes")
        .update({ position: idx + 1, updated_at: now })
        .eq("id", id)
    )
  );
}

export async function deleteBoardLane(
  laneId: string,
  fallbackLaneId?: string
): Promise<void> {
  if (fallbackLaneId && fallbackLaneId !== laneId) {
    const { error: moveErr } = await supabase
      .from("qa_board_cards")
      .update({
        lane_id: fallbackLaneId,
        updated_at: new Date().toISOString(),
      })
      .eq("lane_id", laneId);
    if (moveErr) throw moveErr;
  }

  const { error } = await supabase
    .from("qa_board_lanes")
    .delete()
    .eq("id", laneId);
  if (error) throw error;
}

// ============================================================================
// CARDS CRUD & COLUMN DRAG-AND-DROP
// ============================================================================

let cachedDefaultQa: DefaultQaIdentity | null = null;

async function resolveDefaultQaResponsible(): Promise<DefaultQaIdentity> {
  if (cachedDefaultQa) return cachedDefaultQa;
  if (typeof window !== "undefined") {
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          users?: Array<{
            full_name?: string | null;
            email?: string | null;
            job_title?: string | null;
            active?: boolean | null;
            approval_status?: string | null;
          }>;
        };
        if (data?.ok && Array.isArray(data.users)) {
          const found = findDefaultQaIdentityFromUsers(data.users);
          if (found) {
            cachedDefaultQa = found;
            return found;
          }
        }
      }
    } catch {
      // Fallback para o padrão Rafael
    }
  }
  return DEFAULT_QA_FALLBACK;
}

export async function createBoardCard(payload: {
  screen_review_id?: string | null;
  column_id: string;
  column_title: string;
  lane_id?: string | null;
  lane_title?: string;
  title: string;
  description: string;
  work_item_type: QaBoardWorkItemType;
  priority: QaBoardPriority;
  screen_key: string | null;
  screen_name: string;
  module_name: string;
  developer_id: string | null;
  developer_name?: string;
  qa_responsible_name?: string;
  qa_responsible_email?: string;
  parent_card_id?: string | null;
  azure_parent_work_item_id?: number | null;
  severity?: string | null;
  occurred_at: string;
  due_date: string | null;
  due_date_owner?: QaDueDateOwner | null;
  changed_by?: string;
  tags: string[];
  screen_types?: string[];
  browsers?: string[];
  tested_system?: string;
  linked_checklist_run_ids?: string[];
  card_checklists?: QaCardChecklistSnapshot[];
  position: number;
  pendingFiles?: File[];
}): Promise<QaBoardCard> {
  const qaUnset =
    payload.qa_responsible_name === undefined &&
    payload.qa_responsible_email === undefined;
  const resolvedDefaultQa = qaUnset
    ? await resolveDefaultQaResponsible()
    : null;
  const qaName = qaUnset
    ? resolvedDefaultQa!.name
    : (payload.qa_responsible_name ?? "").trim();
  const qaEmail = qaUnset
    ? resolvedDefaultQa!.email
    : (payload.qa_responsible_email ?? "").trim();

  const { data, error } = await supabase
    .from("qa_board_cards")
    .insert({
      screen_review_id: payload.screen_review_id ?? null,
      column_id: payload.column_id,
      lane_id: payload.lane_id ?? null,
      title: payload.title.trim(),
      description: payload.description.trim(),
      work_item_type: payload.work_item_type,
      priority: payload.priority,
      screen_key: payload.screen_key || null,
      screen_name: payload.screen_name,
      module_name: payload.module_name,
      developer_id: payload.developer_id || null,
      qa_responsible_name: qaName,
      qa_responsible_email: qaEmail,
      parent_card_id: payload.parent_card_id ?? null,
      azure_parent_work_item_id: payload.azure_parent_work_item_id ?? null,
      severity: payload.severity || "3 - Medium",
      occurred_at: payload.occurred_at || new Date().toISOString(),
      due_date: payload.due_date || null,
      due_date_owner: payload.due_date ? payload.due_date_owner ?? null : null,
      tags: payload.tags,
      screen_types: payload.screen_types ?? [],
      browsers: payload.browsers ?? [],
      tested_system: payload.tested_system ?? "",
      linked_checklist_run_ids: payload.linked_checklist_run_ids ?? [],
      card_checklists: payload.card_checklists ?? [],
      position: payload.position,
    })
    .select("*")
    .single();
  if (error) throw error;

  const card = data as QaBoardCard;

  const typeLabel = BOARD_TYPE_META[payload.work_item_type].label;
  const laneSuffix = payload.lane_title ? ` (${payload.lane_title})` : "";
  const parts = [
    `${typeLabel} criado em "${payload.column_title}"${laneSuffix}`,
  ];
  if (payload.screen_name) parts.push(`Tela: ${payload.screen_name}`);
  if (payload.developer_name) parts.push(`Responsável: ${payload.developer_name}`);
  if (qaName) parts.push(`QA: ${qaName}`);

  await supabase.from("qa_board_card_history").insert({
    card_id: card.id,
    action: "criado",
    summary: parts.join(" • "),
    to_column_title: payload.column_title,
    to_lane_title: payload.lane_title || null,
    developer_id: payload.developer_id || null,
    changed_by: payload.changed_by || "QA",
  });

  if (payload.parent_card_id) {
    await supabase.from("qa_board_card_history").insert({
      card_id: payload.parent_card_id,
      action: "bug_filho",
      summary: `Bug vinculado lançado: #${card.code} — ${card.title}`,
      developer_id: payload.developer_id || null,
    });
  }

  if (payload.pendingFiles && payload.pendingFiles.length > 0) {
    for (const file of payload.pendingFiles) {
      await uploadBoardCardAttachment(card.id, file);
    }
  }

  clearBoardMemoryCache();
  void emitCardNotificationEvent({
    event: "created",
    card_id: card.id,
    card_code: card.code,
    card_title: card.title,
    work_item_type: card.work_item_type,
    screen_name: card.screen_name,
    module_name: card.module_name,
    column_title: payload.column_title,
    developer_id: card.developer_id,
    qa_responsible_name: card.qa_responsible_name,
    qa_responsible_email: card.qa_responsible_email,
    due_date_owner: card.due_date_owner ?? null,
  });
  return card;
}

export async function updateBoardCard(
  existing: QaBoardCard,
  payload: {
    column_id: string;
    column_title: string;
    old_column_title: string;
    lane_id?: string | null;
    lane_title?: string;
    old_lane_title?: string;
    title: string;
    description: string;
    work_item_type: QaBoardWorkItemType;
    priority: QaBoardPriority;
    screen_key: string | null;
    screen_name: string;
    module_name: string;
    developer_id: string | null;
    developer_name?: string;
    qa_responsible_name?: string;
    qa_responsible_email?: string;
    severity?: string | null;
    occurred_at: string;
    due_date: string | null;
    due_date_owner?: QaDueDateOwner | null;
    changed_by?: string;
    tags: string[];
    screen_types?: string[];
    browsers?: string[];
    tested_system?: string;
    linked_checklist_run_ids?: string[];
    card_checklists?: QaCardChecklistSnapshot[];
  }
): Promise<QaBoardCard> {
  const now = new Date().toISOString();
  const updateBody: Record<string, unknown> = {
    column_id: payload.column_id,
    title: payload.title.trim(),
    description: payload.description.trim(),
    work_item_type: payload.work_item_type,
    priority: payload.priority,
    screen_key: payload.screen_key || null,
    screen_name: payload.screen_name,
    module_name: payload.module_name,
    developer_id: payload.developer_id || null,
    occurred_at: payload.occurred_at,
    due_date: payload.due_date || null,
    due_date_owner: payload.due_date ? payload.due_date_owner ?? null : null,
    tags: payload.tags,
    updated_at: now,
  };
  if (payload.qa_responsible_name !== undefined) {
    updateBody.qa_responsible_name = payload.qa_responsible_name.trim();
  }
  if (payload.qa_responsible_email !== undefined) {
    updateBody.qa_responsible_email = payload.qa_responsible_email.trim();
  }
  if (payload.severity !== undefined) {
    updateBody.severity = payload.severity || "3 - Medium";
  }
  if (payload.lane_id !== undefined) {
    updateBody.lane_id = payload.lane_id;
  }
  if (payload.screen_types !== undefined) {
    updateBody.screen_types = payload.screen_types;
  }
  if (payload.browsers !== undefined) {
    updateBody.browsers = payload.browsers;
  }
  if (payload.tested_system !== undefined) {
    updateBody.tested_system = payload.tested_system;
  }
  if (payload.linked_checklist_run_ids !== undefined) {
    updateBody.linked_checklist_run_ids = payload.linked_checklist_run_ids;
  }
  if (payload.card_checklists !== undefined) {
    updateBody.card_checklists = payload.card_checklists;
  }

  const { data, error } = await supabase
    .from("qa_board_cards")
    .update(updateBody)
    .eq("id", existing.id)
    .select("*")
    .single();
  if (error) throw error;

  const changes: string[] = [];
  const colChanged = existing.column_id !== payload.column_id;
  const laneChanged =
    payload.lane_id !== undefined &&
    (existing.lane_id ?? null) !== (payload.lane_id ?? null);

  if (colChanged) {
    changes.push(
      `Coluna: "${payload.old_column_title}" → "${payload.column_title}"`
    );
  }
  if (laneChanged && (payload.old_lane_title || payload.lane_title)) {
    changes.push(
      `Status: "${payload.old_lane_title ?? ""}" → "${payload.lane_title ?? ""}"`
    );
  }
  if ((existing.developer_id ?? null) !== (payload.developer_id ?? null)) {
    changes.push(
      `Responsável: ${payload.developer_name || "Não atribuído"}`
    );
  }
  if (existing.priority !== payload.priority) {
    changes.push(`Prioridade: ${BOARD_PRIORITY_META[payload.priority].label}`);
  }
  if ((existing.screen_key ?? null) !== (payload.screen_key ?? null)) {
    changes.push(`Tela: ${payload.screen_name || "Geral"}`);
  }
  if (existing.title !== payload.title.trim()) {
    changes.push("Título atualizado");
  }
  if (existing.description !== payload.description.trim()) {
    changes.push("Descrição atualizada");
  }
  const prevDue = existing.due_date ?? null;
  const nextDue = payload.due_date || null;
  const prevOwner = existing.due_date_owner ?? null;
  const nextOwner = nextDue ? payload.due_date_owner ?? null : null;
  if (prevDue !== nextDue || prevOwner !== nextOwner) {
    changes.push(
      nextDue
        ? `Prazo de entrega (${nextOwner === "dev" ? "Dev" : "QA"}): ${nextDue.split("-").reverse().join("/")}`
        : "Prazo de entrega removido"
    );
  }

  if (changes.length > 0) {
    await supabase.from("qa_board_card_history").insert({
      card_id: existing.id,
      action: colChanged || laneChanged ? "movido" : "editado",
      summary: changes.join(" • "),
      from_column_title: colChanged ? payload.old_column_title : null,
      to_column_title: colChanged ? payload.column_title : null,
      from_lane_title: laneChanged ? payload.old_lane_title ?? null : null,
      to_lane_title: laneChanged ? payload.lane_title ?? null : null,
      developer_id: payload.developer_id || null,
      changed_by: payload.changed_by || "QA",
    });
  }

  if (colChanged) {
    await supabase
      .from("qa_board_cards")
      .update({ column_id: payload.column_id, updated_at: now })
      .eq("parent_card_id", existing.id);
  }

  clearBoardMemoryCache();

  const nextDevId = payload.developer_id ?? null;
  const prevDevId = existing.developer_id ?? null;
  const devAssigned = Boolean(nextDevId) && nextDevId !== prevDevId;

  const nextQaName = (payload.qa_responsible_name ?? existing.qa_responsible_name ?? "").trim();
  const nextQaEmail = (payload.qa_responsible_email ?? existing.qa_responsible_email ?? "").trim();
  const prevQaName = (existing.qa_responsible_name ?? "").trim();
  const prevQaEmail = (existing.qa_responsible_email ?? "").trim();
  const qaAssigned =
    (Boolean(nextQaName) || Boolean(nextQaEmail)) &&
    (nextQaName !== prevQaName || nextQaEmail !== prevQaEmail);

  if (devAssigned || qaAssigned) {
    const updatedCard = data as QaBoardCard;
    void emitCardNotificationEvent({
      event: "assigned",
      card_id: updatedCard.id,
      card_code: updatedCard.code,
      card_title: updatedCard.title,
      work_item_type: updatedCard.work_item_type,
      screen_name: updatedCard.screen_name,
      module_name: updatedCard.module_name,
      column_title: payload.column_title,
      developer_id: updatedCard.developer_id,
      qa_responsible_name: updatedCard.qa_responsible_name,
      qa_responsible_email: updatedCard.qa_responsible_email,
      due_date_owner: updatedCard.due_date_owner ?? null,
      previous_developer_id: prevDevId,
      previous_qa_responsible_name: prevQaName,
      previous_qa_responsible_email: prevQaEmail,
    });
  }

  return data as QaBoardCard;
}

export async function moveBoardCard(payload: {
  card: QaBoardCard;
  targetColumnId: string;
  targetLaneId?: string | null;
  fromColumnTitle: string;
  toColumnTitle: string;
  fromLaneTitle?: string;
  toLaneTitle?: string;
  targetColumnCardIds?: string[];
  targetCellCardIds?: string[];
  changed_by?: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const orderedIds =
    payload.targetColumnCardIds ?? payload.targetCellCardIds ?? [payload.card.id];

  await Promise.all(
    orderedIds.map((id, idx) => {
      const updatePatch: Record<string, unknown> = {
        column_id: payload.targetColumnId,
        position: idx + 1,
        updated_at: now,
      };
      if (payload.targetLaneId !== undefined) {
        updatePatch.lane_id = payload.targetLaneId;
      }
      return supabase.from("qa_board_cards").update(updatePatch).eq("id", id);
    })
  );

  const colChanged = payload.card.column_id !== payload.targetColumnId;
  const laneChanged =
    payload.targetLaneId !== undefined &&
    payload.card.lane_id !== payload.targetLaneId;

  if (colChanged || laneChanged) {
    const parts: string[] = [];
    if (colChanged) {
      parts.push(
        `Coluna: "${payload.fromColumnTitle}" → "${payload.toColumnTitle}"`
      );
    }
    if (laneChanged && (payload.fromLaneTitle || payload.toLaneTitle)) {
      parts.push(
        `Status: "${payload.fromLaneTitle ?? ""}" → "${payload.toLaneTitle ?? ""}"`
      );
    }

    await supabase.from("qa_board_card_history").insert({
      card_id: payload.card.id,
      action: "movido",
      summary: parts.join(" • "),
      from_column_title: colChanged ? payload.fromColumnTitle : null,
      to_column_title: colChanged ? payload.toColumnTitle : null,
      from_lane_title: laneChanged ? payload.fromLaneTitle ?? null : null,
      to_lane_title: laneChanged ? payload.toLaneTitle ?? null : null,
      developer_id: payload.card.developer_id,
      changed_by: payload.changed_by || "QA",
    });
  }

  if (colChanged) {
    await supabase
      .from("qa_board_cards")
      .update({ column_id: payload.targetColumnId, updated_at: now })
      .eq("parent_card_id", payload.card.id);
  }

  clearBoardMemoryCache();
}

export async function deleteBoardCard(card: QaBoardCard): Promise<void> {
  const paths = (card.attachments ?? [])
    .map((a) => a.storage_path)
    .filter(Boolean);
  if (paths.length > 0) {
    await supabase.storage.from(QA_ATTACHMENTS_BUCKET).remove(paths);
  }
  const { error } = await supabase
    .from("qa_board_cards")
    .delete()
    .eq("id", card.id);
  if (error) throw error;
  clearBoardMemoryCache();
}

export async function addBoardCardHistoryNote(payload: {
  card_id: string;
  summary: string;
  developer_id: string | null;
}): Promise<QaBoardCardHistory> {
  const { data, error } = await supabase
    .from("qa_board_card_history")
    .insert({
      card_id: payload.card_id,
      action: "comentario",
      summary: payload.summary.trim(),
      developer_id: payload.developer_id || null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as QaBoardCardHistory;
}

// ============================================================================
// ATTACHMENTS (CTRL+V IMAGES)
// ============================================================================

function inferDocumentMimeType(file: File): string {
  if (file.type?.trim()) return file.type.trim();
  const lower = (file.name || "").toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".doc")) return "application/msword";
  if (lower.endsWith(".docx"))
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".xls")) return "application/vnd.ms-excel";
  if (lower.endsWith(".xlsx"))
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".txt") || lower.endsWith(".log")) return "text/plain";
  if (lower.endsWith(".json")) return "application/json";
  if (lower.endsWith(".zip")) return "application/zip";
  return "application/octet-stream";
}

export async function uploadBoardCardAttachment(
  cardId: string,
  file: File
): Promise<QaBoardCardAttachment> {
  const mimeType = inferDocumentMimeType(file);
  const lowerName = (file.name || "").toLowerCase();
  const isVideo = mimeType.startsWith("video/") || /\.(mp4|webm|mov)$/.test(lowerName);
  const isImage =
    mimeType.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(lowerName);

  const allowedDocExt =
    /\.(pdf|docx?|xlsx?|pptx?|csv|txt|log|json|xml|zip|rar|7z)$/.test(
      lowerName
    ) || mimeType === "application/pdf";

  if (!isImage && !isVideo && !allowedDocExt) {
    throw new Error(
      "Formato não suportado. Anexe PDF, Word, Excel, TXT/CSV/JSON, ZIP, imagens ou vídeos."
    );
  }

  if (file.size > 50 * 1024 * 1024) {
    throw new Error("O arquivo excede o limite máximo de 50 MB.");
  }

  const fileType: "image" | "video" | "file" = isImage
    ? "image"
    : isVideo
    ? "video"
    : "file";

  const ext = file.name.includes(".")
    ? file.name.split(".").pop()
    : isVideo
    ? "mp4"
    : isImage
    ? "png"
    : "pdf";
  const safeName = sanitizeFileName(
    file.name || `anexo-qa-${Date.now()}.${ext}`
  );
  const storagePath = `boards/${cardId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 7)}-${safeName}`;

  const { error: uploadErr } = await supabase.storage
    .from(QA_ATTACHMENTS_BUCKET)
    .upload(storagePath, file, {
      contentType: mimeType,
      upsert: false,
    });
  if (uploadErr) throw uploadErr;

  const { data: urlData } = supabase.storage
    .from(QA_ATTACHMENTS_BUCKET)
    .getPublicUrl(storagePath);

  const { data: row, error: dbErr } = await supabase
    .from("qa_board_card_attachments")
    .insert({
      card_id: cardId,
      file_name: file.name || safeName,
      file_type: fileType,
      mime_type: mimeType,
      file_size: file.size,
      storage_path: storagePath,
      public_url: urlData.publicUrl,
    })
    .select("*")
    .single();

  if (dbErr) {
    await supabase.storage.from(QA_ATTACHMENTS_BUCKET).remove([storagePath]);
    throw dbErr;
  }

  await supabase.from("qa_board_card_history").insert({
    card_id: cardId,
    action: "anexo",
    summary: `Anexo adicionado: ${file.name || safeName}`,
  });

  clearBoardMemoryCache();
  return row as QaBoardCardAttachment;
}

export async function deleteBoardCardAttachment(
  att: QaBoardCardAttachment
): Promise<void> {
  if (att.storage_path && !att.storage_path.startsWith("azure:")) {
    await supabase.storage
      .from(QA_ATTACHMENTS_BUCKET)
      .remove([att.storage_path]);
  }
  const { error } = await supabase
    .from("qa_board_card_attachments")
    .delete()
    .eq("id", att.id);
  if (error) throw error;
}

export function extractDescriptionImages(description: string): string[] {
  return extractAllImageUrls(description);
}

export function stripDescriptionImages(description: string): string {
  return richTextToPlainText(description);
}

export async function uploadBoardInlineImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Apenas imagens (PNG/JPG/WEBP/GIF) podem ser coladas na descrição.");
  }

  const ext = file.name.includes(".")
    ? file.name.split(".").pop()
    : file.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
  const safeName = sanitizeFileName(
    file.name || `desc-ctrl-v-${Date.now()}.${ext}`
  );
  const storagePath = `boards/inline/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 7)}-${safeName}`;

  const { error: uploadErr } = await supabase.storage
    .from(QA_ATTACHMENTS_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });
  if (uploadErr) throw uploadErr;

  const { data: urlData } = supabase.storage
    .from(QA_ATTACHMENTS_BUCKET)
    .getPublicUrl(storagePath);

  return urlData.publicUrl;
}

// ============================================================================
// AUTO-SYNC SCREEN REVIEWS -> BOARD CARDS
// ============================================================================

function normalizeBoardMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function resolveTargetColumnForStatus(
  columns: QaBoardColumn[],
  status: QaScreenStatus
): QaBoardColumn {
  const colText = (c: QaBoardColumn) =>
    normalizeBoardMatch(`${c.slug} ${c.title}`);

  if (status === "aprovada") {
    return (
      columns.find((c) => /\baprovad/.test(colText(c))) ??
      columns.find((c) => c.is_done) ??
      columns.find((c) => /publicad|resolvid|concluid/.test(colText(c))) ??
      columns[columns.length - 1]
    );
  }
  if (status === "reprovada") {
    return (
      columns.find((c) => /reprovad/.test(colText(c))) ??
      columns.find((c) => /bug|a\s*fazer/.test(colText(c))) ??
      columns[0]
    );
  }
  if (status === "em_teste") {
    return (
      columns.find((c) => /em\s*test/.test(colText(c))) ??
      columns.find((c) =>
        /aguardando\s*test|pronto.*qa|teste|\bqa\b/.test(colText(c))
      ) ??
      columns[0]
    );
  }
  return (
    columns.find((c) => /aguardando\s*test/.test(colText(c))) ??
    columns.find((c) => /a\s*fazer|bug/.test(colText(c))) ??
    columns[0]
  );
}

export async function fetchScreenBoardContext(
  screenKey: string,
  reviewId?: string | null
): Promise<{
  columns: QaBoardColumn[];
  cards: QaBoardCard[];
  linkedReviewCard: QaBoardCard | null;
}> {
  const colsPromise = supabase
    .from("qa_board_columns")
    .select("*")
    .order("position", { ascending: true });

  const cardsQuery = supabase
    .from("qa_board_cards")
    .select("*")
    .order("occurred_at", { ascending: false })
    .order("created_at", { ascending: false });

  const safeScreenKey = screenKey.replace(/"/g, '\\"');
  const safeReviewId = reviewId ? reviewId.replace(/"/g, '\\"') : "";
  const cardsPromise = safeReviewId
    ? cardsQuery.or(
        `screen_key.eq."${safeScreenKey}",screen_review_id.eq."${safeReviewId}"`
      )
    : cardsQuery.eq("screen_key", screenKey);

  const [colsRes, cardsRes] = await Promise.all([colsPromise, cardsPromise]);
  if (colsRes.error) throw colsRes.error;
  if (cardsRes.error) throw cardsRes.error;

  const columns = (colsRes.data ?? []) as QaBoardColumn[];
  const rawCards = (cardsRes.data ?? []) as QaBoardCard[];
  if (rawCards.length === 0) {
    return { columns, cards: [], linkedReviewCard: null };
  }

  const cardIds = rawCards.map((c) => c.id);
  const [attsRes, histRes] = await Promise.all([
    supabase
      .from("qa_board_card_attachments")
      .select("*")
      .in("card_id", cardIds)
      .order("created_at", { ascending: true }),
    supabase
      .from("qa_board_card_history")
      .select("*")
      .in("card_id", cardIds)
      .order("created_at", { ascending: false }),
  ]);

  if (attsRes.error) throw attsRes.error;
  if (histRes.error) throw histRes.error;

  const attsByCard = new Map<string, QaBoardCardAttachment[]>();
  for (const att of (attsRes.data ?? []) as QaBoardCardAttachment[]) {
    const arr = attsByCard.get(att.card_id) ?? [];
    arr.push(att);
    attsByCard.set(att.card_id, arr);
  }

  const histByCard = new Map<string, QaBoardCardHistory[]>();
  for (const h of (histRes.data ?? []) as QaBoardCardHistory[]) {
    const arr = histByCard.get(h.card_id) ?? [];
    arr.push(h);
    histByCard.set(h.card_id, arr);
  }

  const cards = rawCards.map((c) => ({
    ...c,
    attachments: attsByCard.get(c.id) ?? [],
    history: histByCard.get(c.id) ?? [],
  }));

  const linkedReviewCard = reviewId
    ? cards.find((c) => c.screen_review_id === reviewId) ?? null
    : null;

  return { columns, cards, linkedReviewCard };
}

function stripQaAutoBlockForSummary(notes: string): string {
  const startIdx = notes.indexOf(QA_AUTO_BLOCK_START);
  const endIdx = notes.indexOf(QA_AUTO_BLOCK_END);
  if (startIdx !== -1 && endIdx !== -1 && endIdx >= startIdx) {
    return `${notes.slice(0, startIdx)}\n${notes.slice(
      endIdx + QA_AUTO_BLOCK_END.length
    )}`.trim();
  }
  return notes
    .replaceAll(QA_AUTO_BLOCK_START, "")
    .replaceAll(QA_AUTO_BLOCK_END, "")
    .trim();
}

export async function syncScreenReviewToBoardCard(params: {
  review: QaScreenReview;
  previousStatus?: QaScreenStatus | null;
  developerName?: string;
  createNewCard?: boolean;
  customTitle?: string;
  columnId?: string;
  workItemType?: QaBoardWorkItemType;
  occurredAt?: string;
  tags?: string[];
  screenTypes?: string[];
  browsers?: string[];
  testedSystem?: string;
  linkedChecklistRunIds?: string[];
  cardChecklists?: QaCardChecklistSnapshot[];
  skipAutoAzurePush?: boolean;
}): Promise<QaBoardCard | null> {
  const {
    review,
    previousStatus,
    developerName,
    createNewCard = false,
    customTitle,
    columnId,
    workItemType: workItemTypeOverride,
    occurredAt: occurredAtOverride,
    tags: tagsOverride,
    screenTypes,
    browsers,
    testedSystem,
    linkedChecklistRunIds,
    cardChecklists,
    skipAutoAzurePush = false,
  } = params;

  const [colsRes, existingRes] = await Promise.all([
    supabase
      .from("qa_board_columns")
      .select("*")
      .order("position", { ascending: true }),
    supabase
      .from("qa_board_cards")
      .select("*")
      .eq("screen_review_id", review.id)
      .maybeSingle(),
  ]);

  if (colsRes.error) throw colsRes.error;
  if (existingRes.error) throw existingRes.error;

  const columns = (colsRes.data ?? []) as QaBoardColumn[];
  if (columns.length === 0) return null;

  const targetCol = resolveTargetColumnForStatus(columns, review.status);
  const chosenCol =
    (columnId ? columns.find((c) => c.id === columnId) : undefined) ??
    targetCol;

  const workItemType: QaBoardWorkItemType =
    workItemTypeOverride ??
    (review.status === "reprovada"
      ? "bug"
      : review.status === "com_alteracao" || review.has_changes
      ? "alteracao"
      : "tarefa");

  const priority: QaBoardPriority =
    review.status === "reprovada" ? "alta" : "media";

  const plainWithoutAuto = stripQaAutoBlockForSummary(
    stripDescriptionImages(review.notes || "")
  );
  const plainFirstLineRaw =
    plainWithoutAuto
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0)
      ?.replace(/^[-*•]+\s*/, "")
      .trim() ?? "";

  const plainFirstLine =
    plainFirstLineRaw.length > 90
      ? `${plainFirstLineRaw.slice(0, 87).trimEnd()}...`
      : plainFirstLineRaw;

  const title =
    customTitle?.trim() ||
    `${review.screen_name} — ${
      plainFirstLine || QA_STATUS_META[review.status].label
    }`;

  const baseTags = Array.from(
    new Set(
      [
        ...(tagsOverride ?? []),
        "Verificação QA",
        review.module_name,
        ...(review.has_changes ? ["Com alteração"] : []),
      ].filter(Boolean)
    )
  );

  const occurredAt =
    occurredAtOverride ||
    review.verified_at ||
    review.updated_at ||
    new Date().toISOString();

  const existingCard = (existingRes.data as QaBoardCard | null) ?? null;

  if (existingCard && createNewCard) {
    // Registro anterior já foi arquivado; preserva o card antigo no Histórico Geral desvinculando o screen_review_id
    const { error: detachErr } = await supabase
      .from("qa_board_cards")
      .update({ screen_review_id: null })
      .eq("id", existingCard.id);
    if (detachErr) throw detachErr;
  } else if (existingCard) {
    const statusChanged =
      previousStatus != null && previousStatus !== review.status;
    const nextColId =
      columnId && columns.some((c) => c.id === columnId)
        ? columnId
        : statusChanged
        ? targetCol.id
        : existingCard.column_id;

    const oldColTitle =
      columns.find((c) => c.id === existingCard.column_id)?.title ?? "";
    const nextColTitle =
      columns.find((c) => c.id === nextColId)?.title ?? targetCol.title;

    const mergedTags = tagsOverride
      ? Array.from(new Set(tagsOverride.map((t) => t.trim()).filter(Boolean)))
      : Array.from(
          new Set([
            ...(existingCard.tags ?? []).filter(
              (t) => review.has_changes || t !== "Com alteração"
            ),
            ...baseTags,
          ])
        );

    const updated = await updateBoardCard(existingCard, {
      column_id: nextColId,
      column_title: nextColTitle,
      old_column_title: oldColTitle,
      title,
      description: review.notes ?? "",
      work_item_type: workItemType,
      priority,
      screen_key: review.screen_key,
      screen_name: review.screen_name,
      module_name: review.module_name,
      developer_id: review.developer_id,
      developer_name: developerName,
      qa_responsible_name: review.qa_responsible_name ?? existingCard.qa_responsible_name ?? "",
      qa_responsible_email: review.qa_responsible_email ?? existingCard.qa_responsible_email ?? "",
      occurred_at: occurredAt,
      due_date: existingCard.due_date ?? null,
      tags: mergedTags,
      screen_types: screenTypes ?? existingCard.screen_types ?? [],
      browsers: browsers ?? existingCard.browsers ?? [],
      tested_system: testedSystem ?? existingCard.tested_system ?? "",
      linked_checklist_run_ids:
        linkedChecklistRunIds ?? existingCard.linked_checklist_run_ids ?? [],
      card_checklists: cardChecklists ?? existingCard.card_checklists ?? [],
    });
    clearBoardMemoryCache();
    return updated;
  }

  const { count, error: countErr } = await supabase
    .from("qa_board_cards")
    .select("*", { count: "exact", head: true })
    .eq("column_id", chosenCol.id);
  if (countErr) throw countErr;

  const hasReviewQa = Boolean(
    review.qa_responsible_name?.trim() || review.qa_responsible_email?.trim()
  );
  const created = await createBoardCard({
    screen_review_id: review.id,
    column_id: chosenCol.id,
    column_title: chosenCol.title,
    lane_id: null,
    lane_title: "",
    title,
    description: review.notes ?? "",
    work_item_type: workItemType,
    priority,
    screen_key: review.screen_key,
    screen_name: review.screen_name,
    module_name: review.module_name,
    developer_id: review.developer_id,
    developer_name: developerName,
    qa_responsible_name: hasReviewQa
      ? review.qa_responsible_name ?? ""
      : undefined,
    qa_responsible_email: hasReviewQa
      ? review.qa_responsible_email ?? ""
      : undefined,
    occurred_at: occurredAt,
    due_date: null,
    tags: baseTags,
    screen_types: screenTypes ?? [],
    browsers: browsers ?? [],
    tested_system: testedSystem ?? "",
    linked_checklist_run_ids: linkedChecklistRunIds ?? [],
    card_checklists: cardChecklists ?? [],
    position: (count ?? 0) + 1,
  });

  if (!skipAutoAzurePush) {
    // Se a integração com Azure DevOps estiver ativa, lança o novo card automaticamente lá também
    try {
      const cfg = await fetchAzureDevOpsConfig();
      if (cfg.enabled && cfg.auto_push_new_cards && cfg.has_token) {
        await pushBoardCardToAzureDevOps(created.id);
      }
    } catch {
      // Falha na integração externa não impede o salvamento local
    }
  }

  clearBoardMemoryCache();
  return created;
}

// ============================================================================
// CHECKLIST RUN -> BOARD CARDS AUTO-SYNC
// ============================================================================

export async function syncChecklistRunToLinkedBoardCards(
  run: QaChecklistRun
): Promise<number> {
  const { data, error } = await supabase
    .from("qa_board_cards")
    .select("*")
    .contains("linked_checklist_run_ids", [run.id]);
  if (error || !data || data.length === 0) return 0;

  const snap = checklistRunToCardSnapshot(run);
  const now = new Date().toISOString();
  let updatedCount = 0;

  for (const card of data as QaBoardCard[]) {
    if (card.azure_origin === "azure") continue;

    const currentList = Array.isArray(card.card_checklists)
      ? [...card.card_checklists]
      : [];
    const idx = currentList.findIndex(
      (c) => c.run_id === run.id || c.id === snap.id
    );
    if (idx >= 0) {
      currentList[idx] = snap;
    } else {
      currentList.push(snap);
    }

    const nextDescription = syncQaAutoBlockIntoDescription(
      card.description || "",
      {
        screenTypes: card.screen_types ?? [],
        browsers: card.browsers ?? [],
        testedSystem: card.tested_system ?? "",
        checklists: currentList,
      }
    );

    const { error: updErr } = await supabase
      .from("qa_board_cards")
      .update({
        card_checklists: currentList,
        description: nextDescription,
        updated_at: now,
      })
      .eq("id", card.id);
    if (!updErr) updatedCount++;
  }

  if (updatedCount > 0) {
    clearBoardMemoryCache();
  }
  return updatedCount;
}

// ============================================================================
// AZURE DEVOPS CLIENT WRAPPERS
// ============================================================================

async function parseJsonResponse<T>(
  res: Response,
  fallbackError: string
): Promise<T> {
  const raw = await res.text();
  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const trimmed = raw.trim();
  const looksJson =
    contentType.includes("application/json") ||
    trimmed.startsWith("{") ||
    trimmed.startsWith("[");

  if (looksJson && trimmed) {
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      // fall through to status-based error
    }
  }

  if (res.status === 504 || res.status === 408) {
    throw new Error(
      "A sincronização demorou mais que o tempo limite do servidor. Tente novamente em instantes."
    );
  }
  throw new Error(`${fallbackError} (HTTP ${res.status}).`);
}

export async function fetchAzureDevOpsConfig(): Promise<QaAzureDevOpsSettingsPublic> {
  const res = await fetch("/api/azure-devops/config", { cache: "no-store" });
  const data = await parseJsonResponse<
    QaAzureDevOpsSettingsPublic & { error?: string }
  >(res, "Erro ao carregar config do Azure DevOps");
  if (!res.ok) {
    throw new Error(data?.error || "Erro ao carregar config do Azure DevOps.");
  }
  return data as QaAzureDevOpsSettingsPublic;
}

export async function saveAzureDevOpsConfig(payload: {
  enabled?: boolean;
  organization?: string;
  project?: string;
  team?: string;
  board_name?: string;
  default_work_item_type?: string;
  bug_work_item_type?: string;
  pat_token?: string;
  clear_pat?: boolean;
  auto_push_new_cards?: boolean;
}): Promise<QaAzureDevOpsSettingsPublic> {
  const res = await fetch("/api/azure-devops/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<
    QaAzureDevOpsSettingsPublic & { error?: string }
  >(res, "Erro ao salvar config do Azure DevOps");
  if (!res.ok) {
    throw new Error(data?.error || "Erro ao salvar config do Azure DevOps.");
  }
  return data as QaAzureDevOpsSettingsPublic;
}

export async function testAzureDevOpsConnection(payload?: {
  organization?: string;
  project?: string;
  team?: string;
  board_name?: string;
  pat_token?: string;
}): Promise<{
  ok: boolean;
  boardName?: string;
  columns?: string[];
  workItemTypes?: string[];
  areaPath?: string;
  iterationPath?: string;
  error?: string;
}> {
  const res = await fetch("/api/azure-devops/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
  });
  return parseJsonResponse(res, "Erro ao testar conexão com Azure DevOps");
}

export async function syncAzureDevOpsBoardClient(opts?: {
  pushLocalPending?: boolean;
}): Promise<{
  ok: boolean;
  boardName: string;
  columnsSynced: number;
  columnsCreated: number;
  cardsImported: number;
  cardsUpdated: number;
  cardsPushed: number;
  cardsUnlinked?: number;
  attachmentsImported?: number;
  screensLinked?: number;
  error?: string;
}> {
  const res = await fetch("/api/azure-devops/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(opts ?? {}),
  });
  const data = await parseJsonResponse<{
    ok: boolean;
    boardName: string;
    columnsSynced: number;
    columnsCreated: number;
    cardsImported: number;
    cardsUpdated: number;
    cardsPushed: number;
    cardsUnlinked?: number;
    attachmentsImported?: number;
    screensLinked?: number;
    error?: string;
  }>(res, "Erro ao sincronizar Azure DevOps");
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "Erro ao sincronizar Azure DevOps.");
  }
  clearBoardMemoryCache();
  return data;
}

export async function pushBoardCardToAzureDevOps(
  cardId: string,
  force = false,
  mode: "full" | "column_only" | "attachments_only" = "full"
): Promise<{
  ok: boolean;
  skipped?: boolean;
  updated?: boolean;
  unlinked?: boolean;
  previous_azure_work_item_id?: number | null;
  attachmentsUploaded?: number;
  reason?: string;
  azure_work_item_id?: number;
  azure_work_item_url?: string;
  azure_work_item_type?: string;
  azure_state?: string;
  azure_board_column?: string;
  error?: string;
}> {
  const res = await fetch("/api/azure-devops/push-card", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cardId, force, mode }),
  });
  const data = await parseJsonResponse<{
    ok: boolean;
    skipped?: boolean;
    updated?: boolean;
    unlinked?: boolean;
    previous_azure_work_item_id?: number | null;
    attachmentsUploaded?: number;
    reason?: string;
    azure_work_item_id?: number;
    azure_work_item_url?: string;
    azure_work_item_type?: string;
    azure_state?: string;
    azure_board_column?: string;
    error?: string;
  }>(res, "Erro ao lançar card no Azure DevOps");
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "Erro ao lançar card no Azure DevOps.");
  }
  clearBoardMemoryCache();
  return data;
}

export async function fetchAzureDevOpsMembers(): Promise<QaAzureMember[]> {
  try {
    const res = await fetch("/api/azure-devops/members", { cache: "no-store" });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      ok?: boolean;
      members?: QaAzureMember[];
    };
    return Array.isArray(data?.members) ? data.members : [];
  } catch {
    return [];
  }
}

export async function fetchTeamsConfig(): Promise<
  import("./types").QaTeamsSettingsSummary | import("./types").QaTeamsSettingsPublic
> {
  const res = await fetch("/api/teams/config", {
    cache: "no-store",
    credentials: "same-origin",
  });
  const data = await parseJsonResponse<
    (
      | import("./types").QaTeamsSettingsSummary
      | import("./types").QaTeamsSettingsPublic
    ) & { error?: string }
  >(res, "Erro ao carregar configurações do Microsoft Teams");
  if (!res.ok) {
    throw new Error(
      data?.error || "Erro ao carregar configurações do Microsoft Teams."
    );
  }
  return data;
}

export async function unlockTeamsConfig(
  password: string
): Promise<import("./types").QaTeamsSettingsPublic> {
  const res = await fetch("/api/teams/unlock", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok || !data?.config) {
    throw new Error(data?.error || "Senha incorreta.");
  }
  return data.config as import("./types").QaTeamsSettingsPublic;
}

export async function lockTeamsConfig(): Promise<void> {
  try {
    await fetch("/api/teams/lock", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    // ignore network errors during lock cleanup
  }
}

export async function saveTeamsConfig(payload: {
  enabled?: boolean;
  delivery_mode?: import("./types").QaTeamsDeliveryMode;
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
  payload_mode?: import("./types").QaTeamsPayloadMode;
  app_base_url?: string;
  notify_on_card_create?: boolean;
  notify_on_bug_create?: boolean;
}): Promise<import("./types").QaTeamsSettingsPublic> {
  const res = await fetch("/api/teams/config", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<
    import("./types").QaTeamsSettingsPublic & { error?: string }
  >(res, "Erro ao salvar config do Microsoft Teams");
  if (!res.ok) {
    throw new Error(data?.error || "Erro ao salvar config do Microsoft Teams.");
  }
  return data as import("./types").QaTeamsSettingsPublic;
}

export async function testTeamsConnection(payload?: {
  delivery_mode?: import("./types").QaTeamsDeliveryMode;
  channel_name?: string;
  channel_email?: string;
  smtp_host?: string;
  smtp_port?: number;
  smtp_secure?: boolean;
  smtp_user?: string;
  smtp_pass?: string;
  smtp_from?: string;
  webhook_url?: string;
  payload_mode?: import("./types").QaTeamsPayloadMode;
  app_base_url?: string;
}): Promise<{
  ok: boolean;
  mode?: import("./types").QaTeamsDeliveryMode;
  channelName?: string;
  channelEmail?: string;
  error?: string;
}> {
  const res = await fetch("/api/teams/test", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
  });
  return parseJsonResponse(res, "Erro ao testar envio para o Microsoft Teams");
}

export async function notifyTeamsCardCreated(cardId: string): Promise<{
  ok: boolean;
  sent?: boolean;
  skipped?: boolean;
  reason?: string;
  error?: string;
}> {
  const res = await fetch("/api/teams/notify-card", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cardId }),
  });
  const data = await parseJsonResponse<{
    ok: boolean;
    sent?: boolean;
    skipped?: boolean;
    reason?: string;
    error?: string;
  }>(res, "Erro ao postar no Microsoft Teams");
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "Erro ao postar no Microsoft Teams.");
  }
  return data;
}
