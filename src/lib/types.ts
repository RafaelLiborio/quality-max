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
