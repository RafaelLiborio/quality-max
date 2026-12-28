"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bug,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Columns3,
  Download,
  ExternalLink,
  FileText,
  GitCommitHorizontal,
  Hash,
  History,
  ImagePlus,
  Kanban,
  Layers,
  Paperclip,
  Plus,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  SquareKanban,
  Star,
  Trash2,
  Upload,
  UploadCloud,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { CustomDateTimePicker } from "@/components/ui/CustomDateTimePicker";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { BoardCardDrawer } from "@/components/boards/BoardCardDrawer";
import {
  QaEnvironmentPanel,
  QaEnvironmentSummaryCard,
} from "@/components/boards/QaEnvironmentPanel";
import {
  RichDescriptionEditor,
  type RichDescriptionHandle,
} from "@/components/boards/RichDescriptionEditor";
import { ScreenChecklistRunCard } from "@/components/qa/ScreenChecklistRunCard";
import { ProgressionStatusManagerModal } from "@/components/qa/ProgressionStatusManagerModal";
import { RetentionConfigModal } from "@/components/qa/RetentionConfigModal";
import { TeamsDesktopPostModal } from "@/components/boards/TeamsDesktopPostModal";
import { useQa } from "@/context/QaContext";
import {
  deleteBoardCardAttachment,
  extractDescriptionImages,
  fetchAzureDevOpsConfig,
  fetchScreenBoardContext,
  fetchTeamsConfig,
  notifyTeamsCardCreated,
  pushBoardCardToAzureDevOps,
  resolveTargetColumnForStatus,
  stripDescriptionImages,
  syncScreenReviewToBoardCard,
  uploadBoardCardAttachment,
} from "@/lib/board-api";
import {
  buildTeamsPostDraft,
  type TeamsPostDraft,
} from "@/lib/teams-links";
import {
  checklistRunToCardSnapshot,
  checklistTemplateToCardSnapshot,
  syncQaAutoBlockIntoDescription,
} from "@/lib/board-card-template";
import {
  DEFAULT_QA_FALLBACK,
  findDefaultQaIdentityFromMembers,
  findDefaultQaIdentityFromUsers,
} from "@/lib/default-qa";
import { hasInlineDataImageHtml } from "@/lib/clipboard-html";
import {
  fetchScreenReviewHistory,
  upsertScreenProgression,
  upsertScreenReview,
} from "@/lib/qa-api";
import {
  describeScreenRetention,
  hasActiveScreenCardData,
  isScreenReviewExpired,
} from "@/lib/retention";
import {
  BOARD_TYPE_META,
  QA_STATUS_META,
  isQaRoleUser,
  type QaAzureDevOpsSettingsPublic,
  type QaBoardCard,
  type QaBoardCardAttachment,
  type QaBoardColumn,
  type QaBoardWorkItemType,
  type QaCardChecklistSnapshot,
  type QaChecklistRun,
  type QaScreenReviewHistory,
  type QaScreenStatus,
  type QaTeamsSettingsPublic,
  type QaTeamsSettingsSummary,
  type QaUserListItem,
} from "@/lib/types";
import { cn, formatDateTimeBr, formatShortDateBr } from "@/lib/utils";

let cachedTelaQaUsers: QaUserListItem[] | null = null;

const screenHistoryCache = new Map<
  string,
  { updatedAt: string; items: QaScreenReviewHistory[] }
>();

function getRunAnswerProgress(run: QaChecklistRun): {
  done: number;
  total: number;
} {
  let done = 0;
  let total = 0;
  for (const it of run.items ?? []) {
    const optCount =
      Array.isArray(it.options) && it.options.length > 0 ? it.options.length : 1;
    total += optCount;
    if (Array.isArray(it.checked_options) && it.checked_options.length > 0) {
      done += Math.min(optCount, it.checked_options.length);
    } else if (it.status === "aprovado") {
      done += optCount;
    }
  }
  return { done, total };
}

