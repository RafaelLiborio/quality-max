"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AppWindow,
  Bug,
  Calendar,
  CalendarClock,
  Check,
  ChevronDown,
  Code2,
  Columns3,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  Film,
  Hash,
  History,
  ImageOff,
  Layers,
  Link2,
  Maximize2,
  Paperclip,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  User,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CustomDatePicker } from "@/components/ui/CustomDatePicker";
import { CustomDateTimePicker } from "@/components/ui/CustomDateTimePicker";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { CardChatSection } from "@/components/boards/CardChatSection";
import {
  QaEnvironmentPanel,
  QaEnvironmentSummaryCard,
} from "@/components/boards/QaEnvironmentPanel";
import {
  RichDescriptionEditor,
  type RichDescriptionHandle,
} from "@/components/boards/RichDescriptionEditor";
import {
  addBoardCardHistoryNote,
  createBoardCard,
  deleteBoardCard,
  deleteBoardCardAttachment,
  notifyTeamsCardCreated,
  pushBoardCardToAzureDevOps,
  updateBoardCard,
  uploadBoardCardAttachment,
} from "@/lib/board-api";
import {
  checklistRunToCardSnapshot,
  checklistTemplateToCardSnapshot,
  syncQaAutoBlockIntoDescription,
} from "@/lib/board-card-template";
import { upsertScreenProgression } from "@/lib/qa-api";
import {
  DEFAULT_QA_FALLBACK,
  findDefaultQaIdentityFromUsers,
} from "@/lib/default-qa";
import { hasInlineDataImageHtml } from "@/lib/clipboard-html";
import { detectScreenForCard } from "@/lib/screen-matcher";
import {
  buildTeamsPostDraft,
  type TeamsPostDraft,
} from "@/lib/teams-links";
import {
  BOARD_TYPE_META,
  BUG_SEVERITY_OPTIONS,
  isQaRoleUser,
  type QaAzureDevOpsSettingsPublic,
  type QaBoardCard,
  type QaBoardCardAttachment,
  type QaBoardColumn,
  type QaBoardWorkItemType,
  type QaCardChecklistSnapshot,
  type QaDueDateOwner,
  type QaTeamsSettingsPublic,
  type QaTeamsSettingsSummary,
  type QaUserListItem,
} from "@/lib/types";
import { cn, formatDateTimeBr, formatShortDateBr } from "@/lib/utils";

interface BoardCardDrawerProps {
  open: boolean;
  card: QaBoardCard | null;
  columns: QaBoardColumn[];
  defaultColumnId: string;
  defaultScreenKey?: string;
  parentCardForBug?: QaBoardCard | null;
  allCards?: QaBoardCard[];
  azureConfig?: QaAzureDevOpsSettingsPublic | null;
  teamsConfig?: QaTeamsSettingsSummary | QaTeamsSettingsPublic | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onSwitchToCard?: (target: QaBoardCard) => void;
  onStartLaunchBug?: (parent: QaBoardCard) => void;
  onOpenTeamsDesktopPost?: (post: TeamsPostDraft) => void;
}

