import { QA_ATTACHMENTS_BUCKET, supabase } from "./supabase";
import {
  DEFAULT_RETENTION_SETTINGS,
  type QaRetentionSettings,
} from "./retention";
import type {
  QaAttachment,
  QaChecklist,
  QaChecklistItem,
  QaChecklistRun,
  QaChecklistRunItem,
  QaCustomNode,
  QaDeveloper,
  QaDevice,
  QaDeviceCategory,
  QaHiddenScreen,
  QaProgressionStatus,
  QaRunItemStatus,
  QaRunStatus,
  QaScreenReview,
  QaScreenReviewHistory,
  QaScreenStatus,
} from "./types";

// ============================================================================
// DEVELOPERS
// ============================================================================

export async function fetchDevelopers(): Promise<QaDeveloper[]> {
  const { data, error } = await supabase
    .from("qa_developers")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as QaDeveloper[];
}

export async function createDeveloper(payload: {
  name: string;
  role: string;
  email: string;
  avatar_color: string;
  active?: boolean;
  user_id?: string | null;
}): Promise<QaDeveloper> {
  const { data, error } = await supabase
    .from("qa_developers")
    .insert({
      name: payload.name.trim(),
      role: payload.role.trim() || "Front-end",
      email: payload.email.trim(),
      avatar_color: payload.avatar_color || "#0052A5",
      active: payload.active ?? true,
      user_id: payload.user_id || null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as QaDeveloper;
}

export async function updateDeveloper(
  id: string,
  payload: Partial<{
    name: string;
    role: string;
    email: string;
    avatar_color: string;
    active: boolean;
    user_id: string | null;
  }>
): Promise<QaDeveloper> {
  const { data, error } = await supabase
    .from("qa_developers")
    .update({
      ...payload,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as QaDeveloper;
}

export async function deleteDeveloper(id: string): Promise<void> {
  const { error } = await supabase.from("qa_developers").delete().eq("id", id);
  if (error) throw error;
}

// ============================================================================
// DEVICES / AMBIENTE DE TESTE (qa_devices)
// ============================================================================

export async function fetchDevices(): Promise<QaDevice[]> {
  const { data, error } = await supabase
    .from("qa_devices")
    .select("*")
    .order("position", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as QaDevice[];
}

export async function createDevice(payload: {
  name: string;
  category: QaDeviceCategory;
  description?: string;
  icon?: string;
  active?: boolean;
  position?: number;
}): Promise<QaDevice> {
  const { data, error } = await supabase
    .from("qa_devices")
    .insert({
      name: payload.name.trim(),
      category: payload.category,
      description: (payload.description ?? "").trim(),
      icon: payload.icon || "monitor",
      active: payload.active ?? true,
      position: payload.position ?? 0,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as QaDevice;
}

export async function updateDevice(
  id: string,
  payload: Partial<{
    name: string;
    category: QaDeviceCategory;
    description: string;
    icon: string;
    active: boolean;
    position: number;
  }>
): Promise<QaDevice> {
  const updateBody: Record<string, unknown> = {
    ...payload,
    updated_at: new Date().toISOString(),
  };
  if (payload.name !== undefined) updateBody.name = payload.name.trim();
  if (payload.description !== undefined)
    updateBody.description = payload.description.trim();

  const { data, error } = await supabase
    .from("qa_devices")
    .update(updateBody)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as QaDevice;
}

export async function deleteDevice(id: string): Promise<void> {
  const { error } = await supabase.from("qa_devices").delete().eq("id", id);
  if (error) throw error;
}

// ============================================================================
// SCREEN REVIEWS & HISTORY
// ============================================================================

export async function fetchScreenReviews(): Promise<QaScreenReview[]> {
  const { data, error } = await supabase
    .from("qa_screen_reviews")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as QaScreenReview[];
}

export async function fetchScreenReviewHistory(
  screenReviewId: string
): Promise<QaScreenReviewHistory[]> {
  const { data, error } = await supabase
    .from("qa_screen_review_history")
    .select("*")
    .eq("screen_review_id", screenReviewId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as QaScreenReviewHistory[];
}

export async function fetchAllScreenReviewHistory(
  limit = 300
): Promise<QaScreenReviewHistory[]> {
  const { data, error } = await supabase
    .from("qa_screen_review_history")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as QaScreenReviewHistory[];
}

export async function upsertScreenReview(payload: {
  screen_key: string;
  screen_name: string;
  module_name: string;
  status: QaScreenStatus;
  has_changes: boolean;
  developer_id: string | null;
  qa_responsible_name?: string;
  qa_responsible_email?: string;
  progression_status_id?: string | null;
  notes: string;
  verified_by?: string;
}): Promise<QaScreenReview> {
  const now = new Date().toISOString();
  const upsertRow: Record<string, unknown> = {
    screen_key: payload.screen_key,
    screen_name: payload.screen_name,
    module_name: payload.module_name,
    status: payload.status,
    has_changes: payload.has_changes,
    developer_id: payload.developer_id,
    notes: payload.notes,
    verified_by: payload.verified_by ?? "QA",
    verified_at: now,
    updated_at: now,
  };
  if (payload.qa_responsible_name !== undefined) {
    upsertRow.qa_responsible_name = payload.qa_responsible_name;
  }
  if (payload.qa_responsible_email !== undefined) {
    upsertRow.qa_responsible_email = payload.qa_responsible_email;
  }
  if (payload.progression_status_id !== undefined) {
    upsertRow.progression_status_id = payload.progression_status_id;
  }

  const { data, error } = await supabase
    .from("qa_screen_reviews")
    .upsert(upsertRow, { onConflict: "screen_key" })
    .select("*")
    .single();
  if (error) throw error;

  const review = data as QaScreenReview;

  await supabase.from("qa_screen_review_history").insert({
    screen_review_id: review.id,
    status: review.status,
    has_changes: review.has_changes,
    developer_id: review.developer_id,
    notes: review.notes,
  });

  return review;
}

// ============================================================================
// CHECKLIST TEMPLATES
// ============================================================================

export async function fetchChecklists(): Promise<QaChecklist[]> {
  const [checklistsRes, itemsRes] = await Promise.all([
    supabase
      .from("qa_checklists")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("qa_checklist_items")
      .select("*")
      .order("position", { ascending: true }),
  ]);
  if (checklistsRes.error) throw checklistsRes.error;
  if (itemsRes.error) throw itemsRes.error;

  const itemsByChecklist = new Map<string, QaChecklistItem[]>();
  for (const item of (itemsRes.data ?? []) as QaChecklistItem[]) {
    const arr = itemsByChecklist.get(item.checklist_id) ?? [];
    arr.push(item);
    itemsByChecklist.set(item.checklist_id, arr);
  }

  return ((checklistsRes.data ?? []) as QaChecklist[]).map((c) => ({
    ...c,
    items: itemsByChecklist.get(c.id) ?? [],
  }));
}

export async function saveChecklistTemplate(payload: {
  id?: string;
  title: string;
  description: string;
  category: string;
  items: {
    title: string;
    description?: string;
    options: string[];
    required: boolean;
  }[];
}): Promise<QaChecklist> {
  const now = new Date().toISOString();
  let checklistId = payload.id;

  if (checklistId) {
    const { error } = await supabase
      .from("qa_checklists")
      .update({
        title: payload.title.trim(),
        description: payload.description.trim(),
        category: payload.category.trim() || "Geral",
        updated_at: now,
      })
      .eq("id", checklistId);
    if (error) throw error;

    const { error: delError } = await supabase
      .from("qa_checklist_items")
      .delete()
      .eq("checklist_id", checklistId);
    if (delError) throw delError;
  } else {
    const { data, error } = await supabase
      .from("qa_checklists")
      .insert({
        title: payload.title.trim(),
        description: payload.description.trim(),
        category: payload.category.trim() || "Geral",
      })
      .select("*")
      .single();
    if (error) throw error;
    checklistId = (data as QaChecklist).id;
  }

  if (payload.items.length > 0) {
    const rows = payload.items
      .filter((i) => i.title.trim().length > 0)
      .map((item, idx) => {
        const cleanOptions = (item.options ?? [])
          .map((o) => o.trim())
          .filter(Boolean);
        return {
          checklist_id: checklistId!,
          title: item.title.trim(),
          description: (item.description ?? "").trim(),
          options: cleanOptions,
          position: idx + 1,
          required: item.required,
        };
      });
    if (rows.length > 0) {
      const { error: insError } = await supabase
        .from("qa_checklist_items")
        .insert(rows);
      if (insError) throw insError;
    }
  }

  const all = await fetchChecklists();
  const created = all.find((c) => c.id === checklistId);
  if (!created) throw new Error("Checklist não encontrado após salvar.");
  return created;
}

export async function deleteChecklistTemplate(id: string): Promise<void> {
  const { error } = await supabase.from("qa_checklists").delete().eq("id", id);
  if (error) throw error;
}

// ============================================================================
// CHECKLIST RUNS (LINKED TO SCREENS)
// ============================================================================

export async function fetchChecklistRuns(): Promise<QaChecklistRun[]> {
  const [runsRes, itemsRes] = await Promise.all([
    supabase
      .from("qa_checklist_runs")
      .select("*")
      .order("launched_at", { ascending: false }),
    supabase
      .from("qa_checklist_run_items")
      .select("*")
      .order("position", { ascending: true }),
  ]);
  if (runsRes.error) throw runsRes.error;
  if (itemsRes.error) throw itemsRes.error;

  const itemsByRun = new Map<string, QaChecklistRunItem[]>();
  for (const item of (itemsRes.data ?? []) as QaChecklistRunItem[]) {
    const arr = itemsByRun.get(item.run_id) ?? [];
    arr.push(item);
    itemsByRun.set(item.run_id, arr);
  }

  return ((runsRes.data ?? []) as QaChecklistRun[]).map((r) => ({
    ...r,
    items: itemsByRun.get(r.id) ?? [],
  }));
}

export async function launchChecklistToScreens(payload: {
  checklist: QaChecklist;
  screens: { screen_key: string; screen_name: string; module_name: string }[];
  developer_id?: string | null;
  notes?: string;
}): Promise<QaChecklistRun[]> {
  const createdRuns: QaChecklistRun[] = [];
  const templateItems = payload.checklist.items ?? [];

  for (const scr of payload.screens) {
    const { data: runData, error: runErr } = await supabase
      .from("qa_checklist_runs")
      .insert({
        checklist_id: payload.checklist.id,
        screen_key: scr.screen_key,
        screen_name: scr.screen_name,
        module_name: scr.module_name,
        title: payload.checklist.title,
        status: "em_andamento",
        developer_id: payload.developer_id ?? null,
        has_changes: false,
        notes: payload.notes ?? "",
      })
      .select("*")
      .single();
    if (runErr) throw runErr;

    const run = runData as QaChecklistRun;
    if (templateItems.length > 0) {
      const runItems = templateItems.map((it, idx) => {
        const opts =
          Array.isArray(it.options) && it.options.length > 0
            ? it.options
            : it.description?.trim()
            ? [it.description.trim()]
            : [];
        return {
          run_id: run.id,
          checklist_item_id: it.id,
          title: it.title,
          description: it.description,
          options: opts,
          checked_options: [],
          position: idx + 1,
          status: "pendente" as QaRunItemStatus,
          note: "",
        };
      });
      const { error: riErr } = await supabase
        .from("qa_checklist_run_items")
        .insert(runItems);
      if (riErr) throw riErr;
    }

    createdRuns.push(run);
  }

  return createdRuns;
}

export async function updateChecklistRunItem(
  itemId: string,
  payload: {
    status?: QaRunItemStatus;
    note?: string;
    checked_options?: number[];
  }
): Promise<QaChecklistRunItem> {
  const updateBody: Record<string, unknown> = { ...payload };
  if (payload.status !== undefined) {
    updateBody.checked_at =
      payload.status !== "pendente" ? new Date().toISOString() : null;
  }

  const { data, error } = await supabase
    .from("qa_checklist_run_items")
    .update(updateBody)
    .eq("id", itemId)
    .select("*")
    .single();
  if (error) throw error;
  return data as QaChecklistRunItem;
}

export async function updateChecklistRunMeta(
  runId: string,
  payload: Partial<{
    status: QaRunStatus;
    developer_id: string | null;
    has_changes: boolean;
    notes: string;
    completed_at: string | null;
  }>
): Promise<QaChecklistRun> {
  const { data, error } = await supabase
    .from("qa_checklist_runs")
    .update({
      ...payload,
      updated_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .select("*")
    .single();
  if (error) throw error;
  return data as QaChecklistRun;
}

export async function deleteChecklistRun(runId: string): Promise<void> {
  const { error } = await supabase
    .from("qa_checklist_runs")
    .delete()
    .eq("id", runId);
  if (error) throw error;
}

// ============================================================================
// ATTACHMENTS (IMAGES & VIDEOS + CTRL+V)
// ============================================================================

export async function fetchAttachments(): Promise<QaAttachment[]> {
  const { data, error } = await supabase
    .from("qa_attachments")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as QaAttachment[];
}

function sanitizeFileName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-80);
}

export async function uploadAttachment(payload: {
  file: File;
  screen_key: string;
  run_id?: string | null;
  run_item_id?: string | null;
  caption?: string;
}): Promise<QaAttachment> {
  const { file, screen_key, run_id = null, run_item_id = null, caption = "" } =
    payload;
  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");
  if (!isVideo && !isImage) {
    throw new Error(
      `Tipo de arquivo não suportado (${file.type || file.name}). Envie imagens ou vídeos.`
    );
  }

  const extFromName = file.name.includes(".")
    ? file.name.split(".").pop()
    : isVideo
    ? "mp4"
    : "png";
  const safeBase = sanitizeFileName(
    file.name || `colado_${Date.now()}.${extFromName}`
  );
  const folder = screen_key.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/^_+/, "");
  const storagePath = `${folder || "geral"}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}-${safeBase}`;

  const { error: uploadError } = await supabase.storage
    .from(QA_ATTACHMENTS_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data: urlData } = supabase.storage
    .from(QA_ATTACHMENTS_BUCKET)
    .getPublicUrl(storagePath);

  const { data: row, error: dbError } = await supabase
    .from("qa_attachments")
    .insert({
      screen_key,
      run_id,
      run_item_id,
      file_name: file.name || safeBase,
      file_type: isVideo ? "video" : "image",
      mime_type: file.type,
      file_size: file.size,
      storage_path: storagePath,
      public_url: urlData.publicUrl,
      caption,
    })
    .select("*")
    .single();

  if (dbError) {
    await supabase.storage.from(QA_ATTACHMENTS_BUCKET).remove([storagePath]);
    throw dbError;
  }

  return row as QaAttachment;
}

export async function updateAttachmentCaption(
  id: string,
  caption: string
): Promise<QaAttachment> {
  const { data, error } = await supabase
    .from("qa_attachments")
    .update({ caption })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as QaAttachment;
}

export async function deleteAttachment(attachment: QaAttachment): Promise<void> {
  if (attachment.storage_path) {
    await supabase.storage
      .from(QA_ATTACHMENTS_BUCKET)
      .remove([attachment.storage_path]);
  }
  const { error } = await supabase
    .from("qa_attachments")
    .delete()
    .eq("id", attachment.id);
  if (error) throw error;
}


// ============================================================================
// CUSTOM SCREENS & MODULES (qa_custom_nodes)
// ============================================================================

export async function fetchCustomNodes(): Promise<QaCustomNode[]> {
  const { data, error } = await supabase
    .from("qa_custom_nodes")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as QaCustomNode[];
}

export function slugifyScreenRoute(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `/custom/${base || "tela"}-${Date.now().toString(36).slice(-4)}`;
}

export async function createCustomNode(payload: {
  name: string;
  is_module: boolean;
  parent_id: string | null;
  linked_screen_keys: string[];
  icon: string;
}): Promise<QaCustomNode> {
  const screenKey = payload.is_module
    ? null
    : slugifyScreenRoute(payload.name);

  const { data, error } = await supabase
    .from("qa_custom_nodes")
    .insert({
      name: payload.name.trim(),
      is_module: payload.is_module,
      screen_key: screenKey,
      parent_id: payload.parent_id || null,
      linked_screen_keys: payload.is_module ? payload.linked_screen_keys : [],
      icon: payload.icon || "box",
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as QaCustomNode;
}

export async function updateCustomNode(
  id: string,
  payload: {
    name: string;
    is_module: boolean;
    screen_key: string | null;
    parent_id: string | null;
    linked_screen_keys: string[];
    icon: string;
  }
): Promise<QaCustomNode> {
  const nextScreenKey = payload.is_module
    ? null
    : payload.screen_key || slugifyScreenRoute(payload.name);

  const { data, error } = await supabase
    .from("qa_custom_nodes")
    .update({
      name: payload.name.trim(),
      is_module: payload.is_module,
      screen_key: nextScreenKey,
      parent_id: payload.parent_id || null,
      linked_screen_keys: payload.is_module ? payload.linked_screen_keys : [],
      icon: payload.icon || "box",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as QaCustomNode;
}

export async function deleteCustomNode(id: string): Promise<void> {
  const { error } = await supabase
    .from("qa_custom_nodes")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function fetchHiddenScreens(): Promise<QaHiddenScreen[]> {
  const { data, error } = await supabase
    .from("qa_hidden_screens")
    .select("*")
    .order("hidden_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as QaHiddenScreen[];
}

export async function hideSidebarScreen(payload: {
  screen_key: string;
  label: string;
  module_name: string;
}): Promise<QaHiddenScreen> {
  const { data, error } = await supabase
    .from("qa_hidden_screens")
    .upsert(
      {
        screen_key: payload.screen_key,
        label: payload.label,
        module_name: payload.module_name,
        hidden_at: new Date().toISOString(),
      },
      { onConflict: "screen_key" }
    )
    .select("*")
    .single();
  if (error) throw error;
  return data as QaHiddenScreen;
}

export async function restoreSidebarScreen(screenKey: string): Promise<void> {
  const { error } = await supabase
    .from("qa_hidden_screens")
    .delete()
    .eq("screen_key", screenKey);
  if (error) throw error;
}

// ============================================================================
// SCREEN PROGRESSION STATUSES
// ============================================================================

function slugifyProgressionStatus(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "status"}-${Date.now().toString(36).slice(-4)}`;
}

export async function fetchProgressionStatuses(): Promise<QaProgressionStatus[]> {
  const { data, error } = await supabase
    .from("qa_progression_statuses")
    .select("*")
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as QaProgressionStatus[];
}

export async function createProgressionStatus(payload: {
  name: string;
  description?: string;
  color: string;
  is_ready: boolean;
  is_default?: boolean;
  position: number;
}): Promise<QaProgressionStatus> {
  const now = new Date().toISOString();
  if (payload.is_default) {
    const { error: resetErr } = await supabase
      .from("qa_progression_statuses")
      .update({ is_default: false, updated_at: now })
      .eq("is_default", true);
    if (resetErr) throw resetErr;
  }

  const { data, error } = await supabase
    .from("qa_progression_statuses")
    .insert({
      name: payload.name.trim(),
      slug: slugifyProgressionStatus(payload.name),
      description: (payload.description ?? "").trim(),
      color: payload.color || "#0052A5",
      is_ready: payload.is_ready,
      is_default: Boolean(payload.is_default),
      position: payload.position,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as QaProgressionStatus;
}

export async function updateProgressionStatus(
  id: string,
  payload: Partial<{
    name: string;
    description: string;
    color: string;
    is_ready: boolean;
    is_default: boolean;
    position: number;
  }>
): Promise<QaProgressionStatus> {
  const now = new Date().toISOString();
  if (payload.is_default) {
    const { error: resetErr } = await supabase
      .from("qa_progression_statuses")
      .update({ is_default: false, updated_at: now })
      .neq("id", id)
      .eq("is_default", true);
    if (resetErr) throw resetErr;
  }

  const updateBody: Record<string, unknown> = {
    ...payload,
    updated_at: now,
  };
  if (payload.name !== undefined) {
    updateBody.name = payload.name.trim();
  }
  if (payload.description !== undefined) {
    updateBody.description = payload.description.trim();
  }

  const { data, error } = await supabase
    .from("qa_progression_statuses")
    .update(updateBody)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as QaProgressionStatus;
}

export async function reorderProgressionStatuses(
  orderedIds: string[]
): Promise<void> {
  const now = new Date().toISOString();
  const results = await Promise.all(
    orderedIds.map((id, idx) =>
      supabase
        .from("qa_progression_statuses")
        .update({ position: idx + 1, updated_at: now })
        .eq("id", id)
    )
  );
  const firstErr = results.find((r) => r.error)?.error;
  if (firstErr) throw firstErr;
}

export async function deleteProgressionStatus(id: string): Promise<void> {
  const { error } = await supabase
    .from("qa_progression_statuses")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function upsertScreenProgression(payload: {
  screen_key: string;
  screen_name: string;
  module_name: string;
  progression_status_id: string | null;
}): Promise<QaScreenReview> {
  const now = new Date().toISOString();
  const { data: existing, error: fetchErr } = await supabase
    .from("qa_screen_reviews")
    .select("*")
    .eq("screen_key", payload.screen_key)
    .maybeSingle();
  if (fetchErr) throw fetchErr;

  if (existing) {
    const { data, error } = await supabase
      .from("qa_screen_reviews")
      .update({
        progression_status_id: payload.progression_status_id,
        updated_at: now,
      })
      .eq("id", (existing as QaScreenReview).id)
      .select("*")
      .single();
    if (error) throw error;
    return data as QaScreenReview;
  }

  const { data, error } = await supabase
    .from("qa_screen_reviews")
    .insert({
      screen_key: payload.screen_key,
      screen_name: payload.screen_name,
      module_name: payload.module_name,
      status: "pendente",
      has_changes: false,
      developer_id: null,
      notes: "",
      verified_by: "QA",
      verified_at: null,
      progression_status_id: payload.progression_status_id,
      updated_at: now,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as QaScreenReview;
}

// ============================================================================
// RETENTION & HISTORY CUTOFF SETTINGS
// ============================================================================

export async function fetchRetentionSettings(): Promise<QaRetentionSettings> {
  const { data, error } = await supabase
    .from("qa_retention_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();
  if (error) throw error;
  if (!data) return { ...DEFAULT_RETENTION_SETTINGS };
  return data as QaRetentionSettings;
}

export async function updateRetentionSettings(
  payload: Partial<
    Pick<
      QaRetentionSettings,
      | "screen_retention_days"
      | "screen_cutoff_at"
      | "board_retention_days"
      | "board_reset_mode"
      | "board_cutoff_at"
    >
  >
): Promise<QaRetentionSettings> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("qa_retention_settings")
    .upsert(
      {
        id: "default",
        ...payload,
        updated_at: now,
      },
      { onConflict: "id" }
    )
    .select("*")
    .single();
  if (error) throw error;
  return data as QaRetentionSettings;
}