function toLocalDateTimeInput(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function suggestTypeForStatus(
  st: QaScreenStatus,
  changed: boolean
): QaBoardWorkItemType {
  if (st === "reprovada") return "bug";
  if (st === "com_alteracao" || changed) return "alteracao";
  return "tarefa";
}

function ScreenWorkspaceInner() {
  const searchParams = useSearchParams();
  const screenKey = searchParams.get("key") || "/inicio";

  const {
    currentUser,
    authLoading,
    developers,
    azureMembers,
    reviewsByKey,
    runs,
    checklists,
    progressionStatuses,
    defaultProgressionStatus,
    getScreenProgressionStatus,
    retentionSettings,
    patchScreenReview,
    findScreenByKey,
    isScreenAllowed,
    pinnedKeys,
    togglePin,
    notify,
  } = useQa();

  const screenMeta = useMemo(
    () =>
      findScreenByKey(screenKey) ?? {
        screenKey,
        label: screenKey,
        moduleName: "ERP",
        breadcrumb: ["ERP", screenKey],
        icon: "box" as const,
      },
    [screenKey, findScreenByKey]
  );

  const existingReview = reviewsByKey.get(screenKey);
  const screenRuns = useMemo(
    () => runs.filter((r) => r.screen_key === screenKey),
    [runs, screenKey]
  );

  const [status, setStatus] = useState<QaScreenStatus>("pendente");
  const [hasChanges, setHasChanges] = useState(false);
  const [developerId, setDeveloperId] = useState<string>("");
  const [qaUsers, setQaUsers] = useState<QaUserListItem[]>(
    () => cachedTelaQaUsers ?? []
  );
  const [qaResponsibleName, setQaResponsibleName] = useState<string>("");
  const [qaResponsibleEmail, setQaResponsibleEmail] = useState<string>("");
  const qaManuallyChangedRef = useRef(false);
  const [notes, setNotes] = useState("");
  const [savingReview, setSavingReview] = useState(false);
  const [savingProgression, setSavingProgression] = useState(false);
  const [statusManagerOpen, setStatusManagerOpen] = useState(false);
  const [retentionModalOpen, setRetentionModalOpen] = useState(false);
  const [uploadingInline, setUploadingInline] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [checklistModalOpen, setChecklistModalOpen] = useState(false);
  const checklistBackdropMouseDownRef = useRef(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [history, setHistory] = useState<QaScreenReviewHistory[]>([]);
  const [historyOpen, setHistoryOpen] = useState(true);

  // Estado integrado com o Board Kanban & Azure DevOps
  const [boardColumns, setBoardColumns] = useState<QaBoardColumn[]>([]);
  const [screenCards, setScreenCards] = useState<QaBoardCard[]>([]);
  const [linkedReviewCard, setLinkedReviewCard] = useState<QaBoardCard | null>(
    null
  );
  const [azureConfig, setAzureConfig] =
    useState<QaAzureDevOpsSettingsPublic | null>(null);
  const [teamsConfig, setTeamsConfig] =
    useState<QaTeamsSettingsSummary | QaTeamsSettingsPublic | null>(null);
  const [teamsPostDraft, setTeamsPostDraft] = useState<TeamsPostDraft | null>(
    null
  );
  const [cardTitle, setCardTitle] = useState("");
  const [columnId, setColumnId] = useState("");
  const [columnManuallyPicked, setColumnManuallyPicked] = useState(false);
  const [workItemType, setWorkItemType] =
    useState<QaBoardWorkItemType>("tarefa");
  const [typeManuallyPicked, setTypeManuallyPicked] = useState(false);
  const [occurredAt, setOccurredAt] = useState(() => toLocalDateTimeInput());
  const [tagsText, setTagsText] = useState("");

  // Campos de Ambiente de Teste & Checklists (auto-inscrição no topo das observações)
  const [screenTypes, setScreenTypes] = useState<string[]>([]);
  const [browsers, setBrowsers] = useState<string[]>([]);
  const [testedSystem, setTestedSystem] = useState("");
  const [linkedRunIds, setLinkedRunIds] = useState<string[]>([]);
  const [cardChecklists, setCardChecklists] = useState<
    QaCardChecklistSnapshot[]
  >([]);
  const [qaPanelOpen, setQaPanelOpen] = useState(true);

  const [pushToAzureOnCreate, setPushToAzureOnCreate] = useState(true);
  const [pushingToAzure, setPushingToAzure] = useState(false);
  const [pendingScreenFiles, setPendingScreenFiles] = useState<File[]>([]);
  const [uploadingScreenFiles, setUploadingScreenFiles] = useState(false);
  const screenDocInputRef = useRef<HTMLInputElement | null>(null);
  const [cardDrawerOpen, setCardDrawerOpen] = useState(false);
  const [drawerEditingCardId, setDrawerEditingCardId] = useState<string | null>(
    null
  );
  const [drawerBugParentCard, setDrawerBugParentCard] =
    useState<QaBoardCard | null>(null);
  const drawerEditingCard = useMemo(
    () =>
      drawerEditingCardId
        ? screenCards.find((c) => c.id === drawerEditingCardId) ?? null
        : null,
    [screenCards, drawerEditingCardId]
  );
  const [screenCardsOpen, setScreenCardsOpen] = useState(true);
  const hydratedCardMarkerRef = useRef<string>("");

  const azureCanPush = Boolean(
    azureConfig?.enabled && azureConfig?.has_token
  );

  const visibleModalRuns = useMemo(
    () =>
      activeRunId
        ? screenRuns.filter((r) => r.id === activeRunId)
        : screenRuns,
    [screenRuns, activeRunId]
  );

  const descEditorRef = useRef<RichDescriptionHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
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
      if (e.key === "Escape") {
        if (lightboxUrl) {
          setLightboxUrl(null);
        } else if (checklistModalOpen) {
          setChecklistModalOpen(false);
        }
      }
    };

    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxUrl, checklistModalOpen]);

  const reviewExpired = useMemo(
    () => isScreenReviewExpired(existingReview, retentionSettings),
    [existingReview, retentionSettings]
  );

  const loadScreenBoard = React.useCallback(async () => {
    try {
      const ctx = await fetchScreenBoardContext(screenKey, existingReview?.id);
      setBoardColumns(ctx.columns);
      setScreenCards(ctx.cards);
      setLinkedReviewCard(ctx.linkedReviewCard);
    } catch {
      // mantém estado atual em falha transitória
    }
  }, [screenKey, existingReview?.id]);

  useEffect(() => {
    void loadScreenBoard();
  }, [loadScreenBoard]);

  useEffect(() => {
    fetchAzureDevOpsConfig().then(setAzureConfig).catch(() => {});
  }, []);

  useEffect(() => {
    if (!currentUser?.id) return;
    fetchTeamsConfig().then(setTeamsConfig).catch(() => {});
  }, [currentUser?.id]);

  useEffect(() => {
    if (azureConfig) {
      setPushToAzureOnCreate(
        Boolean(
          azureConfig.enabled &&
            azureConfig.auto_push_new_cards &&
            azureConfig.has_token
        )
      );
    }
  }, [azureConfig]);

  useEffect(() => {
    hydratedCardMarkerRef.current = "";
    setLinkedReviewCard(null);
    setCardTitle("");
    setColumnId("");
    setColumnManuallyPicked(false);
    setWorkItemType("tarefa");
    setTypeManuallyPicked(false);
    setOccurredAt(toLocalDateTimeInput());
    setTagsText("");
    setScreenTypes([]);
    setBrowsers([]);
    setTestedSystem("");
    setLinkedRunIds([]);
    setCardChecklists([]);
    qaManuallyChangedRef.current = false;
    const defaultRafael =
      findDefaultQaIdentityFromUsers(cachedTelaQaUsers ?? qaUsers) ??
      findDefaultQaIdentityFromMembers(azureMembers, developers) ??
      DEFAULT_QA_FALLBACK;
    setQaResponsibleName(defaultRafael.name);
    setQaResponsibleEmail(defaultRafael.email);
  }, [screenKey]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/users", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; users?: QaUserListItem[] } | null) => {
        if (cancelled || !data?.ok || !Array.isArray(data.users)) return;
        const filtered = data.users.filter(
          (u) => u.active && u.approval_status === "approved" && isQaRoleUser(u)
        );
        cachedTelaQaUsers = filtered;
        setQaUsers(filtered);
        const hasSavedQa = Boolean(
          existingReview &&
            !reviewExpired &&
            (existingReview.qa_responsible_name?.trim() ||
              existingReview.qa_responsible_email?.trim())
        );
        if (!hasSavedQa && !qaManuallyChangedRef.current) {
          const defaultRafael =
            findDefaultQaIdentityFromUsers(filtered) ??
            findDefaultQaIdentityFromUsers(data.users);
          if (defaultRafael) {
            setQaResponsibleName(defaultRafael.name);
            setQaResponsibleEmail(defaultRafael.email);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [existingReview, reviewExpired]);

  useEffect(() => {
    if (existingReview && !reviewExpired) {
      setStatus(existingReview.status);
      setHasChanges(existingReview.has_changes);
      setDeveloperId(existingReview.developer_id ?? "");
      const savedName = existingReview.qa_responsible_name ?? "";
      const savedEmail = existingReview.qa_responsible_email ?? "";
      if (savedName || savedEmail) {
        setQaResponsibleName(savedName);
        setQaResponsibleEmail(savedEmail);
      } else if (!qaManuallyChangedRef.current) {
        const defaultRafael =
          findDefaultQaIdentityFromUsers(cachedTelaQaUsers ?? qaUsers) ??
          findDefaultQaIdentityFromMembers(azureMembers, developers) ??
          DEFAULT_QA_FALLBACK;
        setQaResponsibleName(defaultRafael.name);
        setQaResponsibleEmail(defaultRafael.email);
      }
      setNotes(existingReview.notes ?? "");
    } else {
      setStatus("pendente");
      setHasChanges(false);
      setDeveloperId("");
      if (!qaManuallyChangedRef.current) {
        const defaultRafael =
          findDefaultQaIdentityFromUsers(cachedTelaQaUsers ?? qaUsers) ??
          findDefaultQaIdentityFromMembers(azureMembers, developers) ??
          DEFAULT_QA_FALLBACK;
        setQaResponsibleName(defaultRafael.name);
        setQaResponsibleEmail(defaultRafael.email);
      }
      setNotes("");
    }

    if (existingReview) {
      const cached = screenHistoryCache.get(existingReview.id);
      if (cached && cached.updatedAt === existingReview.updated_at) {
        setHistory(cached.items);
        return;
      }
      void fetchScreenReviewHistory(existingReview.id)
        .then((items) => {
          screenHistoryCache.set(existingReview.id, {
            updatedAt: existingReview.updated_at,
            items,
          });
          setHistory(items);
        })
        .catch(() => setHistory([]));
    } else {
      setHistory([]);
    }
  }, [existingReview, screenKey, reviewExpired]);

  useEffect(() => {
    if (
      existingReview &&
      !reviewExpired &&
      linkedReviewCard &&
      linkedReviewCard.screen_review_id === existingReview.id
    ) {
      const marker = `${linkedReviewCard.id}:${linkedReviewCard.updated_at}`;
      if (hydratedCardMarkerRef.current === marker) return;
      hydratedCardMarkerRef.current = marker;

      setCardTitle(linkedReviewCard.title);
      setColumnId(linkedReviewCard.column_id);
      setColumnManuallyPicked(true);
      setWorkItemType(linkedReviewCard.work_item_type);
      setTypeManuallyPicked(true);
      setOccurredAt(toLocalDateTimeInput(linkedReviewCard.occurred_at));
      setTagsText((linkedReviewCard.tags ?? []).join(", "));
      setScreenTypes(linkedReviewCard.screen_types ?? []);
      setBrowsers(linkedReviewCard.browsers ?? []);
      setTestedSystem(linkedReviewCard.tested_system ?? "");
      setLinkedRunIds(linkedReviewCard.linked_checklist_run_ids ?? []);
      setCardChecklists(linkedReviewCard.card_checklists ?? []);
      if (
        !qaResponsibleName &&
        !qaResponsibleEmail &&
        (linkedReviewCard.qa_responsible_name ||
          linkedReviewCard.qa_responsible_email)
      ) {
        setQaResponsibleName(linkedReviewCard.qa_responsible_name ?? "");
        setQaResponsibleEmail(linkedReviewCard.qa_responsible_email ?? "");
      }
      if (linkedReviewCard.description) {
        setNotes((prev) => prev || linkedReviewCard.description);
      }
    } else if (!columnManuallyPicked && boardColumns.length > 0 && !columnId) {
      setColumnId(resolveTargetColumnForStatus(boardColumns, status).id);
      setWorkItemType(suggestTypeForStatus(status, hasChanges));
    }
  }, [
    existingReview,
    reviewExpired,
    linkedReviewCard,
    boardColumns,
    columnId,
    columnManuallyPicked,
    status,
    hasChanges,
  ]);

  const boardColumnOptions: SelectOption[] = useMemo(
    () =>
      boardColumns.map((c) => ({
        value: c.id,
        label: c.title,
        avatarText: c.title.slice(0, 1).toUpperCase(),
        avatarColor: c.color,
      })),
    [boardColumns]
  );

  const boardColumnMap = useMemo(() => {
    const map = new Map<string, QaBoardColumn>();
    for (const c of boardColumns) map.set(c.id, c);
    return map;
  }, [boardColumns]);

  const workItemTypeOptions: SelectOption[] = useMemo(
    () =>
      (Object.keys(BOARD_TYPE_META) as QaBoardWorkItemType[]).map((k) => ({
        value: k,
        label: BOARD_TYPE_META[k].label,
        dotColor: BOARD_TYPE_META[k].dotClass,
      })),
    []
  );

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

  const applyQaFieldsToNotes = (
    nextScreenTypes: string[],
    nextBrowsers: string[],
    nextTestedSystem: string,
    nextChecklists: QaCardChecklistSnapshot[]
  ) => {
    setNotes((prev) =>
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
    applyQaFieldsToNotes(next, browsers, testedSystem, cardChecklists);
  };

  const handleBrowsersChange = (next: string[]) => {
    setBrowsers(next);
    applyQaFieldsToNotes(screenTypes, next, testedSystem, cardChecklists);
  };

  const handleTestedSystemChange = (nextSystem: string) => {
    setTestedSystem(nextSystem);
    applyQaFieldsToNotes(screenTypes, browsers, nextSystem, cardChecklists);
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
    applyQaFieldsToNotes(screenTypes, browsers, testedSystem, nextChecklists);
  };

  const handleAddChecklistTemplate = (checklistId: string) => {
    if (!checklistId) return;
    const tpl = checklists.find((c) => c.id === checklistId);
    if (!tpl) return;
    const snap = checklistTemplateToCardSnapshot(tpl);
    const nextChecklists = [snap, ...cardChecklists];
    setCardChecklists(nextChecklists);
    applyQaFieldsToNotes(screenTypes, browsers, testedSystem, nextChecklists);
  };

  const handleRemoveCardChecklist = (snapshotId: string) => {
    const removed = cardChecklists.find((c) => c.id === snapshotId);
    const nextChecklists = cardChecklists.filter((c) => c.id !== snapshotId);
    const nextRunIds = removed?.run_id
      ? linkedRunIds.filter((id) => id !== removed.run_id)
      : linkedRunIds;
    setCardChecklists(nextChecklists);
    setLinkedRunIds(nextRunIds);
    applyQaFieldsToNotes(screenTypes, browsers, testedSystem, nextChecklists);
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
    applyQaFieldsToNotes(screenTypes, browsers, testedSystem, nextChecklists);
  };

  const statusSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: "pendente", label: "Pendente", dotColor: "bg-slate-400" },
      { value: "em_teste", label: "Em teste", dotColor: "bg-sky-500" },
      { value: "aprovada", label: "Aprovada", dotColor: "bg-emerald-500" },
      {
        value: "com_alteracao",
        label: "Com alteração",
        dotColor: "bg-amber-500",
      },
      { value: "reprovada", label: "Reprovada", dotColor: "bg-rose-500" },
    ],
    []
  );

  const devSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Selecionar desenvolvedor..." },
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

  const qaSelectValue = useMemo(() => {
    const n = qaResponsibleName.trim();
    const e = qaResponsibleEmail.trim();
    return n || e ? `${e}|||${n}` : "";
  }, [qaResponsibleName, qaResponsibleEmail]);

  const qaSelectOptions: SelectOption[] = useMemo(() => {
    const opts: SelectOption[] = [
      { value: "", label: "Sem QA responsável" },
    ];
    const seen = new Set<string>();
    for (const u of qaUsers) {
      const dedupe = (u.email || u.full_name).toLowerCase();
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      opts.push({
        value: `${u.email || ""}|||${u.full_name}`,
        label: u.full_name,
        description: u.email,
        avatarText: u.full_name.slice(0, 2).toUpperCase(),
        avatarColor: "#059669",
        badge: u.job_title || "QA",
      });
    }
    for (const m of azureMembers) {
      const dedupe = (m.uniqueName || m.displayName).toLowerCase();
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      opts.push({
        value: `${m.uniqueName}|||${m.displayName}`,
        label: m.displayName,
        description:
          m.uniqueName !== m.displayName ? m.uniqueName : "Azure DevOps",
        avatarText: m.displayName.slice(0, 2).toUpperCase(),
        avatarColor: "#059669",
        badge: "DevOps",
      });
    }
    for (const d of developers) {
      if (!/qa|quality|teste/i.test(d.role)) continue;
      const dedupe = (d.email || d.name).toLowerCase();
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      opts.push({
        value: `${d.email || ""}|||${d.name}`,
        label: d.name,
        description: d.email || d.role,
        avatarText: d.name.slice(0, 2).toUpperCase(),
        avatarColor: d.avatar_color,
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
  }, [qaUsers, azureMembers, developers, qaSelectValue, qaResponsibleName, qaResponsibleEmail]);

  const activeProgression = getScreenProgressionStatus(screenKey);
  const selectedProgressionId =
    existingReview?.progression_status_id ?? defaultProgressionStatus?.id ?? "";

  const progressionSelectOptions: SelectOption[] = useMemo(
    () =>
      progressionStatuses.map((st) => ({
        value: st.id,
        label: st.name,
        description: st.description || undefined,
        dotColor: st.color,
        badge: st.is_ready ? "Pronta" : undefined,
      })),
    [progressionStatuses]
  );

  const handleProgressionChange = async (nextId: string) => {
    setSavingProgression(true);
    try {
      const saved = await upsertScreenProgression({
        screen_key: screenKey,
        screen_name: screenMeta.label,
        module_name: screenMeta.moduleName,
        progression_status_id: nextId || null,
      });
      patchScreenReview(saved);
      const chosen = progressionStatuses.find((s) => s.id === nextId);
      notify(
        `Progressão de "${screenMeta.label}" atualizada para "${
          chosen?.name ?? "Sem status"
        }"!`
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "Erro ao atualizar progressão da tela.",
        "error"
      );
    } finally {
      setSavingProgression(false);
    }
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingInline) {
      notify("Aguarde o envio da imagem terminar antes de salvar.", "info");
      return;
    }
    setSavingReview(true);
    try {
      const previousStatus = reviewExpired
        ? null
        : existingReview?.status ?? null;
      const saved = await upsertScreenReview({
        screen_key: screenKey,
        screen_name: screenMeta.label,
        module_name: screenMeta.moduleName,
        status,
        has_changes: hasChanges,
        developer_id: developerId || null,
        qa_responsible_name: qaResponsibleName,
        qa_responsible_email: qaResponsibleEmail,
        progression_status_id:
          existingReview?.progression_status_id ??
          defaultProgressionStatus?.id ??
          null,
        notes,
      });

      const devName = developerId ? devMap.get(developerId) : undefined;
      const parsedTags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const isoOccurred = occurredAt
        ? new Date(occurredAt).toISOString()
        : undefined;

      const isCreatingCard = reviewExpired || !linkedReviewCard;
      let syncedCard: QaBoardCard | null = null;
      let boardSyncError: string | null = null;
      let azureSyncMsg: string | null = null;
      let azureSyncError: string | null = null;
      let teamsError: string | null = null;

      try {
        syncedCard = await syncScreenReviewToBoardCard({
          review: saved,
          previousStatus,
          developerName: devName,
          createNewCard: reviewExpired,
          customTitle: cardTitle,
          columnId: columnId || undefined,
          workItemType,
          occurredAt: isoOccurred,
          tags: parsedTags.length > 0 ? parsedTags : undefined,
          screenTypes,
          browsers,
          testedSystem,
          linkedChecklistRunIds: linkedRunIds,
          cardChecklists,
          skipAutoAzurePush: true,
        });

        if (syncedCard && pendingScreenFiles.length > 0) {
          for (const file of pendingScreenFiles) {
            try {
              await uploadBoardCardAttachment(syncedCard.id, file);
            } catch {
              // continua enviando os demais arquivos
            }
          }
          setPendingScreenFiles([]);
        }

        let pushedAzureId: number | null = null;
        let pushedAzureUrl: string | null = null;

        if (syncedCard && azureCanPush) {
          if (
            isCreatingCard &&
            pushToAzureOnCreate &&
            syncedCard.azure_work_item_id == null
          ) {
            try {
              const pushRes = await pushBoardCardToAzureDevOps(syncedCard.id);
              if (pushRes.azure_work_item_id) {
                pushedAzureId = pushRes.azure_work_item_id;
                pushedAzureUrl = pushRes.azure_work_item_url ?? null;
                azureSyncMsg = `Verificação salva e card #${syncedCard.code} lançado no Azure DevOps (#${pushRes.azure_work_item_id})!`;
              }
            } catch (pushErr) {
              azureSyncError =
                pushErr instanceof Error
                  ? pushErr.message
                  : "Erro ao lançar no Azure DevOps.";
            }
          } else if (syncedCard.azure_work_item_id != null) {
            try {
              await pushBoardCardToAzureDevOps(syncedCard.id);
              azureSyncMsg = `Verificação salva e card #${syncedCard.code} atualizado no Azure DevOps (#${syncedCard.azure_work_item_id})!`;
            } catch (pushErr) {
              azureSyncError =
                pushErr instanceof Error
                  ? pushErr.message
                  : "Erro ao atualizar no Azure DevOps.";
            }
          }
        }

        // Notifica/prepara post no Microsoft Teams APENAS quando cria um card novo (isolado para nunca afetar DevOps)
        if (isCreatingCard && syncedCard) {
          const isBug =
            syncedCard.work_item_type === "bug" ||
            syncedCard.parent_card_id != null ||
            syncedCard.azure_parent_work_item_id != null;
          const shouldNotifyTeams = Boolean(
            teamsConfig?.enabled &&
              (isBug
                ? teamsConfig.notify_on_bug_create
                : teamsConfig.notify_on_card_create)
          );
          if (shouldNotifyTeams && teamsConfig?.delivery_mode === "desktop") {
            const draft = buildTeamsPostDraft({
              card: {
                ...syncedCard,
                azure_work_item_id:
                  pushedAzureId ?? syncedCard.azure_work_item_id,
                azure_work_item_url:
                  pushedAzureUrl ?? syncedCard.azure_work_item_url,
              },
              azureConfig,
              appBaseUrl: teamsConfig.app_base_url,
              channelLink: teamsConfig.channel_link,
            });
            setTeamsPostDraft(draft);
            azureSyncMsg = azureSyncMsg
              ? `${azureSyncMsg} Post do Teams copiado.`
              : `Verificação salva e card #${syncedCard.code} criado! Post do Teams copiado.`;
          } else if (
            !teamsConfig ||
            (shouldNotifyTeams &&
              (teamsConfig.delivery_mode === "webhook" ||
                teamsConfig.delivery_mode === "email"))
          ) {
            try {
              const teamsRes = await notifyTeamsCardCreated(syncedCard.id);
              if (teamsRes.sent) {
                azureSyncMsg = azureSyncMsg
                  ? `${azureSyncMsg.replace(/!$/, "")} e postado no Teams!`
                  : `Verificação salva, card #${syncedCard.code} criado e postado no Teams!`;
              }
            } catch (tErr) {
              teamsError =
                tErr instanceof Error
                  ? tErr.message
                  : "Erro ao postar no Microsoft Teams.";
            }
          }
        }
      } catch (syncErr) {
        boardSyncError =
          syncErr instanceof Error
            ? syncErr.message
            : "Erro ao sincronizar no Board.";
      }

      patchScreenReview(saved);
      const [hist] = await Promise.all([
        fetchScreenReviewHistory(saved.id),
        loadScreenBoard(),
      ]);
      screenHistoryCache.set(saved.id, {
        updatedAt: saved.updated_at,
        items: hist,
      });
      setHistory(hist);

      if (boardSyncError) {
        notify(
          `Verificação salva, mas não foi possível sincronizar no Board: ${boardSyncError}`,
          "error"
        );
      } else if (azureSyncError) {
        notify(
          `Salvo no Board local, mas houve erro no Azure DevOps: ${azureSyncError}`,
          "error"
        );
      } else if (azureSyncMsg) {
        notify(azureSyncMsg);
      } else {
        notify(
          `Verificação de "${screenMeta.label}" salva e sincronizada no Board!`
        );
      }

      if (teamsError) {
        notify(
          `Card criado, mas erro ao notificar o Teams: ${teamsError}`,
          "error"
        );
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar verificação.",
        "error"
      );
    } finally {
      setSavingReview(false);
    }
  };

  const handlePushLinkedCardToAzure = async () => {
    if (!linkedReviewCard || linkedReviewCard.azure_work_item_id != null) return;
    setPushingToAzure(true);
    try {
      const res = await pushBoardCardToAzureDevOps(linkedReviewCard.id, true);
      await loadScreenBoard();
      if (res.azure_work_item_id) {
        notify(
          `Card #${linkedReviewCard.code} lançado no Azure DevOps (#${res.azure_work_item_id})!`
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

  const handleAttachScreenFiles = async (files: File[]) => {
    if (files.length === 0) return;
    if (!linkedReviewCard || reviewExpired) {
      setPendingScreenFiles((prev) => [...prev, ...files]);
      notify(
        files.length === 1
          ? `Arquivo "${files[0].name}" pronto para envio ao salvar.`
          : `${files.length} arquivo(s) adicionados para envio ao salvar.`,
        "info"
      );
      return;
    }

    setUploadingScreenFiles(true);
    let okCount = 0;
    try {
      for (const file of files) {
        try {
          await uploadBoardCardAttachment(linkedReviewCard.id, file);
          okCount++;
        } catch (err) {
          notify(
            err instanceof Error
              ? err.message
              : `Erro ao enviar "${file.name}".`,
            "error"
          );
        }
      }
      if (okCount > 0) {
        await loadScreenBoard();
        if (linkedReviewCard.azure_work_item_id != null && azureCanPush) {
          try {
            await pushBoardCardToAzureDevOps(
              linkedReviewCard.id,
              false,
              "attachments_only"
            );
            notify(
              okCount === 1
                ? `Documento anexado e enviado para o DevOps #${linkedReviewCard.azure_work_item_id}!`
                : `${okCount} documentos anexados e enviados para o DevOps #${linkedReviewCard.azure_work_item_id}!`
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
            okCount === 1
              ? "Documento anexado ao card!"
              : `${okCount} documentos anexados ao card!`
          );
        }
      }
    } finally {
      setUploadingScreenFiles(false);
    }
  };

  const handleDeleteScreenAtt = async (att: QaBoardCardAttachment) => {
    try {
      await deleteBoardCardAttachment(att);
      await loadScreenBoard();
      notify("Anexo removido.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover anexo.",
        "error"
      );
    }
  };

  const isPinned = pinnedKeys.includes(screenKey);
  const devMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of developers) map.set(d.id, d.name);
    return map;
  }, [developers]);

  if (!authLoading && currentUser && !isScreenAllowed(screenKey)) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center p-6">
        <div className="w-full rounded-3xl border bg-[var(--gmax-surface)] p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-[var(--gmax-text)]">
            Sem permissão
          </h1>
          <p className="mt-2 text-sm text-[var(--gmax-text-muted)]">
            Esta tela não está contratada no módulo da sua conta. Solicite a liberação ao administrador em{" "}
            <strong className="text-[var(--gmax-text)]">Users</strong>.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[var(--gmax-blue)] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)]"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Cabeçalho da Tela */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs"
      >
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <ErpIcon name={screenMeta.icon} className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-[var(--gmax-text-muted)]">
              {screenMeta.breadcrumb.join(" › ")}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-extrabold text-[var(--gmax-text)] sm:text-2xl">
                {screenMeta.label}
              </h1>
              {activeProgression ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold"
                  style={{
                    borderColor: `${activeProgression.color}40`,
                    backgroundColor: `${activeProgression.color}15`,
                    color: activeProgression.color,
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeProgression.color }}
                  />
                  <span>{activeProgression.name}</span>
                </span>
              ) : (
                <span
                  className={cn(
                    "rounded-full border px-3 py-0.5 text-xs font-semibold",
                    QA_STATUS_META[status].badgeClass
                  )}
                >
                  {QA_STATUS_META[status].label}
                </span>
              )}
            </div>

            {/* Checklists da tela direto no cabeçalho (abrem em modal) */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {screenRuns.length > 0 ? (
                <>
                  {screenRuns.map((run) => {
                    const prog = getRunAnswerProgress(run);
                    const done =
                      run.status === "concluido" ||
                      (prog.total > 0 && prog.done >= prog.total);
                    return (
                      <button
                        key={run.id}
                        type="button"
                        onClick={() => {
                          setActiveRunId(run.id);
                          setChecklistModalOpen(true);
                        }}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
                          done
                            ? "border-emerald-300/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950"
                            : "border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
                        )}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        <span>{run.title}</span>
                        <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10.5px] font-bold text-[var(--gmax-text)] dark:bg-black/30 dark:text-white">
                          {done ? "Concluído" : `${prog.done}/${prog.total}`}
                        </span>
                      </button>
                    );
                  })}
                  {screenRuns.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRunId(null);
                        setChecklistModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                    >
                      Ver todos ({screenRuns.length})
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveRunId(null);
                    setChecklistModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-dashed bg-[var(--gmax-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)] hover:text-[var(--gmax-blue)]"
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  <span>Checklists (0)</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 lg:w-auto">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial">
            <CustomSelect
              value={selectedProgressionId}
              onChange={(val) => void handleProgressionChange(val)}
              options={progressionSelectOptions}
              placeholder="Progressão da tela..."
              disabled={savingProgression}
              className="min-w-0 flex-1 sm:min-w-[205px] sm:flex-none"
              menuMinWidth={250}
            />
            <button
              type="button"
              onClick={() => setStatusManagerOpen(true)}
              className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)] hover:text-[var(--gmax-blue)]"
              title="Criar ou gerenciar status de progressão"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>

          <Link
            href={`/boards?screen=${encodeURIComponent(screenKey)}`}
            className="inline-flex items-center gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2.5 text-sm font-semibold text-[var(--gmax-text)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
          >
            <SquareKanban className="h-4 w-4 text-[var(--gmax-blue)]" />
            <span>Bugs no Board</span>
          </Link>

          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => togglePin(screenKey)}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors",
              isPinned
                ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-950"
                : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-amber-400/70 hover:bg-amber-50/50 hover:text-[var(--gmax-text)] dark:hover:bg-amber-950/30"
            )}
          >
            <Star
              className={cn("h-4 w-4", isPinned && "fill-amber-400")}
            />
            <span>{isPinned ? "Nos Atalhos" : "Fixar Atalho"}</span>
          </motion.button>
        </div>
      </motion.div>

      {/* Verificação QA & Card do Board Integrado */}
      <form
        onSubmit={handleSaveReview}
        className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[var(--gmax-text)]">
                  Status de Verificação &amp; Card no Board
                </h2>
                {!reviewExpired && linkedReviewCard && (
                  <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--gmax-blue)]">
                    #{linkedReviewCard.code}
                  </span>
                )}
                {!reviewExpired &&
                  linkedReviewCard?.azure_work_item_id != null && (
                    <a
                      href={linkedReviewCard.azure_work_item_url || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                    >
                      <span>
                        DevOps #{linkedReviewCard.azure_work_item_id}
                      </span>
                      {linkedReviewCard.azure_state && (
                        <span>• {linkedReviewCard.azure_state}</span>
                      )}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
              </div>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                Mesma experiência completa do Board: preencha ambiente, checklists, prints, colunas e lance direto no Azure DevOps.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {existingReview?.verified_at && !reviewExpired && (
              <span className="hidden text-xs text-[var(--gmax-text-muted)] xl:inline">
                Última verificação: {formatDateTimeBr(existingReview.verified_at)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setRetentionModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-bg)] px-3 py-2 text-xs font-semibold text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
              title="Configurar prazo para arquivamento automático no Histórico Geral"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Prazo: {describeScreenRetention(retentionSettings)}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerEditingCardId(null);
                setDrawerBugParentCard(null);
                setCardDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs font-semibold text-[var(--gmax-text)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
              title="Abrir modal para criar um novo bug ou card avulso vinculado a esta tela"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
              <span>Novo Card Avulso</span>
            </button>
            {!reviewExpired && linkedReviewCard && !linkedReviewCard.parent_card_id && (
              <button
                type="button"
                onClick={() => {
                  setDrawerEditingCardId(null);
                  setDrawerBugParentCard(linkedReviewCard);
                  setCardDrawerOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/80 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                title="Lançar Bug filho vinculado a este card no Board e no DevOps"
              >
                <Bug className="h-3.5 w-3.5" />
                <span>Lançar Bug</span>
              </button>
            )}
            <Link
              href="/desenvolvedores"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--gmax-blue)] transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Cadastrar Dev</span>
            </Link>
          </div>
        </div>

        {reviewExpired && hasActiveScreenCardData(existingReview) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Registro anterior (
                {formatDateTimeBr(
                  existingReview?.verified_at || existingReview?.updated_at
                )}
                ) foi arquivado após{" "}
                <strong>{describeScreenRetention(retentionSettings)}</strong> e
                está no <strong>Histórico Geral</strong>.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/historico?screen=${encodeURIComponent(screenKey)}`}
                className="font-bold text-[var(--gmax-blue)] hover:underline"
              >
                Ver no Histórico Geral →
              </Link>
              <button
                type="button"
                onClick={() => setRetentionModalOpen(true)}
                className="rounded-lg border border-amber-300 bg-white/80 px-2 py-0.5 font-semibold text-amber-800 hover:bg-white dark:border-amber-700 dark:bg-black/30 dark:text-amber-200"
              >
                Configurar prazo
              </button>
            </div>
          </div>
        )}

        {/* Corpo em 2 colunas igual ao Modal do Board */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* COLUNA ESQUERDA: Título + Ambiente de Teste & Checklists + Descrição com prints */}
          <div className="flex flex-col gap-5 lg:col-span-8">
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-[13px] font-bold text-[var(--gmax-text)]">
                  Título do Bug / Alteração no Board
                </label>
                <span className="text-[11px] text-[var(--gmax-text-muted)]">
                  Opcional — se em branco, gera automaticamente pela tela + observação
                </span>
              </div>
              <input
                type="text"
                value={cardTitle}
                onChange={(e) => setCardTitle(e.target.value)}
                placeholder={`Ex: ${screenMeta.label} — Botão salvar não valida...`}
                className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-4 py-2 text-sm font-medium text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
              />
            </div>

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
              availableRunsForCard={screenRuns}
              linkedRunIds={linkedRunIds}
              onToggleRunLink={handleToggleRunLink}
            />

            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="text-[13px] font-bold text-[var(--gmax-text)]">
                  Observações / Passos para Reproduzir (cole prints com Ctrl+V)
                </label>
                <div className="flex items-center gap-2">
                  <span className="hidden rounded-lg bg-[var(--gmax-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--gmax-text-muted)] sm:inline-flex">
                    Pressione <kbd className="mx-1 font-mono font-bold">Ctrl+V</kbd>{" "}
                    para colar prints
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []).filter(
                        (f) => f.type.startsWith("image/")
                      );
                      if (picked.length > 0) {
                        descEditorRef.current?.insertPastedFiles(picked);
                      }
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--gmax-blue)] transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Anexar print</span>
                  </button>
                </div>
              </div>

              <RichDescriptionEditor
                ref={descEditorRef}
                value={notes}
                onChange={setNotes}
                onOpenLightbox={setLightboxUrl}
                onUploadingChange={setUploadingInline}
                placeholder="Descreva o que foi testado, bugs encontrados ou cole prints direto aqui com Ctrl+V ou arrastando..."
                className="min-h-[280px] flex-1 sm:min-h-[340px]"
              />
            </div>

            {/* Anexos & Documentos (PDF, Docs, Imagens) */}
            <div className="space-y-2.5 rounded-2xl border border-[var(--gmax-border)] bg-[var(--gmax-bg)]/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--gmax-text)]">
                  <Paperclip className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>
                    Anexos &amp; Documentos (
                    {(!reviewExpired ? linkedReviewCard?.attachments?.length ?? 0 : 0) +
                      pendingScreenFiles.length}
                    )
                  </span>
                </div>
                <div>
                  <input
                    ref={screenDocInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.log,.json,.xml,.zip,.rar,.7z,application/pdf,image/*,video/*"
                    className="hidden"
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []);
                      if (picked.length > 0) void handleAttachScreenFiles(picked);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingScreenFiles}
                    onClick={() => screenDocInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gmax-blue)]/35 bg-[var(--gmax-blue-soft)] px-3 py-1.5 text-xs font-bold text-[var(--gmax-blue)] transition-colors hover:bg-[var(--gmax-blue)] hover:text-white disabled:opacity-60"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {uploadingScreenFiles
                        ? "Enviando..."
                        : "Anexar PDF / Arquivo"}
                    </span>
                  </button>
                </div>
              </div>

              {(pendingScreenFiles.length > 0 ||
                (!reviewExpired && (linkedReviewCard?.attachments?.length ?? 0) > 0)) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {pendingScreenFiles.map((f, idx) => (
                    <div
                      key={`pending-${f.name}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--gmax-blue)]/40 bg-[var(--gmax-surface)] px-3 py-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-[var(--gmax-text)]">
                        <FileText className="h-4 w-4 shrink-0 text-[var(--gmax-blue)]" />
                        <span className="truncate">{f.name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingScreenFiles((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="rounded p-1 text-[var(--gmax-text-muted)] hover:text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {!reviewExpired &&
                    (linkedReviewCard?.attachments ?? []).map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs"
                      >
                        <span className="flex min-w-0 items-center gap-2 font-semibold text-[var(--gmax-text)]">
                          <FileText className="h-4 w-4 shrink-0 text-[var(--gmax-blue)]" />
                          <span className="truncate" title={att.file_name}>
                            {att.file_name}
                          </span>
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          <a
                            href={att.public_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded p-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-blue)]"
                            title="Abrir anexo"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <a
                            href={att.public_url}
                            download={att.file_name}
                            className="rounded p-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-blue)]"
                            title="Baixar anexo"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleDeleteScreenAtt(att)}
                            className="rounded p-1 text-[var(--gmax-text-muted)] hover:text-rose-600"
                            title="Remover anexo"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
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
                <span>Coluna no Board (Etapa)</span>
              </label>
              <CustomSelect
                value={columnId}
                onChange={(val) => {
                  setColumnId(val);
                  setColumnManuallyPicked(true);
                }}
                options={boardColumnOptions}
                placeholder="Selecionar coluna..."
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                <span>Status do Card</span>
              </label>
              <CustomSelect
                value={status}
                onChange={(val) => {
                  const next = val as QaScreenStatus;
                  setStatus(next);
                  const nextChanged =
                    next === "com_alteracao" ? true : hasChanges;
                  if (next === "com_alteracao") setHasChanges(true);
                  if (!typeManuallyPicked) {
                    setWorkItemType(suggestTypeForStatus(next, nextChanged));
                  }
                  if (!columnManuallyPicked && boardColumns.length > 0) {
                    setColumnId(
                      resolveTargetColumnForStatus(boardColumns, next).id
                    );
                  }
                }}
                options={statusSelectOptions}
                placeholder="Selecionar status..."
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                <Layers className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                <span>Tipo</span>
              </label>
              <CustomSelect
                value={workItemType}
                onChange={(val) => {
                  setWorkItemType(val as QaBoardWorkItemType);
                  setTypeManuallyPicked(true);
                }}
                options={workItemTypeOptions}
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
                options={devSelectOptions}
                placeholder="Selecionar desenvolvedor..."
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--gmax-text)]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>QA Responsável (DevOps)</span>
              </label>
              <CustomSelect
                searchable
                value={qaSelectValue}
                onChange={(encoded) => {
                  qaManuallyChangedRef.current = true;
                  if (!encoded) {
                    setQaResponsibleName("");
                    setQaResponsibleEmail("");
                    return;
                  }
                  const idx = encoded.indexOf("|||");
                  if (idx === -1) {
                    setQaResponsibleEmail("");
                    setQaResponsibleName(encoded.trim());
                  } else {
                    setQaResponsibleEmail(encoded.slice(0, idx).trim());
                    setQaResponsibleName(encoded.slice(idx + 3).trim());
                  }
                }}
                options={qaSelectOptions}
                placeholder="Selecionar QA responsável..."
              />
            </div>

            <div>
              <button
                type="button"
                onClick={() => {
                  setHasChanges((prev) => {
                    const next = !prev;
                    const nextStatus = next
                      ? "com_alteracao"
                      : status === "com_alteracao"
                      ? "pendente"
                      : status;
                    setStatus(nextStatus);
                    if (!typeManuallyPicked) {
                      setWorkItemType(suggestTypeForStatus(nextStatus, next));
                    }
                    if (!columnManuallyPicked && boardColumns.length > 0) {
                      setColumnId(
                        resolveTargetColumnForStatus(boardColumns, nextStatus)
                          .id
                      );
                    }
                    return next;
                  });
                }}
                className={cn(
                  "flex min-h-[42px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors",
                  hasChanges
                    ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100/80 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-950"
                    : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/60 hover:text-[var(--gmax-text)]"
                )}
              >
                <span className="flex items-center gap-2">
                  <GitCommitHorizontal className="h-4 w-4" />
                  <span>Teve alterações?</span>
                </span>

                <span className="flex items-center gap-2">
                  <span className="text-xs font-bold">
                    {hasChanges ? "SIM" : "NÃO"}
                  </span>
                  <span
                    className={cn(
                      "relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors",
                      hasChanges ? "bg-amber-500" : "bg-[var(--gmax-border)]"
                    )}
                  >
                    <motion.span
                      layout
                      transition={{ type: "spring", stiffness: 500, damping: 32 }}
                      className={cn(
                        "h-5 w-5 rounded-full bg-white shadow-xs",
                        hasChanges ? "ml-auto" : "mr-auto"
                      )}
                    />
                  </span>
                </span>
              </button>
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

            <QaEnvironmentSummaryCard
              screenTypes={screenTypes}
              browsers={browsers}
              testedSystem={testedSystem}
              checklistsCount={cardChecklists.length}
              className="mt-auto"
            />
          </div>
        </div>

        {/* Rodapé do Formulário com Controle Azure DevOps */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {(!linkedReviewCard || reviewExpired) && azureCanPush && (
              <button
                type="button"
                onClick={() => setPushToAzureOnCreate((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors",
                  pushToAzureOnCreate
                    ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)]"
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

            {!reviewExpired &&
              linkedReviewCard?.azure_work_item_id != null &&
              azureCanPush && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <UploadCloud className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Sincroniza alterações automaticamente no DevOps #
                    {linkedReviewCard.azure_work_item_id}
                  </span>
                </span>
              )}

            {!reviewExpired &&
              linkedReviewCard &&
              linkedReviewCard.azure_work_item_id == null &&
              azureCanPush && (
                <button
                  type="button"
                  disabled={pushingToAzure || savingReview}
                  onClick={() => void handlePushLinkedCardToAzure()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white disabled:opacity-60 dark:text-emerald-300"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>
                    {pushingToAzure ? "Enviando..." : "Lançar no DevOps"}
                  </span>
                </button>
              )}

            {!azureCanPush && (
              <span className="text-xs text-[var(--gmax-text-muted)]">
                As alterações salvas sincronizam automaticamente no Board de QA &amp; Bugs.
              </span>
            )}
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={savingReview || uploadingInline || pushingToAzure}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
          >
            <Save className="h-4.5 w-4.5" />
            <span>
              {uploadingInline
                ? "Enviando imagem..."
                : savingReview
                ? "Salvando..."
                : "Salvar Verificação & Card"}
            </span>
          </motion.button>
        </div>
      </form>

      {/* Cards no Board desta Tela (incluindo Azure DevOps) */}
      <section className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setScreenCardsOpen((v) => !v)}
            className="group flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
              <Kanban className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--gmax-text)] transition-colors group-hover:text-[var(--gmax-blue)]">
                Cards no Board desta Tela ({screenCards.length})
              </h3>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                Clique em qualquer card para visualizar anexos/imagens, editar no formato completo do Board ou adicionar novos cards.
              </p>
            </div>
            <ChevronDown
              className={cn(
                "ml-1 h-4.5 w-4.5 text-[var(--gmax-text-muted)] transition-transform",
                screenCardsOpen && "rotate-180"
              )}
            />
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerEditingCardId(null);
              setCardDrawerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[var(--gmax-blue-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Novo Card no Board</span>
          </button>
        </div>

        <AnimatedCollapse open={screenCardsOpen}>
          <div className="mt-4">
            {screenCards.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-[var(--gmax-bg)]/50 px-4 py-6 text-center text-xs text-[var(--gmax-text-muted)]">
                Nenhum card no Board vinculado a esta tela ainda. Salve a verificação acima ou clique em &ldquo;Novo Card no Board&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {screenCards.map((sc) => {
                  const col = boardColumnMap.get(sc.column_id);
                  const typeMeta = BOARD_TYPE_META[sc.work_item_type];
                  const devName = sc.developer_id
                    ? devMap.get(sc.developer_id)
                    : null;
                  return (
                    <div
                      key={sc.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setDrawerEditingCardId(sc.id);
                        setCardDrawerOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setDrawerEditingCardId(sc.id);
                          setCardDrawerOpen(true);
                        }
                      }}
                      className="group flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl border bg-[var(--gmax-bg)]/50 p-3.5 transition-all hover:-translate-y-0.5 hover:border-[var(--gmax-blue)]/65 hover:bg-[var(--gmax-surface)] hover:shadow-sm"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "rounded-md border px-2 py-0.5 text-[10px] font-bold",
                                typeMeta.badgeClass
                              )}
                            >
                              {typeMeta.label}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                              #{sc.code}
                            </span>
                            {sc.azure_work_item_id != null && (
                              <span className="rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                                DevOps #{sc.azure_work_item_id}
                              </span>
                            )}
                          </div>
                          {col && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border bg-[var(--gmax-surface)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-text)]">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: col.color }}
                              />
                              <span className="max-w-[110px] truncate">
                                {col.title}
                              </span>
                            </span>
                          )}
                        </div>

                        <div className="line-clamp-2 text-xs font-semibold text-[var(--gmax-text)] group-hover:text-[var(--gmax-blue)]">
                          {sc.title}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-[var(--gmax-border)]/60 pt-2 text-[11px] text-[var(--gmax-text-muted)]">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate">{devName || "Sem Dev"}</span>
                          {sc.qa_responsible_name && (
                            <span className="truncate font-semibold text-emerald-700 dark:text-emerald-300">
                              • QA: {sc.qa_responsible_name.split(" ")[0]}
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {!sc.parent_card_id && !sc.azure_parent_work_item_id && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDrawerEditingCardId(null);
                                setDrawerBugParentCard(sc);
                                setCardDrawerOpen(true);
                              }}
                              className="inline-flex items-center gap-0.5 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-600 hover:text-white dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                              title="Lançar Bug neste card"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              <span>Bug</span>
                            </button>
                          )}
                          <span>{formatShortDateBr(sc.occurred_at || sc.created_at)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </AnimatedCollapse>
      </section>

      {/* Histórico de Verificações recolhível */}
      {history.length > 0 && (
        <section className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="group flex w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-2.5">
              <History className="h-4.5 w-4.5 text-[var(--gmax-blue)]" />
              <h3 className="text-base font-bold text-[var(--gmax-text)] transition-colors group-hover:text-[var(--gmax-blue)]">
                Histórico de Verificações ({history.length})
              </h3>
            </div>
            <ChevronDown
              className={cn(
                "h-4.5 w-4.5 text-[var(--gmax-text-muted)] transition-all duration-150 group-hover:text-[var(--gmax-blue)]",
                historyOpen && "rotate-180"
              )}
            />
          </button>

          <AnimatedCollapse open={historyOpen}>
            <div className="mt-4 space-y-2.5">
              {history.map((h) => {
                const cleanNotes = stripDescriptionImages(h.notes);
                const hImages = extractDescriptionImages(h.notes);
                return (
                  <div
                    key={h.id}
                    className="space-y-2 rounded-xl border bg-[var(--gmax-bg)]/50 px-4 py-3 text-sm transition-colors hover:border-[var(--gmax-blue)]/45 hover:bg-[var(--gmax-surface)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                            QA_STATUS_META[h.status]?.badgeClass
                          )}
                        >
                          {QA_STATUS_META[h.status]?.label ?? h.status}
                        </span>
                        {h.has_changes && (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            Alteração
                          </span>
                        )}
                        {h.developer_id && (
                          <span className="font-semibold text-[var(--gmax-text)]">
                            Dev: {devMap.get(h.developer_id) ?? "—"}
                          </span>
                        )}
                        {cleanNotes && (
                          <span className="text-xs text-[var(--gmax-text-muted)]">
                            — {cleanNotes}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[var(--gmax-text-muted)]">
                        {formatDateTimeBr(h.created_at)}
                      </span>
                    </div>

                    {hImages.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {hImages.map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setLightboxUrl(url)}
                            className="overflow-hidden rounded-lg border bg-[var(--gmax-surface)] transition-all hover:scale-[1.03] hover:border-[var(--gmax-blue)]"
                            title="Ampliar print"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Print ${idx + 1}`}
                              loading="lazy"
                              className="h-12 w-16 object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </AnimatedCollapse>
        </section>
      )}

      {/* Modal de Checklists da Tela */}
      <AnimatePresence>
        {checklistModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onMouseDown={(e) => {
              checklistBackdropMouseDownRef.current =
                e.target === e.currentTarget &&
                e.button === 0 &&
                !e.ctrlKey &&
                !e.metaKey;
            }}
            onClick={(e) => {
              if (
                checklistBackdropMouseDownRef.current &&
                e.target === e.currentTarget &&
                !e.ctrlKey &&
                !e.metaKey
              ) {
                setChecklistModalOpen(false);
              }
              checklistBackdropMouseDownRef.current = false;
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 sm:p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                    <ClipboardCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-[var(--gmax-text)] sm:text-lg">
                      Checklists — {screenMeta.label}
                    </h2>
                    <p className="text-xs text-[var(--gmax-text-muted)]">
                      {screenRuns.length > 0
                        ? `${screenRuns.length} checklist(s) vinculado(s) a esta tela`
                        : "Nenhum checklist vinculado ainda"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setChecklistModalOpen(false)}
                  className="rounded-xl p-2 text-[var(--gmax-text-muted)] transition-colors hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                  title="Fechar modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {screenRuns.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 border-b bg-[var(--gmax-bg)]/50 px-6 py-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveRunId(null)}
                    className={cn(
                      "rounded-lg px-3 py-1 text-xs font-semibold transition-colors",
                      activeRunId === null
                        ? "bg-[var(--gmax-blue)] text-white"
                        : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                    )}
                  >
                    Todos ({screenRuns.length})
                  </button>
                  {screenRuns.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setActiveRunId(r.id)}
                      className={cn(
                        "rounded-lg px-3 py-1 text-xs font-semibold transition-colors",
                        activeRunId === r.id
                          ? "bg-[var(--gmax-blue)] text-white"
                          : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                      )}
                    >
                      {r.title}
                    </button>
                  ))}
                </div>
              )}

              <div className="qa-scroll flex-1 space-y-4 overflow-y-auto p-5">
                {screenRuns.length === 0 ? (
                  <div className="rounded-2xl border border-dashed bg-[var(--gmax-bg)]/50 p-8 text-center">
                    <ClipboardList className="mx-auto mb-2.5 h-8 w-8 text-[var(--gmax-text-muted)]" />
                    <p className="text-sm font-semibold text-[var(--gmax-text)]">
                      Nenhum checklist vinculado a esta tela ainda
                    </p>
                    <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
                      Crie ou lance um modelo na aba Checklists para executá-lo por aqui.
                    </p>
                    <Link
                      href="/checklists"
                      onClick={() => setChecklistModalOpen(false)}
                      className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--gmax-blue-hover)]"
                    >
                      Ir para Checklists
                    </Link>
                  </div>
                ) : (
                  visibleModalRuns.map((run) => (
                    <ScreenChecklistRunCard key={run.id} run={run} />
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-6"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Evidência ampliada"
            className="max-h-[88vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}

      <ProgressionStatusManagerModal
        open={statusManagerOpen}
        onClose={() => setStatusManagerOpen(false)}
      />

      <RetentionConfigModal
        open={retentionModalOpen}
        onClose={() => setRetentionModalOpen(false)}
      />

      <BoardCardDrawer
        open={cardDrawerOpen}
        card={drawerEditingCard}
        columns={boardColumns}
        defaultColumnId={columnId || boardColumns[0]?.id || ""}
        defaultScreenKey={screenKey}
        parentCardForBug={drawerBugParentCard}
        allCards={screenCards}
        azureConfig={azureConfig}
        teamsConfig={teamsConfig}
        onClose={() => {
          setCardDrawerOpen(false);
          setDrawerEditingCardId(null);
          setDrawerBugParentCard(null);
        }}
        onSaved={async () => {
          hydratedCardMarkerRef.current = "";
          await loadScreenBoard();
        }}
        onSwitchToCard={(target) => {
          setDrawerBugParentCard(null);
          setDrawerEditingCardId(target.id);
        }}
        onStartLaunchBug={(parent) => {
          setDrawerEditingCardId(null);
          setDrawerBugParentCard(parent);
        }}
        onOpenTeamsDesktopPost={setTeamsPostDraft}
      />

      <TeamsDesktopPostModal
        post={teamsPostDraft}
        channelName={teamsConfig?.channel_name || "Cards"}
        onClose={() => setTeamsPostDraft(null)}
      />
    </div>
  );
}

export default function ScreenWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl rounded-2xl border bg-[var(--gmax-surface)] p-10 text-center text-sm text-[var(--gmax-text-muted)]">
          Carregando tela de QA...
        </div>
      }
    >
      <ScreenWorkspaceInner />
    </Suspense>
  );
}
