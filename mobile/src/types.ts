export type QaUserThemeMode = "light" | "dark";
export type QaUserAccentColor = "purple" | "blue" | "emerald" | "slate";
export type QaBoardWorkItemType = "bug" | "alteracao" | "melhoria" | "tarefa";
export type QaBoardPriority = "critica" | "alta" | "media" | "baixa";
export type QaDueDateOwner = "dev" | "qa";

export interface QaUserPublic {
  id: string;
  email: string;
  full_name: string;
  job_title: string;
  avatar_url: string | null;
  is_admin: boolean;
  active: boolean;
  approval_status: "pending" | "approved" | "rejected";
  theme_mode: QaUserThemeMode;
  accent_color: QaUserAccentColor;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface QaDeveloper {
  id: string;
  name: string;
  role: string;
  email: string;
  avatar_color: string;
  active: boolean;
  user_id?: string | null;
}

export interface QaBoardColumn {
  id: string;
  title: string;
  slug: string;
  color: string;
  wip_limit: number | null;
  position: number;
  is_done: boolean;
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

export interface ChildBugSummary {
  id: string;
  code: number;
  title: string;
  column_id: string;
  severity?: string | null;
  azure_work_item_id?: number | null;
}

export interface QaBoardCard {
  id: string;
  code: number;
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
  card_checklists?: QaCardChecklistSnapshot[];
  azure_work_item_id?: number | null;
  azure_work_item_url?: string | null;
  azure_work_item_type?: string | null;
  azure_state?: string | null;
  azure_board_column?: string | null;
  position: number;
  created_at: string;
  updated_at: string;
  attachments?: QaBoardCardAttachment[];
  history?: QaBoardCardHistory[];
  child_bugs?: ChildBugSummary[];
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
  reason: string;
  title: string;
  message: string;
  actor_name: string;
  actor_user_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface MobileBootstrapResponse {
  ok: true;
  user: QaUserPublic;
  linked_developer_ids: string[];
  columns: QaBoardColumn[];
  cards: QaBoardCard[];
  developers: QaDeveloper[];
  unread_notifications: number;
}