function toLocalDateTimeInput(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getAttachmentKind(
  att: QaBoardCardAttachment
): "image" | "video" | "file" {
  if (att.file_type === "image" || att.mime_type?.startsWith("image/")) {
    return "image";
  }
  if (att.file_type === "video" || att.mime_type?.startsWith("video/")) {
    return "video";
  }
  const lower = (att.file_name || "").toLowerCase();
  if (/\.(png|jpe?g|gif|webp|bmp|svg)$/.test(lower)) return "image";
  if (/\.(mp4|webm|mov)$/.test(lower)) return "video";
  return "file";
}

function getAttachmentDownloadUrl(publicUrl: string): string {
  if (!publicUrl.includes("/api/azure-devops/attachment")) return publicUrl;
  return `${publicUrl}${publicUrl.includes("?") ? "&" : "?"}download=1`;
}

let cachedQaOnlyUsers: QaUserListItem[] | null = null;

function appendRetryParam(url: string, nonce: number): string {
  if (!url || url.startsWith("data:")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}_r=${nonce}`;
}

export function BoardCardDrawer(props: BoardCardDrawerProps) {
  return (
    <AnimatePresence>
      {props.open && (
        <BoardCardDrawerContent
          key={`${props.card?.id ?? "new"}-${props.parentCardForBug?.id ?? "root"}`}
          {...props}
        />
      )}
    </AnimatePresence>
  );
}

function encodeQaIdentity(name: string, email: string): string {
  const n = name.trim();
  const e = email.trim();
  if (!n && !e) return "";
  return `${e}|||${n}`;
}

function decodeQaIdentity(encoded: string): { name: string; email: string } {
  if (!encoded) return { name: "", email: "" };
  const idx = encoded.indexOf("|||");
  if (idx === -1) return { name: encoded.trim(), email: "" };
  return {
    email: encoded.slice(0, idx).trim(),
    name: encoded.slice(idx + 3).trim(),
  };
}

const EMPTY_BUG_TITLE_TEMPLATE =
  "RELATÓRIO DE TESTES REFERENTES AO CARD (  )";

function buildDefaultBugTitle(parent?: QaBoardCard | null): string {
  if (parent) {
    const refNumber = parent.azure_work_item_id ?? parent.code;
    return `RELATÓRIO DE TESTES REFERENTES AO CARD ( ${refNumber} )`;
  }
  return EMPTY_BUG_TITLE_TEMPLATE;
}

function BoardCardDrawerContent({
  open,
  card,
  columns,
  defaultColumnId,
  defaultScreenKey = "",
  parentCardForBug = null,
  allCards = [],
  azureConfig = null,
  teamsConfig = null,
  onClose,
  onSaved,
  onSwitchToCard,
  onStartLaunchBug,
  onOpenTeamsDesktopPost,
}: BoardCardDrawerProps) {
  const {
    currentUser,
    developers,
    allScreens,
    findScreenByKey,
    progressionStatuses,
    defaultProgressionStatus,
    getScreenProgressionStatus,
    reviewsByKey,
    patchScreenReview,
    checklists,
    runs,
    notify,
  } = useQa();
  const descEditorRef = useRef<RichDescriptionHandle | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const [qaUsers, setQaUsers] = useState<QaUserListItem[]>(
    () => cachedQaOnlyUsers ?? []
  );
  const [title, setTitle] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [workItemType, setWorkItemType] =
    useState<QaBoardWorkItemType>("tarefa");
  const [columnId, setColumnId] = useState("");
  const [progressionStatusId, setProgressionStatusId] = useState("");
  const [screenKey, setScreenKey] = useState("");
  const [developerId, setDeveloperId] = useState("");
  const [qaResponsibleName, setQaResponsibleName] = useState("");
  const [qaResponsibleEmail, setQaResponsibleEmail] = useState("");
  const [severity, setSeverity] = useState("3 - Medium");
  const [occurredAt, setOccurredAt] = useState(toLocalDateTimeInput());
  const [dueDate, setDueDate] = useState("");
  const [dueDateOwner, setDueDateOwner] = useState<QaDueDateOwner | null>(null);
  const [tagsText, setTagsText] = useState("");

  // Campos estruturados de QA com inscrição automática na descrição
  const [screenTypes, setScreenTypes] = useState<string[]>([]);
  const [browsers, setBrowsers] = useState<string[]>([]);
  const [testedSystem, setTestedSystem] = useState("");
  const [linkedRunIds, setLinkedRunIds] = useState<string[]>([]);
  const [cardChecklists, setCardChecklists] = useState<
    QaCardChecklistSnapshot[]
  >([]);
  const [qaPanelOpen, setQaPanelOpen] = useState(true);

  const [pushToAzureOnCreate, setPushToAzureOnCreate] = useState(
    Boolean(
      azureConfig?.enabled &&
        azureConfig?.auto_push_new_cards &&
        azureConfig?.has_token
    )
  );
  const [pushingToAzure, setPushingToAzure] = useState(false);

  const [uploadingInline, setUploadingInline] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [cardAttachments, setCardAttachments] = useState<
    QaBoardCardAttachment[]
  >([]);
  const fileAttachmentInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyNote, setHistoryNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [attRetryMap, setAttRetryMap] = useState<Record<string, number>>({});
  const [attBrokenIds, setAttBrokenIds] = useState<Record<string, boolean>>({});
  const backdropMouseDownRef = useRef(false);
  const initialSnapshotRef = useRef<string>("");
  const qaManuallyChangedRef = useRef(false);

  const buildSnapshot = (vals: {
    title: string;
    description: string;
    workItemType: QaBoardWorkItemType;
    columnId: string;
    screenKey: string;
    developerId: string;
    qaResponsibleName: string;
    qaResponsibleEmail: string;
    dueDate: string;
    dueDateOwner: QaDueDateOwner | null;
    tagsText: string;
  }) => JSON.stringify(vals);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/users", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; users?: QaUserListItem[] } | null) => {
        if (cancelled || !data?.ok || !Array.isArray(data.users)) return;
        const filtered = data.users.filter(
          (u) => u.active && u.approval_status === "approved" && isQaRoleUser(u)
        );
        cachedQaOnlyUsers = filtered;
        setQaUsers(filtered);

        const parentHasQa = Boolean(
          parentCardForBug?.qa_responsible_name?.trim() ||
            parentCardForBug?.qa_responsible_email?.trim()
        );
        if (!card && !parentHasQa && !qaManuallyChangedRef.current) {
          const defaultRafael =
            findDefaultQaIdentityFromUsers(filtered) ??
            findDefaultQaIdentityFromUsers(data.users);
          if (defaultRafael) {
            setQaResponsibleName(defaultRafael.name);
            setQaResponsibleEmail(defaultRafael.email);
            if (initialSnapshotRef.current) {
              try {
                const parsedSnap = JSON.parse(
                  initialSnapshotRef.current
                ) as Record<string, unknown>;
                parsedSnap.qaResponsibleName = defaultRafael.name;
                parsedSnap.qaResponsibleEmail = defaultRafael.email;
                initialSnapshotRef.current = JSON.stringify(parsedSnap);
              } catch {
                // ignore malformed snapshot
              }
            }
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, card, parentCardForBug]);

  const azureCanPush = Boolean(
    azureConfig?.enabled && azureConfig?.has_token
  );
  const isChildBugMode = Boolean(!card && parentCardForBug);
  const isEditingChildBug = Boolean(
    card &&
      card.work_item_type === "bug" &&
      (card.parent_card_id || card.azure_parent_work_item_id != null)
  );
  const parentCard = useMemo(() => {
    if (parentCardForBug) return parentCardForBug;
    if (!card) return null;
    if (card.parent_card_id) {
      return allCards.find((c) => c.id === card.parent_card_id) ?? null;
    }
    if (card.azure_parent_work_item_id != null) {
      return (
        allCards.find(
          (c) => c.azure_work_item_id === card.azure_parent_work_item_id
        ) ?? null
      );
    }
    return null;
  }, [parentCardForBug, card, allCards]);

  const childBugs = useMemo(() => {
    if (!card) return [];
    return allCards.filter(
      (c) =>
        c.id !== card.id &&
        (c.parent_card_id === card.id ||
          (card.azure_work_item_id != null &&
            c.azure_parent_work_item_id === card.azure_work_item_id))
    );
  }, [card, allCards]);

  useEffect(() => {
    if (!open) return;
    qaManuallyChangedRef.current = false;
    const defaultRafael =
      findDefaultQaIdentityFromUsers(cachedQaOnlyUsers ?? []) ??
      DEFAULT_QA_FALLBACK;
    if (card) {
      const initialKey = card.screen_key ?? "";
      setTitle(card.title);
      setDescription(card.description);
      setWorkItemType(card.work_item_type);
      setColumnId(card.column_id);
      setScreenKey(initialKey);
      setProgressionStatusId(
        initialKey
          ? getScreenProgressionStatus(initialKey)?.id ??
              defaultProgressionStatus?.id ??
              ""
          : ""
      );
      setDeveloperId(card.developer_id ?? "");
      setQaResponsibleName(card.qa_responsible_name ?? "");
      setQaResponsibleEmail(card.qa_responsible_email ?? "");
      setSeverity(card.severity || "3 - Medium");
      setOccurredAt(toLocalDateTimeInput(card.occurred_at));
      setDueDate(card.due_date ? card.due_date.slice(0, 10) : "");
      setDueDateOwner(card.due_date_owner ?? null);
      setTagsText((card.tags ?? []).join(", "));
      setScreenTypes(card.screen_types ?? []);
      setBrowsers(card.browsers ?? []);
      setTestedSystem(card.tested_system ?? "");
      setLinkedRunIds(card.linked_checklist_run_ids ?? []);
      setCardChecklists(card.card_checklists ?? []);
      setCardAttachments(card.attachments ?? []);
      setPendingFiles([]);
    } else if (parentCardForBug) {
      const initialKey = parentCardForBug.screen_key ?? defaultScreenKey;
      setTitle(buildDefaultBugTitle(parentCardForBug));
      setDescription("");
      setWorkItemType("bug");
      setColumnId(
        parentCardForBug.column_id || defaultColumnId || columns[0]?.id || ""
      );
      setScreenKey(initialKey);
      setProgressionStatusId(
        initialKey
          ? getScreenProgressionStatus(initialKey)?.id ??
              defaultProgressionStatus?.id ??
              ""
          : ""
      );
      setDeveloperId(parentCardForBug.developer_id ?? "");
      const parentHasQa = Boolean(
        parentCardForBug.qa_responsible_name?.trim() ||
          parentCardForBug.qa_responsible_email?.trim()
      );
      setQaResponsibleName(
        parentHasQa
          ? parentCardForBug.qa_responsible_name ?? ""
          : defaultRafael.name
      );
      setQaResponsibleEmail(
        parentHasQa
          ? parentCardForBug.qa_responsible_email ?? ""
          : defaultRafael.email
      );
      setSeverity("3 - Medium");
      setOccurredAt(toLocalDateTimeInput());
      setDueDate("");
      setDueDateOwner(null);
      setTagsText(
        (parentCardForBug.tags ?? [])
          .filter((t) => t !== "Azure DevOps" && t !== "QualityMax QA")
          .join(", ")
      );
      setScreenTypes(parentCardForBug.screen_types ?? []);
      setBrowsers(parentCardForBug.browsers ?? []);
      setTestedSystem(parentCardForBug.tested_system ?? "");
      setLinkedRunIds([]);
      setCardChecklists([]);
      setCardAttachments([]);
      setPendingFiles([]);
      setPushToAzureOnCreate(
        Boolean(azureConfig?.enabled && azureConfig?.has_token)
      );
    } else {
      const initialKey = defaultScreenKey;
      setTitle("");
      setDescription("");
      setWorkItemType("tarefa");
      setColumnId(defaultColumnId || columns[0]?.id || "");
      setScreenKey(initialKey);
      setProgressionStatusId(
        initialKey
          ? getScreenProgressionStatus(initialKey)?.id ??
              defaultProgressionStatus?.id ??
              ""
          : ""
      );
      setDeveloperId("");
      setQaResponsibleName(defaultRafael.name);
      setQaResponsibleEmail(defaultRafael.email);
      setSeverity("3 - Medium");
      setOccurredAt(toLocalDateTimeInput());
      setDueDate("");
      setDueDateOwner(null);
      setTagsText("");
      setScreenTypes([]);
      setBrowsers([]);
      setTestedSystem("");
      setLinkedRunIds([]);
      setCardChecklists([]);
      setCardAttachments([]);
      setPendingFiles([]);
      setPushToAzureOnCreate(
        Boolean(
          azureConfig?.enabled &&
            azureConfig?.auto_push_new_cards &&
            azureConfig?.has_token
        )
      );
    }
    setUploadingInline(false);
    setHistoryNote("");
    setTitleError(null);
    setDiscardDialogOpen(false);
    setAttRetryMap({});
    setAttBrokenIds({});
    if (card) {
      initialSnapshotRef.current = buildSnapshot({
        title: card.title,
        description: card.description,
        workItemType: card.work_item_type,
        columnId: card.column_id,
        screenKey: card.screen_key ?? "",
        developerId: card.developer_id ?? "",
        qaResponsibleName: card.qa_responsible_name ?? "",
        qaResponsibleEmail: card.qa_responsible_email ?? "",
        dueDate: card.due_date ? card.due_date.slice(0, 10) : "",
        dueDateOwner: card.due_date_owner ?? null,
        tagsText: (card.tags ?? []).join(", "),
      });
    } else if (parentCardForBug) {
      initialSnapshotRef.current = buildSnapshot({
        title: buildDefaultBugTitle(parentCardForBug),
        description: "",
        workItemType: "bug",
        columnId:
          parentCardForBug.column_id || defaultColumnId || columns[0]?.id || "",
        screenKey: parentCardForBug.screen_key ?? defaultScreenKey,
        developerId: parentCardForBug.developer_id ?? "",
        qaResponsibleName:
          parentCardForBug.qa_responsible_name?.trim() ||
          parentCardForBug.qa_responsible_email?.trim()
            ? parentCardForBug.qa_responsible_name ?? ""
            : defaultRafael.name,
        qaResponsibleEmail:
          parentCardForBug.qa_responsible_name?.trim() ||
          parentCardForBug.qa_responsible_email?.trim()
            ? parentCardForBug.qa_responsible_email ?? ""
            : defaultRafael.email,
        dueDate: "",
        dueDateOwner: null,
        tagsText: (parentCardForBug.tags ?? [])
          .filter((t) => t !== "Azure DevOps" && t !== "QualityMax QA")
          .join(", "),
      });
    } else {
      initialSnapshotRef.current = buildSnapshot({
        title: "",
        description: "",
        workItemType: "tarefa",
        columnId: defaultColumnId || columns[0]?.id || "",
        screenKey: defaultScreenKey,
        developerId: "",
        qaResponsibleName: defaultRafael.name,
        qaResponsibleEmail: defaultRafael.email,
        dueDate: "",
        dueDateOwner: null,
        tagsText: "",
      });
    }
  }, [
    open,
    card,
    parentCardForBug,
    defaultColumnId,
    defaultScreenKey,
    columns,
    azureConfig,
    defaultProgressionStatus,
    getScreenProgressionStatus,
  ]);

  const requestClose = () => {
    if (saving || uploadingInline || uploadingFiles || pushingToAzure) return;
    const currentSnapshot = buildSnapshot({
      title,
      description,
      workItemType,
      columnId,
      screenKey,
      developerId,
      qaResponsibleName,
      qaResponsibleEmail,
      dueDate,
      dueDateOwner,
      tagsText,
    });
    const isDirty =
      pendingFiles.length > 0 ||
      (Boolean(initialSnapshotRef.current) &&
        currentSnapshot !== initialSnapshotRef.current);
    if (isDirty) {
      setDiscardDialogOpen(true);
      return;
    }
    onClose();
  };

  // Se colar Ctrl+V com foco fora do textarea da descrição, encaminha direto para dentro da descrição
  useEffect(() => {
    if (!open) return;

    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest?.("[data-rich-desc-editor='true']")) return;

      const isOtherEditable =
        targetEl?.tagName === "INPUT" ||
        targetEl?.tagName === "TEXTAREA" ||
        targetEl?.isContentEditable;

      const html = e.clipboardData?.getData("text/html") || "";
      if (!isOtherEditable && hasInlineDataImageHtml(html)) {
        e.preventDefault();
        descEditorRef.current?.insertPastedHtml(html);
        return;
      }

      const items = e.clipboardData?.items;
      if (!items || items.length === 0) return;

      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
            files.push(
              new File(
                [blob],
                blob.name && blob.name !== "image.png"
                  ? blob.name
                  : `print-${Date.now()}.${ext}`,
                { type: blob.type }
              )
            );
          }
        }
      }

      if (files.length > 0) {
        e.preventDefault();
        descEditorRef.current?.insertPastedFiles(files);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !lightboxUrl && !discardDialogOpen) {
        requestClose();
      }
    };

    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lightboxUrl, discardDialogOpen]);

  const applyQaFieldsToDescription = (
    nextScreenTypes: string[],
    nextBrowsers: string[],
    nextTestedSystem: string,
    nextChecklists: QaCardChecklistSnapshot[]
  ) => {
    setDescription((prev) =>
      syncQaAutoBlockIntoDescription(prev, {
        screenTypes: nextScreenTypes,
        browsers: nextBrowsers,
        testedSystem: nextTestedSystem,
        checklists: nextChecklists,
      })
    );
  };

  const handleScreenTypesChange = (next: string[]) => {
    setScreenTypes(next);
    applyQaFieldsToDescription(next, browsers, testedSystem, cardChecklists);
  };

  const handleBrowsersChange = (next: string[]) => {
    setBrowsers(next);
    applyQaFieldsToDescription(screenTypes, next, testedSystem, cardChecklists);
  };

  const handleTestedSystemChange = (nextSystem: string) => {
    setTestedSystem(nextSystem);
    applyQaFieldsToDescription(screenTypes, browsers, nextSystem, cardChecklists);
  };

  const handleToggleRunLink = (runId: string) => {
    const run = runs.find((r) => r.id === runId);
    if (!run) return;
    const exists = linkedRunIds.includes(runId);
    const nextRunIds = exists
      ? linkedRunIds.filter((id) => id !== runId)
      : [...linkedRunIds, runId];

    let nextChecklists: QaCardChecklistSnapshot[];
    if (exists) {
      nextChecklists = cardChecklists.filter((c) => c.run_id !== runId);
    } else {
      const snap = checklistRunToCardSnapshot(run);
      const alreadyIdx = cardChecklists.findIndex((c) => c.run_id === runId);
      nextChecklists =
        alreadyIdx >= 0
          ? cardChecklists.map((c, idx) => (idx === alreadyIdx ? snap : c))
          : [snap, ...cardChecklists];
    }

    setLinkedRunIds(nextRunIds);
    setCardChecklists(nextChecklists);
    applyQaFieldsToDescription(screenTypes, browsers, testedSystem, nextChecklists);
  };

  const handleAddChecklistTemplate = (checklistId: string) => {
    if (!checklistId) return;
    const tpl = checklists.find((c) => c.id === checklistId);
    if (!tpl) return;
    const snap = checklistTemplateToCardSnapshot(tpl);
    const nextChecklists = [snap, ...cardChecklists];
    setCardChecklists(nextChecklists);
    applyQaFieldsToDescription(screenTypes, browsers, testedSystem, nextChecklists);
  };

  const handleRemoveCardChecklist = (snapshotId: string) => {
    const removed = cardChecklists.find((c) => c.id === snapshotId);
    const nextChecklists = cardChecklists.filter((c) => c.id !== snapshotId);
    const nextRunIds = removed?.run_id
      ? linkedRunIds.filter((id) => id !== removed.run_id)
      : linkedRunIds;
    setCardChecklists(nextChecklists);
    setLinkedRunIds(nextRunIds);
    applyQaFieldsToDescription(screenTypes, browsers, testedSystem, nextChecklists);
  };

  const handleToggleCardChecklistOption = (
    snapshotId: string,
    itemId: string,
    optIdx: number
  ) => {
    const nextChecklists = cardChecklists.map((ck) => {
      if (ck.id !== snapshotId) return ck;
      return {
        ...ck,
        items: ck.items.map((it) => {
          if (it.id !== itemId) return it;
          const prev = it.checked_options ?? [];
          const next = prev.includes(optIdx)
            ? prev.filter((i) => i !== optIdx)
            : [...prev, optIdx].sort((a, b) => a - b);
          return { ...it, checked_options: next };
        }),
      };
    });
    setCardChecklists(nextChecklists);
    applyQaFieldsToDescription(screenTypes, browsers, testedSystem, nextChecklists);
  };

  const availableRunsForCard = useMemo(() => {
    if (!screenKey) return runs.slice(0, 20);
    const screenRuns = runs.filter((r) => r.screen_key === screenKey);
    return screenRuns.length > 0 ? screenRuns : runs.slice(0, 15);
  }, [runs, screenKey]);

  const checklistTemplateOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Adicionar checklist no card..." },
      ...checklists.map((c) => ({
        value: c.id,
        label: c.title,
        description: `${c.items?.length ?? 0} pergunta(s) • ${c.category}`,
      })),
    ],
    [checklists]
  );

  const typeOptions: SelectOption[] = useMemo(() => {
    const keys = (Object.keys(BOARD_TYPE_META) as QaBoardWorkItemType[]).filter(
      (k) => {
        if (isChildBugMode) return k === "bug";
        if (!card) return k !== "bug";
        return true;
      }
    );
    return keys.map((k) => ({
      value: k,
      label: BOARD_TYPE_META[k].label,
      dotColor: BOARD_TYPE_META[k].dotClass,
    }));
  }, [card, isChildBugMode]);

  const columnOptions: SelectOption[] = useMemo(
    () =>
      columns.map((c) => ({
        value: c.id,
        label: c.title,
        avatarText: c.title.slice(0, 1).toUpperCase(),
        avatarColor: c.color,
      })),
    [columns]
  );

  const progressionOptions: SelectOption[] = useMemo(
    () =>
      progressionStatuses.map((st) => ({
        value: st.id,
        label: st.name,
        dotColor: st.color,
        badge: st.is_ready ? "Pronta" : undefined,
      })),
    [progressionStatuses]
  );

  const handleScreenKeyChange = (nextKey: string) => {
    setScreenKey(nextKey);
    if (nextKey) {
      setProgressionStatusId(
        getScreenProgressionStatus(nextKey)?.id ??
          defaultProgressionStatus?.id ??
          ""
      );
    } else {
      setProgressionStatusId("");
    }
  };

  const screenOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Geral (sem tela específica)" },
      ...allScreens.map((s) => ({
        value: s.screenKey,
        label: s.label,
        description: `${s.moduleName} • ${s.screenKey}`,
      })),
    ],
    [allScreens]
  );

  const devOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Sem Dev atribuído" },
      ...developers
        .filter((d) => d.active || d.id === developerId)
        .map((d) => ({
          value: d.id,
          label: d.name,
          description: d.role,
          avatarText: d.name.slice(0, 2).toUpperCase(),
          avatarColor: d.avatar_color,
        })),
    ],
    [developers, developerId]
  );

  const qaSelectValue = useMemo(
    () => encodeQaIdentity(qaResponsibleName, qaResponsibleEmail),
    [qaResponsibleName, qaResponsibleEmail]
  );

  const qaOptions: SelectOption[] = useMemo(() => {
    const opts: SelectOption[] = [
      { value: "", label: "Sem QA responsável" },
    ];
    const seen = new Set<string>();

    for (const u of qaUsers) {
      const encoded = encodeQaIdentity(u.full_name, u.email);
      const dedupe = (u.email || u.full_name).toLowerCase();
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      opts.push({
        value: encoded,
        label: u.full_name,
        description: u.email,
        avatarText: u.full_name.slice(0, 2).toUpperCase(),
        avatarColor: "#059669",
        badge: u.job_title || "QA",
      });
    }

    if (qaSelectValue && !opts.some((o) => o.value === qaSelectValue)) {
      opts.push({
        value: qaSelectValue,
        label: qaResponsibleName || qaResponsibleEmail,
        description: qaResponsibleEmail || undefined,
        avatarText: (qaResponsibleName || qaResponsibleEmail)
          .slice(0, 2)
          .toUpperCase(),
        avatarColor: "#059669",
      });
    }

    return opts;
  }, [qaUsers, qaSelectValue, qaResponsibleName, qaResponsibleEmail]);

  const severityOptions: SelectOption[] = useMemo(
    () =>
      BUG_SEVERITY_OPTIONS.map((s) => ({
        value: s.value,
        label: s.label,
        dotColor: s.color,
      })),
    []
  );

  const devMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of developers) map.set(d.id, d.name);
    return map;
  }, [developers]);

  const suggestedScreen = useMemo(
    () =>
      !screenKey ? detectScreenForCard({ title, description }, allScreens) : null,
    [screenKey, title, description, allScreens]
  );

  const saveCardCore = async () => {
    if (uploadingInline) {
      notify("Aguarde o envio do print terminar antes de salvar.", "info");
      return null;
    }
    if (!title.trim()) {
      const msg = "Informe o título do bug ou alteração.";
      setTitleError(msg);
      notify(msg, "error");
      titleInputRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      titleInputRef.current?.focus();
      return null;
    }
    setTitleError(null);
    const targetCol = columns.find((c) => c.id === columnId) ?? columns[0];
    if (!targetCol) {
      notify("Nenhuma coluna disponível no board.", "error");
      return null;
    }

    const screenMeta = screenKey ? findScreenByKey(screenKey) : undefined;
    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const isoOccurred = occurredAt
      ? new Date(occurredAt).toISOString()
      : new Date().toISOString();
    const devName = developerId ? devMap.get(developerId) : undefined;

    let savedCard: QaBoardCard;
    if (card) {
      const oldCol = columns.find((c) => c.id === card.column_id);
      savedCard = await updateBoardCard(card, {
        column_id: targetCol.id,
        column_title: targetCol.title,
        old_column_title: oldCol?.title ?? "",
        title,
        description,
        work_item_type: workItemType,
        priority: card.priority,
        screen_key: screenKey || null,
        screen_name: screenMeta?.label ?? "",
        module_name: screenMeta?.moduleName ?? "",
        developer_id: developerId || null,
        developer_name: devName,
        qa_responsible_name: qaResponsibleName,
        qa_responsible_email: qaResponsibleEmail,
        severity,
        occurred_at: isoOccurred,
        due_date: dueDate || null,
        due_date_owner: dueDate ? dueDateOwner ?? "qa" : dueDateOwner,
        changed_by: currentUser?.full_name || "QA",
        tags,
        screen_types: screenTypes,
        browsers,
        tested_system: testedSystem,
        linked_checklist_run_ids: linkedRunIds,
        card_checklists: cardChecklists,
      });
    } else {
      savedCard = await createBoardCard({
        column_id: targetCol.id,
        column_title: targetCol.title,
        lane_id: null,
        lane_title: "",
        title,
        description,
        work_item_type: workItemType,
        priority: isChildBugMode ? "alta" : "media",
        screen_key: screenKey || null,
        screen_name: screenMeta?.label ?? "",
        module_name: screenMeta?.moduleName ?? "",
        developer_id: developerId || null,
        developer_name: devName,
        qa_responsible_name: qaResponsibleName,
        qa_responsible_email: qaResponsibleEmail,
        parent_card_id: parentCardForBug?.id ?? null,
        azure_parent_work_item_id:
          parentCardForBug?.azure_work_item_id ?? null,
        severity,
        occurred_at: isoOccurred,
        due_date: dueDate || null,
        due_date_owner: dueDate ? dueDateOwner ?? "qa" : dueDateOwner,
        changed_by: currentUser?.full_name || "QA",
        tags,
        screen_types: screenTypes,
        browsers,
        tested_system: testedSystem,
        linked_checklist_run_ids: linkedRunIds,
        card_checklists: cardChecklists,
        position: 1,
        pendingFiles,
      });
      setPendingFiles([]);
    }

    if (screenKey && progressionStatusId) {
      const existingReview = reviewsByKey.get(screenKey);
      const existingProgId = getScreenProgressionStatus(screenKey)?.id ?? "";
      if (!existingReview || existingProgId !== progressionStatusId) {
        const savedReview = await upsertScreenProgression({
          screen_key: screenKey,
          screen_name: screenMeta?.label ?? card?.screen_name ?? screenKey,
          module_name: screenMeta?.moduleName ?? card?.module_name ?? "",
          progression_status_id: progressionStatusId,
        });
        patchScreenReview(savedReview);
      }
    }

    return savedCard;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const savedCard = await saveCardCore();
      if (!savedCard) return;

      if (!card) {
        let azureCreatedId: number | null = null;
        let azureCreatedUrl: string | null = null;
        let azureErrorText: string | null = null;

        if (pushToAzureOnCreate && azureCanPush) {
          try {
            const pushRes = await pushBoardCardToAzureDevOps(savedCard.id);
            if (pushRes.azure_work_item_id) {
              azureCreatedId = pushRes.azure_work_item_id;
              azureCreatedUrl = pushRes.azure_work_item_url ?? null;
            }
          } catch (pushErr) {
            azureErrorText =
              pushErr instanceof Error ? pushErr.message : "Erro";
          }
        }

        // Notifica/prepara post no Microsoft Teams APENAS na criação de um card/bug novo (isolado para nunca afetar DevOps)
        let teamsPosted = false;
        let teamsPreparedDesktop = false;
        let teamsErrorText: string | null = null;
        const isBug =
          savedCard.work_item_type === "bug" ||
          savedCard.parent_card_id != null ||
          savedCard.azure_parent_work_item_id != null;
        const shouldNotifyTeams = Boolean(
          teamsConfig?.enabled &&
            (isBug
              ? teamsConfig.notify_on_bug_create
              : teamsConfig.notify_on_card_create)
        );

        if (shouldNotifyTeams && teamsConfig?.delivery_mode === "desktop") {
          const draft = buildTeamsPostDraft({
            card: {
              ...savedCard,
              azure_work_item_id:
                azureCreatedId ?? savedCard.azure_work_item_id,
              azure_work_item_url:
                azureCreatedUrl ?? savedCard.azure_work_item_url,
            },
            azureConfig,
            appBaseUrl: teamsConfig.app_base_url,
            channelLink: teamsConfig.channel_link,
          });
          onOpenTeamsDesktopPost?.(draft);
          teamsPreparedDesktop = true;
        } else if (
          !teamsConfig ||
          (shouldNotifyTeams &&
            (teamsConfig.delivery_mode === "webhook" ||
              teamsConfig.delivery_mode === "email"))
        ) {
          try {
            const teamsRes = await notifyTeamsCardCreated(savedCard.id);
            if (teamsRes.sent) teamsPosted = true;
          } catch (teamsErr) {
            teamsErrorText =
              teamsErr instanceof Error
                ? teamsErr.message
                : "Erro ao postar no Teams.";
          }
        }

        if (azureErrorText) {
          notify(
            `Card salvo aqui, mas houve erro ao lançar no DevOps: ${azureErrorText}`,
            "error"
          );
        } else if (azureCreatedId != null) {
          notify(
            teamsPosted
              ? `Card criado, lançado no Azure DevOps (#${azureCreatedId}) e postado no Teams!`
              : teamsPreparedDesktop
              ? `Card criado e lançado no Azure DevOps (#${azureCreatedId})! Post do Teams copiado.`
              : `Card criado e lançado no Azure DevOps (#${azureCreatedId})!`
          );
        } else {
          notify(
            teamsPosted
              ? "Card criado no board e postado no Teams!"
              : teamsPreparedDesktop
              ? "Card criado no board! Post do Teams copiado."
              : "Card criado no board!"
          );
        }

        if (teamsErrorText) {
          notify(`Card salvo, mas erro no Teams: ${teamsErrorText}`, "error");
        }
      } else if (
        card &&
        card.azure_work_item_id != null &&
        azureCanPush
      ) {
        try {
          await pushBoardCardToAzureDevOps(savedCard.id);
          notify(
            `Card #${card.code} salvo e atualizado no Azure DevOps (#${card.azure_work_item_id})!`
          );
        } catch (pushErr) {
          notify(
            `Card #${card.code} salvo localmente, mas houve erro ao atualizar no DevOps: ${
              pushErr instanceof Error ? pushErr.message : "Erro"
            }`,
            "error"
          );
        }
      } else {
        notify(`Card #${card.code} atualizado!`);
      }

      await onSaved();
      onClose();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar card.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePushExistingToAzure = async () => {
    if (!card || card.azure_work_item_id != null) return;
    setPushingToAzure(true);
    try {
      const saved = await saveCardCore();
      if (!saved) return;
      const pushRes = await pushBoardCardToAzureDevOps(saved.id, true);
      await onSaved();
      if (pushRes.azure_work_item_id) {
        notify(
          `Card lançado no Azure DevOps (#${pushRes.azure_work_item_id})!`
        );
      }
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "Erro ao lançar card no Azure DevOps.",
        "error"
      );
    } finally {
      setPushingToAzure(false);
    }
  };

  const handleDeleteCard = async () => {
    if (!card) return;
    try {
      await deleteBoardCard(card);
      await onSaved();
      onClose();
      notify(`Card #${card.code} excluído localmente.`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao excluir card.",
        "error"
      );
    }
  };

  const handleDeleteExistingAtt = async (att: QaBoardCardAttachment) => {
    try {
      await deleteBoardCardAttachment(att);
      setCardAttachments((prev) => prev.filter((a) => a.id !== att.id));
      await onSaved();
      notify("Anexo removido.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover anexo.",
        "error"
      );
    }
  };

  const handleAttachFiles = async (files: File[]) => {
    if (files.length === 0) return;
    if (!card) {
      setPendingFiles((prev) => [...prev, ...files]);
      notify(
        files.length === 1
          ? `Arquivo "${files[0].name}" pronto para envio ao salvar.`
          : `${files.length} arquivos adicionados para envio ao salvar.`,
        "info"
      );
      return;
    }

    setUploadingFiles(true);
    let successCount = 0;
    try {
      for (const file of files) {
        try {
          const added = await uploadBoardCardAttachment(card.id, file);
          setCardAttachments((prev) => [...prev, added]);
          successCount++;
        } catch (err) {
          notify(
            err instanceof Error
              ? err.message
              : `Erro ao enviar "${file.name}".`,
            "error"
          );
        }
      }
      if (successCount > 0) {
        await onSaved();
        if (card.azure_work_item_id != null && azureCanPush) {
          try {
            await pushBoardCardToAzureDevOps(
              card.id,
              false,
              "attachments_only"
            );
            notify(
              successCount === 1
                ? `Documento anexado e enviado para o DevOps #${card.azure_work_item_id}!`
                : `${successCount} documentos anexados e enviados para o DevOps #${card.azure_work_item_id}!`
            );
          } catch (pushErr) {
            notify(
              `Anexo salvo aqui, mas erro ao enviar para o DevOps: ${
                pushErr instanceof Error ? pushErr.message : "Erro"
              }`,
              "error"
            );
          }
        } else {
          notify(
            successCount === 1
              ? "Documento anexado com sucesso!"
              : `${successCount} documentos anexados com sucesso!`
          );
        }
      }
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleAddHistoryNote = async () => {
    if (!card || !historyNote.trim()) return;
    const cleanText = historyNote.trim();
    setAddingNote(true);
    try {
      const res = await fetch(
        `/api/mobile/cards/${encodeURIComponent(card.id)}/action`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "comment", text: cleanText }),
        }
      );

      if (res.status === 401) {
        await addBoardCardHistoryNote({
          card_id: card.id,
          summary: cleanText,
          developer_id: developerId || null,
        });
      } else if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errPayload.error || "Erro ao registrar histórico.");
      }

      setHistoryNote("");
      await onSaved();
      notify("Registro adicionado ao histórico!");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao registrar histórico.",
        "error"
      );
    } finally {
      setAddingNote(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      onMouseDown={(e) => {
        backdropMouseDownRef.current =
          e.target === e.currentTarget &&
          e.button === 0 &&
          !e.ctrlKey &&
          !e.metaKey;
      }}
      onClick={(e) => {
        if (
          backdropMouseDownRef.current &&
          e.target === e.currentTarget &&
          !e.ctrlKey &&
          !e.metaKey
        ) {
          requestClose();
        }
        backdropMouseDownRef.current = false;
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-6"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={card ? `Editar card #${card.code}` : "Novo card no board"}
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[96vh] w-full max-w-[1380px] flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl sm:max-h-[95vh] sm:w-[96vw]"
      >
        {/* Header do Modal */}
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b px-4 py-3 sm:items-center sm:gap-3 sm:px-6 sm:py-4">
          <div className="flex items-center gap-3">
            <span
              className="h-9 w-1.5 rounded-full"
              style={{
                backgroundColor: BOARD_TYPE_META[workItemType].accentColor,
              }}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-[var(--gmax-text)]">
                  {card
                    ? `${BOARD_TYPE_META[card.work_item_type].label} #${card.code}`
                    : isChildBugMode && parentCardForBug
                    ? `Lançar Bug no Card #${parentCardForBug.code}`
                    : "Novo Card no Board"}
                </h2>
                {isChildBugMode && parentCardForBug?.azure_work_item_id != null && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                    <Link2 className="h-3 w-3" />
                    <span>
                      Vinculado ao DevOps #{parentCardForBug.azure_work_item_id}
                    </span>
                  </span>
                )}
                {card?.azure_work_item_id != null && (
                  <a
                    href={card.azure_work_item_url || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                  >
                    <span>DevOps #{card.azure_work_item_id}</span>
                    {card.azure_state && <span>• {card.azure_state}</span>}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                {card
                  ? `Criado em ${formatShortDateBr(card.created_at)}`
                  : isChildBugMode && parentCardForBug
                  ? `Criando Bug filho de "${parentCardForBug.title}" (mesmo fluxo Add Bug do Azure DevOps)`
                  : "Preencha ambiente, checklist, editor estilo Word e cole prints com Ctrl+V"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {card &&
              !isEditingChildBug &&
              onStartLaunchBug && (
                <button
                  type="button"
                  onClick={() => onStartLaunchBug(card)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/80 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                  title="Lançar um Bug filho vinculado a este card (sem alterar o card pai)"
                >
                  <Bug className="h-3.5 w-3.5" />
                  <span>Lançar Bug</span>
                </button>
              )}

            {card &&
              card.azure_work_item_id == null &&
              azureCanPush && (
                <button
                  type="button"
                  disabled={pushingToAzure || saving}
                  onClick={() => void handlePushExistingToAzure()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white disabled:opacity-60 dark:text-emerald-300"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>
                    {pushingToAzure ? "Enviando..." : "Lançar no DevOps"}
                  </span>
                </button>
              )}

            {card && (
              <button
                type="button"
                onClick={handleDeleteCard}
                aria-label="Excluir card"
                title="Excluir card"
                className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
              >
                <Trash2 className="h-4.5 w-4.5" />
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              aria-label="Fechar modal"
              title="Fechar (Esc)"
              className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Corpo em 2 colunas */}
        <form
          id="board-card-form"
          noValidate
          onSubmit={handleSubmit}
          className="qa-scroll flex-1 overflow-y-auto p-4 sm:p-6"
        >
          {isChildBugMode && parentCardForBug && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-200 bg-rose-50/75 px-4 py-2.5 text-xs text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200">
              <div className="flex items-center gap-2">
                <Bug className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>
                  Este Bug será criado como <strong>filho</strong> do card{" "}
                  <strong>#{parentCardForBug.code}</strong>
                  {parentCardForBug.azure_work_item_id != null && (
                    <> (DevOps #{parentCardForBug.azure_work_item_id})</>
                  )}
                  , herdando Área e Sprint no Azure DevOps sem alterar o card pai.
                </span>
              </div>
            </div>
          )}

          {isEditingChildBug &&
            card &&
            (parentCard || card.azure_parent_work_item_id != null) && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200/80 bg-rose-50/50 px-4 py-2.5 text-xs text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  Bug vinculado ao card pai:{" "}
                  <strong>
                    {parentCard
                      ? `#${parentCard.code} — ${parentCard.title}`
                      : `DevOps #${card.azure_parent_work_item_id}`}
                  </strong>
                </span>
              </div>
              {parentCard && onSwitchToCard && (
                <button
                  type="button"
                  onClick={() => onSwitchToCard(parentCard)}
                  className="rounded-lg border border-rose-300 bg-white/80 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-600 hover:text-white dark:bg-black/30 dark:text-rose-200"
                >
                  Abrir card pai
                </button>
              )}
            </div>
          )}

          {card?.azure_origin === "azure" && (
            <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-200">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                Este card veio do <strong>Azure DevOps</strong>. Alterações, movimentações e anexos são sincronizados com o DevOps; exclusões permanecem apenas no Quality Max e{" "}
                <strong>nunca apagam</strong> nada no DevOps.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* COLUNA ESQUERDA: Título + Ambiente & Checklists QA + Descrição */}
            <div className="flex min-w-0 flex-col gap-5 lg:col-span-8">
              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                  {isChildBugMode || isEditingChildBug
                    ? "Título do Bug"
                    : "Título do Card / Alteração"}{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  ref={titleInputRef}
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (titleError && e.target.value.trim()) {
                      setTitleError(null);
                    }
                  }}
                  aria-invalid={Boolean(titleError)}
                  placeholder={
                    workItemType === "bug"
                      ? "Ex: RELATÓRIO DE TESTES REFERENTES AO CARD ( 4106 )"
                      : "Ex: Botão salvar não valida placa no cadastro de veículos"
                  }
                  className={cn(
                    "min-h-[44px] w-full rounded-xl border bg-[var(--gmax-bg)] px-4 py-2.5 text-sm font-medium text-[var(--gmax-text)] focus:outline-none",
                    titleError
                      ? "border-rose-500 ring-2 ring-rose-500/20"
                      : "focus:border-[var(--gmax-blue)]"
                  )}
                />
                {titleError && (
                  <p className="mt-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {titleError}
                  </p>
                )}
              </div>

              {/* Painel Estruturado: Tipos de Tela, Navegador, Sistema Testado & Checklists (auto-inscrição) */}
              <QaEnvironmentPanel
                open={qaPanelOpen}
                onToggleOpen={() => setQaPanelOpen((v) => !v)}
                screenTypes={screenTypes}
                onScreenTypesChange={handleScreenTypesChange}
                browsers={browsers}
                onBrowsersChange={handleBrowsersChange}
                testedSystem={testedSystem}
                onTestedSystemChange={handleTestedSystemChange}
                cardChecklists={cardChecklists}
                checklistTemplateOptions={checklistTemplateOptions}
                onAddChecklistTemplate={handleAddChecklistTemplate}
                onRemoveCardChecklist={handleRemoveCardChecklist}
                onToggleCardChecklistOption={handleToggleCardChecklistOption}
                availableRunsForCard={availableRunsForCard}
                linkedRunIds={linkedRunIds}
                onToggleRunLink={handleToggleRunLink}
              />

              <div className="flex min-h-0 flex-1 flex-col">
                <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                  Descrição / Passos para Reproduzir (cole prints com Ctrl+V)
                </label>
                <RichDescriptionEditor
                  ref={descEditorRef}
                  value={description}
                  onChange={setDescription}
                  onOpenLightbox={setLightboxUrl}
                  onUploadingChange={setUploadingInline}
                  placeholder="Descreva o comportamento observado, o esperado e cole prints direto aqui com Ctrl+V..."
                  className="flex-1"
                />
              </div>

              {/* Anexos & Documentos (PDF, Word, Excel, Imagens, Vídeos) — disponível sempre */}
              <div
                onDragOver={(e) => {
                  if (e.dataTransfer?.types?.includes("Files")) {
                    e.preventDefault();
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const files = Array.from(e.dataTransfer?.files ?? []);
                  if (files.length > 0) void handleAttachFiles(files);
                }}
                className="space-y-3 rounded-2xl border border-[var(--gmax-border)] bg-[var(--gmax-bg)]/50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--gmax-text)]">
                    <Paperclip className="h-4 w-4 text-[var(--gmax-blue)]" />
                    <span>
                      Anexos &amp; Documentos (
                      {cardAttachments.length + pendingFiles.length})
                    </span>
                    <span className="hidden rounded-full bg-[var(--gmax-surface-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--gmax-text-muted)] sm:inline">
                      PDF, Docs, Imagens, Vídeos
                    </span>
                  </div>

                  <div>
                    <input
                      ref={fileAttachmentInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.log,.json,.xml,.zip,.rar,.7z,application/pdf,image/*,video/*"
                      className="hidden"
                      onChange={(e) => {
                        const files = Array.from(e.target.files ?? []);
                        if (files.length > 0) void handleAttachFiles(files);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingFiles}
                      onClick={() => fileAttachmentInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gmax-blue)]/35 bg-[var(--gmax-blue-soft)] px-3 py-1.5 text-xs font-bold text-[var(--gmax-blue)] transition-colors hover:bg-[var(--gmax-blue)] hover:text-white disabled:opacity-60"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {uploadingFiles
                          ? "Enviando anexo..."
                          : "Anexar PDF / Arquivo"}
                      </span>
                    </button>
                  </div>
                </div>

                {cardAttachments.length === 0 && pendingFiles.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => fileAttachmentInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--gmax-border)] bg-[var(--gmax-surface)]/70 px-4 py-3 text-xs text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                  >
                    <FileText className="h-4 w-4 shrink-0" />
                    <span>
                      Clique para selecionar ou arraste aqui relatórios em{" "}
                      <strong>PDF</strong>, planilhas, prints ou vídeos (até 50 MB)
                    </span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    {pendingFiles.length > 0 && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {pendingFiles.map((file, idx) => {
                          const isPdf = file.name.toLowerCase().endsWith(".pdf");
                          return (
                            <div
                              key={`${file.name}-${idx}`}
                              className="flex items-center justify-between gap-2.5 rounded-xl border border-dashed border-[var(--gmax-blue)]/45 bg-[var(--gmax-surface)] p-2.5 text-xs shadow-2xs"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={cn(
                                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold",
                                    isPdf
                                      ? "bg-rose-500/15 text-rose-600"
                                      : "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                                  )}
                                >
                                  {isPdf ? "PDF" : <FileText className="h-4 w-4" />}
                                </span>
                                <div className="min-w-0">
                                  <div
                                    className="truncate font-semibold text-[var(--gmax-text)]"
                                    title={file.name}
                                  >
                                    {file.name}
                                  </div>
                                  <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
                                    {formatFileSize(file.size)} • Aguardando salvar
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingFiles((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                title="Remover arquivo da fila"
                                aria-label="Remover arquivo da fila"
                                className="rounded-lg p-1 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {cardAttachments.length > 0 && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                        {cardAttachments.map((att) => {
                          const kind = getAttachmentKind(att);
                          const downloadUrl = getAttachmentDownloadUrl(att.public_url);
                          const sizeLabel = formatFileSize(att.file_size);

                          if (kind === "video") {
                            return (
                              <div
                                key={att.id}
                                className="flex flex-col overflow-hidden rounded-xl border bg-[var(--gmax-surface)] shadow-2xs"
                              >
                                <video
                                  controls
                                  preload="metadata"
                                  src={att.public_url}
                                  className="aspect-video w-full bg-black object-contain"
                                />
                                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]">
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <Film className="h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
                                    <span
                                      className="truncate font-semibold text-[var(--gmax-text)]"
                                      title={att.file_name}
                                    >
                                      {att.file_name}
                                    </span>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1">
                                    {sizeLabel && (
                                      <span className="text-[10px] text-[var(--gmax-text-muted)]">
                                        {sizeLabel}
                                      </span>
                                    )}
                                    <a
                                      href={downloadUrl}
                                      download={att.file_name}
                                      title="Baixar vídeo"
                                      className="rounded-md p-1 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-blue)]"
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteExistingAtt(att)}
                                      title="Remover anexo localmente"
                                      aria-label="Remover anexo localmente"
                                      className="rounded-md p-1 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          }

                          if (kind === "file") {
                            const isArchive = /\.(zip|rar|7z)$/i.test(att.file_name);
                            const isPdf = /\.pdf$/i.test(att.file_name) || att.mime_type === "application/pdf";
                            const DocIcon = isArchive ? FileArchive : FileText;
                            return (
                              <div
                                key={att.id}
                                className="flex items-center justify-between gap-2.5 rounded-xl border bg-[var(--gmax-surface)] p-3 shadow-2xs"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className={cn(
                                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold",
                                      isPdf
                                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                        : "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                                    )}
                                  >
                                    {isPdf ? "PDF" : <DocIcon className="h-4.5 w-4.5" />}
                                  </span>
                                  <div className="min-w-0">
                                    <div
                                      className="truncate text-xs font-semibold text-[var(--gmax-text)]"
                                      title={att.file_name}
                                    >
                                      {att.file_name}
                                    </div>
                                    {sizeLabel && (
                                      <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
                                        {sizeLabel}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <a
                                    href={att.public_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Abrir documento"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-blue)]"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </a>
                                  <a
                                    href={downloadUrl}
                                    download={att.file_name}
                                    title="Baixar arquivo"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-blue)]"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteExistingAtt(att)}
                                    title="Remover anexo localmente"
                                    aria-label="Remover anexo localmente"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          }

                          const retryNonce = attRetryMap[att.id];
                          const imgSrc = retryNonce
                            ? appendRetryParam(att.public_url, retryNonce)
                            : att.public_url;
                          const isBroken = Boolean(attBrokenIds[att.id]);

                          return (
                            <div
                              key={att.id}
                              className="group relative overflow-hidden rounded-xl border bg-[var(--gmax-surface)] shadow-2xs"
                            >
                              {isBroken ? (
                                <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-[var(--gmax-surface-muted)]/60 px-3 text-center">
                                  <ImageOff className="h-5 w-5 text-[var(--gmax-text-muted)]" />
                                  <span className="max-w-full truncate text-[11px] font-medium text-[var(--gmax-text-muted)]">
                                    Não foi possível exibir
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAttBrokenIds((prev) => ({
                                        ...prev,
                                        [att.id]: false,
                                      }));
                                      setAttRetryMap((prev) => ({
                                        ...prev,
                                        [att.id]: Date.now(),
                                      }));
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border bg-[var(--gmax-surface)] px-2 py-1 text-[10.5px] font-semibold text-[var(--gmax-blue)] hover:bg-[var(--gmax-surface-muted)]"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    <span>Recarregar</span>
                                  </button>
                                </div>
                              ) : (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={imgSrc}
                                  alt={att.file_name}
                                  onClick={() => setLightboxUrl(imgSrc)}
                                  onError={() => {
                                    if (!attRetryMap[att.id]) {
                                      setAttRetryMap((prev) => ({
                                        ...prev,
                                        [att.id]: Date.now(),
                                      }));
                                    } else {
                                      setAttBrokenIds((prev) => ({
                                        ...prev,
                                        [att.id]: true,
                                      }));
                                    }
                                  }}
                                  className="aspect-video w-full cursor-pointer object-cover"
                                />
                              )}
                              <div className="absolute top-1.5 right-1.5 left-1.5 flex items-center justify-between gap-1">
                                <button
                                  type="button"
                                  onClick={() => setLightboxUrl(imgSrc)}
                                  aria-label="Ampliar imagem"
                                  title="Ampliar imagem"
                                  className="rounded-lg bg-black/65 p-1 text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100"
                                >
                                  <Maximize2 className="h-3.5 w-3.5" />
                                </button>
                                <div className="flex items-center gap-1">
                                  <a
                                    href={downloadUrl}
                                    download={att.file_name}
                                    onClick={(e) => e.stopPropagation()}
                                    aria-label="Baixar imagem"
                                    title="Baixar imagem"
                                    className="rounded-lg bg-black/65 p-1 text-white opacity-100 transition-opacity hover:bg-[var(--gmax-blue)] sm:opacity-0 sm:group-hover:opacity-100"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteExistingAtt(att)}
                                    aria-label="Remover anexo localmente"
                                    title="Remover anexo localmente"
                                    className="rounded-lg bg-black/70 p-1 text-white hover:bg-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[10.5px] text-[var(--gmax-text-muted)]">
                                <span
                                  className="truncate font-medium text-[var(--gmax-text)]"
                                  title={att.file_name}
                                >
                                  {att.file_name}
                                </span>
                                {sizeLabel && (
                                  <span className="shrink-0">{sizeLabel}</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* COLUNA DIREITA: Propriedades do Card + Resumo do Ambiente QA */}
            <div className="flex flex-col gap-4 rounded-2xl border border-[var(--gmax-border)] bg-[var(--gmax-bg)]/45 p-4 sm:p-5 lg:col-span-4">
              <div className="flex items-center gap-2 border-b border-[var(--gmax-border)]/70 pb-3">
                <SlidersHorizontal className="h-4 w-4 text-[var(--gmax-blue)]" />
                <span className="text-xs font-extrabold tracking-wide text-[var(--gmax-text)] uppercase">
                  Propriedades do Card
                </span>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                  <Columns3 className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>Coluna (Etapa)</span>
                </label>
                <CustomSelect
                  value={columnId}
                  onChange={setColumnId}
                  options={columnOptions}
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                  <Activity className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>Status de Progressão da Tela</span>
                </label>
                <CustomSelect
                  value={progressionStatusId}
                  onChange={setProgressionStatusId}
                  options={progressionOptions}
                  disabled={!screenKey}
                  placeholder="Vincule uma tela do ERP abaixo..."
                />
                {!screenKey && (
                  <p className="mt-1 text-[11px] text-[var(--gmax-text-muted)]">
                    Vincule uma tela do ERP para alterar o status de progressão.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                  <Layers className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>Tipo</span>
                </label>
                <CustomSelect
                  value={workItemType}
                  disabled={isChildBugMode}
                  onChange={(v) => {
                    const nextType = v as QaBoardWorkItemType;
                    setWorkItemType(nextType);
                    if (!card) {
                      const defaultBugTitle =
                        buildDefaultBugTitle(parentCardForBug);
                      if (nextType === "bug" && !title.trim()) {
                        setTitle(defaultBugTitle);
                      } else if (
                        nextType !== "bug" &&
                        title.trim() === defaultBugTitle.trim()
                      ) {
                        setTitle("");
                      }
                    }
                  }}
                  options={typeOptions}
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                  <User className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>Quem fez a alteração / Dev Responsável</span>
                </label>
                <CustomSelect
                  value={developerId}
                  onChange={setDeveloperId}
                  options={devOptions}
                  placeholder="Selecionar Dev..."
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>QA Responsável</span>
                </label>
                <CustomSelect
                  searchable
                  value={qaSelectValue}
                  onChange={(encoded) => {
                    qaManuallyChangedRef.current = true;
                    const parsed = decodeQaIdentity(encoded);
                    setQaResponsibleName(parsed.name);
                    setQaResponsibleEmail(parsed.email);
                  }}
                  options={qaOptions}
                  placeholder="Selecionar QA responsável..."
                />
              </div>

              {workItemType === "bug" && (
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                    <span>Gravidade do Bug (Severity)</span>
                  </label>
                  <CustomSelect
                    value={severity}
                    onChange={setSeverity}
                    options={severityOptions}
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                  <AppWindow className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>Tela do Sistema (ERP)</span>
                </label>
                <CustomSelect
                  searchable
                  value={screenKey}
                  onChange={handleScreenKeyChange}
                  options={screenOptions}
                  placeholder="Vincular tela..."
                />
                {!screenKey && suggestedScreen && (
                  <button
                    type="button"
                    onClick={() =>
                      handleScreenKeyChange(suggestedScreen.screenKey)
                    }
                    className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-2.5 py-1 text-left text-[11px] font-semibold text-[var(--gmax-blue)] transition-colors hover:bg-[var(--gmax-blue)] hover:text-white"
                  >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      Tela identificada: {suggestedScreen.label} (
                      {suggestedScreen.moduleName}) — Vincular
                    </span>
                  </button>
                )}
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                  <Calendar className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>Data &amp; Hora do Registro / Alteração</span>
                </label>
                <CustomDateTimePicker
                  value={occurredAt}
                  onChange={setOccurredAt}
                />
              </div>

              <div className="rounded-xl border bg-[var(--gmax-surface)] p-3">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                    <CalendarClock className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                    <span>Prazo de entrega</span>
                  </label>
                  {dueDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setDueDate("");
                        setDueDateOwner(null);
                      }}
                      className="text-[11px] font-semibold text-[var(--gmax-text-muted)] hover:text-rose-600"
                    >
                      Limpar
                    </button>
                  )}
                </div>

                <CustomDatePicker
                  value={dueDate}
                  allowClear
                  ariaLabel="Prazo de entrega"
                  onChange={(val) => {
                    setDueDate(val);
                    if (val && !dueDateOwner) {
                      setDueDateOwner("qa");
                    } else if (!val) {
                      setDueDateOwner(null);
                    }
                  }}
                />

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {[
                    { label: "Hoje", days: 0 },
                    { label: "+1 dia", days: 1 },
                    { label: "+3 dias", days: 3 },
                  ].map((quick) => (
                    <button
                      key={quick.label}
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + quick.days);
                        const iso = `${d.getFullYear()}-${String(
                          d.getMonth() + 1
                        ).padStart(2, "0")}-${String(d.getDate()).padStart(
                          2,
                          "0"
                        )}`;
                        setDueDate(iso);
                        if (!dueDateOwner) setDueDateOwner("qa");
                      }}
                      className="rounded-lg border bg-[var(--gmax-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                    >
                      {quick.label}
                    </button>
                  ))}
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--gmax-bg)] p-1">
                  <button
                    type="button"
                    onClick={() => setDueDateOwner("dev")}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition-colors",
                      dueDateOwner === "dev"
                        ? "bg-[var(--gmax-surface)] text-[var(--gmax-text)] shadow-xs ring-1 ring-[var(--gmax-border)]"
                        : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                    )}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Dev</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDueDateOwner("qa")}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition-colors",
                      dueDateOwner === "qa"
                        ? "bg-[var(--gmax-blue)] text-white shadow-xs"
                        : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                    )}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>QA</span>
                  </button>
                </div>

                <p className="mt-1.5 text-[10.5px] leading-snug text-[var(--gmax-text-muted)]">
                  {dueDateOwner === "qa"
                    ? "Conta no Crítico."
                    : dueDateOwner === "dev"
                    ? "Não conta no Crítico."
                    : "Selecione Dev ou QA."}
                </p>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                  <Hash className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>Tags (separadas por vírgula)</span>
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="Ex: regressão, validação"
                  className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                />
              </div>

              {/* Resumo dinâmico do Ambiente QA */}
              <QaEnvironmentSummaryCard
                screenTypes={screenTypes}
                browsers={browsers}
                testedSystem={testedSystem}
                checklistsCount={cardChecklists.length}
              />
            </div>
          </div>

          {/* Bugs vinculados (Child Bugs) em cards pai */}
          {card && !isEditingChildBug && (
            <div className="mt-6 rounded-2xl border border-rose-200/70 bg-rose-50/35 p-4 dark:border-rose-900/50 dark:bg-rose-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bug className="h-4.5 w-4.5 text-rose-600 dark:text-rose-400" />
                  <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                    Bugs Vinculados ({childBugs.length})
                  </h3>
                </div>
                {onStartLaunchBug && (
                  <button
                    type="button"
                    onClick={() => onStartLaunchBug(card)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-rose-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Lançar Bug neste Card</span>
                  </button>
                )}
              </div>

              {childBugs.length === 0 ? (
                <p className="mt-2 text-xs text-[var(--gmax-text-muted)]">
                  Nenhum bug vinculado a este card ainda. Clique em &ldquo;Lançar Bug neste Card&rdquo; para abrir um Bug filho vinculado aqui e no Azure DevOps.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {childBugs.map((bug) => (
                    <button
                      key={bug.id}
                      type="button"
                      onClick={() => onSwitchToCard?.(bug)}
                      className="flex items-center justify-between gap-2 rounded-xl border border-rose-200/70 bg-[var(--gmax-surface)] px-3 py-2 text-left text-xs transition-colors hover:border-rose-400 hover:shadow-2xs dark:border-rose-800/50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-rose-600">
                            #{bug.code}
                          </span>
                          {bug.azure_work_item_id != null && (
                            <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                              DevOps #{bug.azure_work_item_id}
                            </span>
                          )}
                          {bug.qa_responsible_name && (
                            <span className="truncate text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                              • QA: {bug.qa_responsible_name.split(" ")[0]}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate font-semibold text-[var(--gmax-text)]">
                          {bug.title}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-[var(--gmax-surface-muted)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-text-muted)]">
                        {bug.azure_state || "New"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Chat do Card (acima do Histórico de Alterações) */}
          {card && <CardChatSection cardId={card.id} cardCode={card.code} />}

          {/* Histórico do Card (em modo edição) */}
          {card && (
            <div className="mt-4 rounded-2xl border bg-[var(--gmax-bg)]/40 p-4">
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <div className="flex items-center gap-2">
                  <History className="h-4.5 w-4.5 text-[var(--gmax-blue)]" />
                  <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                    Histórico de Alterações ({card.history?.length ?? 0})
                  </h3>
                </div>
                <ChevronDown
                  className={cn(
                    "h-4.5 w-4.5 text-[var(--gmax-text-muted)] transition-transform",
                    historyOpen && "rotate-180"
                  )}
                />
              </button>

              <AnimatedCollapse open={historyOpen}>
                <div className="mt-3 space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={historyNote}
                      onChange={(e) => setHistoryNote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleAddHistoryNote();
                        }
                      }}
                      placeholder="Registrar anotação ou alteração no histórico..."
                      className="min-h-[38px] min-w-0 flex-1 rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={addingNote || !historyNote.trim()}
                      onClick={handleAddHistoryNote}
                      className="inline-flex h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)] disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Registrar</span>
                    </button>
                  </div>

                  <div className="qa-scroll max-h-48 space-y-2 overflow-y-auto">
                    {(card.history ?? []).map((h) => (
                      <div
                        key={h.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-[var(--gmax-text)]">
                            {h.summary}
                          </span>
                          {h.developer_id && (
                            <span className="ml-2 text-[var(--gmax-text-muted)]">
                              • Dev: {devMap.get(h.developer_id) ?? "—"}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 text-[11px] text-[var(--gmax-text-muted)]">
                          {formatDateTimeBr(h.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </AnimatedCollapse>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-[var(--gmax-bg)]/60 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            {!card && azureCanPush && (
              <button
                type="button"
                onClick={() => setPushToAzureOnCreate((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors",
                  pushToAzureOnCreate
                    ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)]"
                )}
              >
                <span
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded border",
                    pushToAzureOnCreate
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-[var(--gmax-border)]"
                  )}
                >
                  {pushToAzureOnCreate && <Check className="h-3 w-3" />}
                </span>
                <span>Lançar automaticamente no Azure DevOps</span>
              </button>
            )}
            {card?.azure_work_item_id != null && azureCanPush && (
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <UploadCloud className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Sincroniza alterações automaticamente no DevOps #
                    {card.azure_work_item_id}
                  </span>
                </span>
              )}
          </div>

          <div className="flex w-full items-center justify-end gap-3 sm:w-auto">
            <button
              type="button"
              onClick={requestClose}
              className="rounded-xl border bg-[var(--gmax-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="board-card-form"
              disabled={saving || uploadingInline || pushingToAzure}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-transform hover:bg-[var(--gmax-blue-hover)] active:scale-97 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>
                {uploadingInline
                  ? "Enviando imagem..."
                  : saving
                  ? "Salvando..."
                  : card
                  ? "Salvar Alterações"
                  : isChildBugMode
                  ? "Lançar Bug no Card"
                  : "Criar Card no Board"}
              </span>
            </button>
          </div>
        </div>
      </motion.div>

      <ConfirmDialog
        open={discardDialogOpen}
        variant="warning"
        title="Descartar alterações?"
        description="Existem alterações não salvas neste card. Se fechar agora, os dados digitados serão perdidos."
        confirmLabel="Descartar alterações"
        cancelLabel="Continuar editando"
        onConfirm={() => {
          setDiscardDialogOpen(false);
          onClose();
        }}
        onCancel={() => setDiscardDialogOpen(false)}
      />

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-6"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Print ampliado"
            className="max-h-[88vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </motion.div>
  );
}
