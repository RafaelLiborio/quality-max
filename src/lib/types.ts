export type QaScreenStatus =
  | "pendente"
  | "em_teste"
  | "aprovada"
  | "com_alteracao"
  | "reprovada";

export type QaRunStatus = "em_andamento" | "concluido" | "reprovado";

export type QaRunItemStatus = "pendente" | "aprovado" | "reprovado" | "na";

export interface QaDeveloper {
  id: string;
  name: string;
  role: string;
  email: string;
  avatar_color: string;
  active: boolean;
  user_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface QaNotification {
  id: string;
  user_id: string;
  card_id: string | null;
  card_code: number | null;
  card_title: string;
  work_item_type: string;
  screen_name: string;
  module_name: string;
  reason: "dev_assigned" | "qa_assigned" | "dev_and_qa" | "card_assigned";
  title: string;
  message: string;
  actor_name: string;
  actor_user_id: string | null;
  read_at: string | null;
  created_at: string;
}

export type QaDeviceCategory = "dispositivo" | "navegador" | "sistema";

export interface QaDevice {
  id: string;
  name: string;
  category: QaDeviceCategory;
  description: string;
  icon: string;
  active: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface QaAzureMember {
  id: string;
  displayName: string;
  uniqueName: string;
}

export type QaBugSeverity =
  | "1 - Critical"
  | "2 - High"
  | "3 - Medium"
  | "4 - Low";

export const BUG_SEVERITY_OPTIONS: { value: QaBugSeverity; label: string; color: string }[] = [
  { value: "1 - Critical", label: "1 - Crítica", color: "#E11D48" },
  { value: "2 - High", label: "2 - Alta", color: "#EA580C" },
  { value: "3 - Medium", label: "3 - Média", color: "#D97706" },
  { value: "4 - Low", label: "4 - Baixa", color: "#64748B" },
];

export interface QaProgressionStatus {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  is_ready: boolean;
  is_default: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface QaScreenReview {
  id: string;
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
  verified_at: string | null;
  verified_by: string;
  created_at: string;
  updated_at: string;
}

export interface QaScreenReviewHistory {
  id: string;
  screen_review_id: string;
  status: QaScreenStatus;
  has_changes: boolean;
  developer_id: string | null;
  notes: string;
  created_at: string;
}

export interface QaChecklistItem {
  id: string;
  checklist_id: string;
  title: string;
  description: string;
  options?: string[];
  position: number;
  required: boolean;
  created_at: string;
}

export interface QaChecklist {
  id: string;
  title: string;
  description: string;
  category: string;
  created_at: string;
  updated_at: string;
  items?: QaChecklistItem[];
}

export interface QaChecklistRunItem {
  id: string;
  run_id: string;
  checklist_item_id: string | null;
  title: string;
  description: string;
  options?: string[];
  checked_options?: number[];
  position: number;
  status: QaRunItemStatus;
  note: string;
  checked_at: string | null;
}

export interface QaChecklistRun {
  id: string;
  checklist_id: string;
  screen_key: string;
  screen_name: string;
  module_name: string;
  title: string;
  status: QaRunStatus;
  developer_id: string | null;
  has_changes: boolean;
  notes: string;
  launched_at: string;
  completed_at: string | null;
  updated_at: string;
  items?: QaChecklistRunItem[];
}

export interface QaAttachment {
  id: string;
  screen_key: string;
  run_id: string | null;
  run_item_id: string | null;
  file_name: string;
  file_type: "image" | "video";
  mime_type: string;
  file_size: number;
  storage_path: string;
  public_url: string;
  caption: string;
  created_at: string;
}

export interface QaCustomNode {
  id: string;
  name: string;
  is_module: boolean;
  screen_key: string | null;
  parent_id: string | null;
  linked_screen_keys: string[];
  icon: string;
  created_at: string;
  updated_at: string;
}

export interface QaHiddenScreen {
  screen_key: string;
  label: string;
  module_name: string;
  hidden_at: string;
}

export type QaBoardWorkItemType = "bug" | "alteracao" | "melhoria" | "tarefa";
export type QaBoardPriority = "critica" | "alta" | "media" | "baixa";
export type QaAzureOrigin = "local" | "azure" | "qualitymax";

export interface QaCardChecklistItemSnapshot {
  id: string;
  title: string;
  options: string[];
  checked_options: number[];
  note?: string;
}

export interface QaCardChecklistSnapshot {
  id: string;
  checklist_id?: string | null;
  run_id?: string | null;
  title: string;
  items: QaCardChecklistItemSnapshot[];
}

export interface QaAzureDevOpsSettingsPublic {
  id: string;
  enabled: boolean;
  organization: string;
  project: string;
  team: string;
  board_name: string;
  default_work_item_type: string;
  bug_work_item_type: string;
  auto_push_new_cards: boolean;
  has_token: boolean;
  token_source: "env" | "db" | "none";
  pat_masked: string;
  last_synced_at: string | null;
  last_sync_status: string | null;
  last_sync_error: string | null;
  updated_at: string;
}

export type QaTeamsDeliveryMode = "email" | "desktop" | "webhook";

export type QaTeamsPayloadMode =
  | "unified"
  | "adaptive_card"
  | "power_automate";

export interface QaTeamsSettingsPublic {
  locked?: false;
  id: string;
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
  smtp_from: string;
  has_smtp_pass: boolean;
  smtp_pass_masked: string;
  smtp_source: "db" | "env" | "none";
  has_email_config: boolean;
  payload_mode: QaTeamsPayloadMode;
  app_base_url: string;
  notify_on_card_create: boolean;
  notify_on_bug_create: boolean;
  has_webhook: boolean;
  webhook_masked: string;
  webhook_source: "db" | "env" | "none";
  last_sent_at: string | null;
  last_status: string | null;
  last_error: string | null;
  updated_at: string;
}

export interface QaTeamsSettingsSummary {
  locked: true;
  enabled: boolean;
  delivery_mode: QaTeamsDeliveryMode;
  channel_name: string;
  notify_on_card_create: boolean;
  notify_on_bug_create: boolean;
  is_configured: boolean;
  channel_link: string;
  app_base_url: string;
}

export interface QaBoardColumn {
  id: string;
  title: string;
  slug: string;
  color: string;
  wip_limit: number | null;
  position: number;
  is_done: boolean;
  azure_column_id?: string | null;
  azure_column_name?: string | null;
  azure_column_type?: string | null;
  azure_state_mappings?: Record<string, string> | null;
  created_at: string;
  updated_at: string;
}

export interface QaBoardLane {
  id: string;
  title: string;
  slug: string;
  color: string;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface QaBoardCardAttachment {
  id: string;
  card_id: string;
  file_name: string;
  file_type: "image" | "video" | "file";
  mime_type: string;
  file_size: number;
  storage_path: string;
  public_url: string;
  created_at: string;
}

export interface QaBoardCardHistory {
  id: string;
  card_id: string;
  action: string;
  summary: string;
  from_column_title: string | null;
  to_column_title: string | null;
  from_lane_title: string | null;
  to_lane_title: string | null;
  developer_id: string | null;
  changed_by: string;
  created_at: string;
}

export interface QaBoardCardMessage {
  id: string;
  card_id: string;
  sender_user_id: string | null;
  sender_name: string;
  sender_email: string;
  sender_job_title: string;
  sender_avatar_url: string | null;
  message_type: "text" | "audio";
  body: string;
  audio_url: string | null;
  audio_storage_path: string | null;
  audio_mime_type: string | null;
  audio_duration_seconds: number | null;
  created_at: string;
}

export type QaDueDateOwner = "dev" | "qa";

export const QA_USER_ROLE_OPTIONS = [
  "PO",
  "Back-end",
  "Front-end",
  "QA",
  "Tech-lead",
  "Design",
] as const;

export type QaUserRole = (typeof QA_USER_ROLE_OPTIONS)[number];
export type QaUserApprovalStatus = "pending" | "approved" | "rejected";
export type QaUserThemeMode = "light" | "dark";
export type QaUserAccentColor = "purple" | "blue" | "emerald" | "slate";

export interface QaUserPublic {
  id: string;
  email: string;
  full_name: string;
  job_title: string;
  avatar_url: string | null;
  is_admin: boolean;
  active: boolean;
  approval_status: QaUserApprovalStatus;
  theme_mode: QaUserThemeMode;
  accent_color: QaUserAccentColor;
  pinned_screens: string[];
  allowed_modules: string[] | null;
  allowed_screens: string[] | null;
  has_custom_teams_password: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export function isQaRoleUser(
  user?: Pick<QaUserPublic, "job_title"> | null
): boolean {
  const title = (user?.job_title || "").trim();
  if (!title) return false;
  return /\bqa\b/i.test(title);
}

export interface QaUserListItem extends QaUserPublic {
  teams_configured: boolean;
  teams_enabled: boolean;
  teams_delivery_mode: QaTeamsDeliveryMode | null;
  teams_channel_name: string | null;
}

export interface QaUserRegisterPayload {
  full_name: string;
  job_title?: string;
  email: string;
  password: string;
  avatar_url?: string | null;
  theme_mode: QaUserThemeMode;
  accent_color: QaUserAccentColor;
  pinned_screens: string[];
  allowed_modules?: string[] | null;
  allowed_screens?: string[] | null;
  teams_enabled: boolean;
  teams_delivery_mode: QaTeamsDeliveryMode;
  teams_team_name?: string;
  teams_channel_name?: string;
  teams_channel_link?: string;
  teams_channel_email?: string;
  teams_smtp_host?: string;
  teams_smtp_port?: number;
  teams_smtp_secure?: boolean;
  teams_smtp_user?: string;
  teams_smtp_pass?: string;
  teams_smtp_from?: string;
  teams_webhook_url?: string;
  teams_payload_mode?: QaTeamsPayloadMode;
  teams_notify_on_card_create?: boolean;
  teams_notify_on_bug_create?: boolean;
  teams_security_password: string;
  auto_login?: boolean;
}

export interface QaBoardCard {
  id: string;
  code: number;
  screen_review_id?: string | null;
  column_id: string;
  lane_id: string | null;
  title: string;
  description: string;
  work_item_type: QaBoardWorkItemType;
  priority: QaBoardPriority;
  screen_key: string | null;
  screen_name: string;
  module_name: string;
  developer_id: string | null;
  qa_responsible_name?: string;
  qa_responsible_email?: string;
  parent_card_id?: string | null;
  azure_parent_work_item_id?: number | null;
  severity?: string | null;
  occurred_at: string;
  due_date: string | null;
  due_date_owner?: QaDueDateOwner | null;
  tags: string[];
  screen_types?: string[];
  browsers?: string[];
  tested_system?: string;
  linked_checklist_run_ids?: string[];
  card_checklists?: QaCardChecklistSnapshot[];
  azure_work_item_id?: number | null;
  azure_work_item_url?: string | null;
  azure_work_item_type?: string | null;
  azure_origin?: QaAzureOrigin;
  azure_state?: string | null;
  azure_board_column?: string | null;
  azure_rev?: number | null;
  azure_synced_at?: string | null;
  teams_notified_at?: string | null;
  position: number;
  created_at: string;
  updated_at: string;
  attachments?: QaBoardCardAttachment[];
  history?: QaBoardCardHistory[];
}

export const BOARD_TYPE_META: Record<
  QaBoardWorkItemType,
  {
    label: string;
    accentColor: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  bug: {
    label: "Bug",
    accentColor: "#E11D48",
    dotClass: "bg-rose-500",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
  },
  alteracao: {
    label: "Alteração",
    accentColor: "#D97706",
    dotClass: "bg-amber-500",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  melhoria: {
    label: "Melhoria",
    accentColor: "#7C3AED",
    dotClass: "bg-violet-500",
    badgeClass:
      "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800",
  },
  tarefa: {
    label: "Tarefa",
    accentColor: "#0052A5",
    dotClass: "bg-blue-600",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  },
};

export const BOARD_PRIORITY_META: Record<
  QaBoardPriority,
  {
    label: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  critica: {
    label: "Crítica",
    dotClass: "bg-rose-600",
    badgeClass:
      "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-800",
  },
  alta: {
    label: "Alta",
    dotClass: "bg-amber-500",
    badgeClass:
      "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800",
  },
  media: {
    label: "Média",
    dotClass: "bg-sky-500",
    badgeClass:
      "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950 dark:text-sky-200 dark:border-sky-800",
  },
  baixa: {
    label: "Baixa",
    dotClass: "bg-slate-400",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
};

export const QA_STATUS_META: Record<
  QaScreenStatus,
  {
    label: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  pendente: {
    label: "Pendente",
    dotClass: "bg-slate-400",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  em_teste: {
    label: "Em teste",
    dotClass: "bg-sky-500",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  },
  aprovada: {
    label: "Aprovada",
    dotClass: "bg-emerald-500",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  },
  com_alteracao: {
    label: "Com alteração",
    dotClass: "bg-amber-500",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  reprovada: {
    label: "Reprovada",
    dotClass: "bg-rose-500",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
  },
};

export type { BoardResetMode, QaRetentionSettings } from "./retention";
