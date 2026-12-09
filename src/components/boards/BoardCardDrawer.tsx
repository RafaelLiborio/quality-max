"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AppWindow,
  Calendar,
  Check,
  ChevronDown,
  Chrome,
  CircleDot,
  ClipboardCheck,
  ClipboardList,
  Columns3,
  Compass,
  Cpu,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  Film,
  Flame,
  Globe,
  Hash,
  History,
  Laptop,
  Layers,
  ListChecks,
  Maximize2,
  Monitor,
  MonitorSmartphone,
  Paperclip,
  Plus,
  Save,
  Send,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Tv,
  UploadCloud,
  User,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { CustomDateTimePicker } from "@/components/ui/CustomDateTimePicker";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import {
  RichDescriptionEditor,
  type RichDescriptionHandle,
} from "@/components/boards/RichDescriptionEditor";
import {
  addBoardCardHistoryNote,
  createBoardCard,
  deleteBoardCard,
  deleteBoardCardAttachment,
  pushBoardCardToAzureDevOps,
  updateBoardCard,
} from "@/lib/board-api";
import {
  QA_BROWSER_PRESETS,
  QA_SCREEN_TYPE_PRESETS,
  checklistRunToCardSnapshot,
  checklistTemplateToCardSnapshot,
  syncQaAutoBlockIntoDescription,
} from "@/lib/board-card-template";
import { upsertScreenProgression } from "@/lib/qa-api";
import { hasInlineDataImageHtml } from "@/lib/clipboard-html";
import { detectScreenForCard } from "@/lib/screen-matcher";
import {
  BOARD_TYPE_META,
  type QaAzureDevOpsSettingsPublic,
  type QaBoardCard,
  type QaBoardCardAttachment,
  type QaBoardColumn,
  type QaBoardWorkItemType,
  type QaCardChecklistSnapshot,
} from "@/lib/types";
import { cn, formatDateTimeBr, formatShortDateBr } from "@/lib/utils";

interface BoardCardDrawerProps {
  open: boolean;
  card: QaBoardCard | null;
  columns: QaBoardColumn[];
  defaultColumnId: string;
  defaultScreenKey?: string;
  azureConfig?: QaAzureDevOpsSettingsPublic | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function toLocalDateTimeInput(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function getScreenTypeIcon(label: string) {
  const n = label.toLowerCase();
  if (n.includes("pc") || n.includes("desktop") || n.includes("computador")) {
    return Monitor;
  }
  if (n.includes("celular") || n.includes("mobile") || n.includes("phone")) {
    return Smartphone;
  }
  if (n.includes("tablet") || n.includes("ipad")) {
    return Tablet;
  }
  if (n.includes("telev") || n.includes("tv")) {
    return Tv;
  }
  return Laptop;
}

function getBrowserIcon(label: string) {
  const n = label.toLowerCase();
  if (n.includes("chrome")) return Chrome;
  if (n.includes("firefox")) return Flame;
  if (n.includes("safari")) return Compass;
  if (n.includes("opera")) return CircleDot;
  if (n.includes("brave")) return Shield;
  if (n.includes("app") || n.includes("mobile")) return Smartphone;
  return Globe;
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

export function BoardCardDrawer(props: BoardCardDrawerProps) {
  return (
    <AnimatePresence>
      {props.open && (
        <BoardCardDrawerContent key={props.card?.id ?? "new"} {...props} />
      )}
    </AnimatePresence>
  );
}

function BoardCardDrawerContent({
  open,
  card,
  columns,
  defaultColumnId,
  defaultScreenKey = "",
  azureConfig = null,
  onClose,
  onSaved,
}: BoardCardDrawerProps) {
  const {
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

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [workItemType, setWorkItemType] =
    useState<QaBoardWorkItemType>("bug");
  const [columnId, setColumnId] = useState("");
  const [progressionStatusId, setProgressionStatusId] = useState("");
  const [screenKey, setScreenKey] = useState("");
  const [developerId, setDeveloperId] = useState("");
  const [occurredAt, setOccurredAt] = useState(toLocalDateTimeInput());
  const [tagsText, setTagsText] = useState("");

  // Campos estruturados de QA com inscrição automática na descrição
  const [screenTypes, setScreenTypes] = useState<string[]>([]);
  const [customScreenType, setCustomScreenType] = useState("");
  const [browsers, setBrowsers] = useState<string[]>([]);
  const [customBrowser, setCustomBrowser] = useState("");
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
  const [saving, setSaving] = useState(false);
  const [historyNote, setHistoryNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const backdropMouseDownRef = useRef(false);

  const azureCanPush = Boolean(
    azureConfig?.enabled && azureConfig?.has_token
  );

  useEffect(() => {
    if (!open) return;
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
      setOccurredAt(toLocalDateTimeInput(card.occurred_at));
      setTagsText((card.tags ?? []).join(", "));
      setScreenTypes(card.screen_types ?? []);
      setBrowsers(card.browsers ?? []);
      setTestedSystem(card.tested_system ?? "");
      setLinkedRunIds(card.linked_checklist_run_ids ?? []);
      setCardChecklists(card.card_checklists ?? []);
    } else {
      const initialKey = defaultScreenKey;
      setTitle("");
      setDescription("");
      setWorkItemType("bug");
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
      setOccurredAt(toLocalDateTimeInput());
      setTagsText("");
      setScreenTypes([]);
      setBrowsers([]);
      setTestedSystem("");
      setLinkedRunIds([]);
      setCardChecklists([]);
      setPushToAzureOnCreate(
        Boolean(
          azureConfig?.enabled &&
            azureConfig?.auto_push_new_cards &&
            azureConfig?.has_token
        )
      );
    }
    setCustomScreenType("");
    setCustomBrowser("");
    setUploadingInline(false);
    setHistoryNote("");
  }, [
    open,
    card,
    defaultColumnId,
    defaultScreenKey,
    columns,
    azureConfig,
    defaultProgressionStatus,
    getScreenProgressionStatus,
  ]);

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
      if (e.key === "Escape" && !lightboxUrl) {
        onClose();
      }
    };

    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, lightboxUrl, onClose]);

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

  const handleToggleScreenType = (label: string) => {
    const next = screenTypes.includes(label)
      ? screenTypes.filter((t) => t !== label)
      : [...screenTypes, label];
    setScreenTypes(next);
    applyQaFieldsToDescription(next, browsers, testedSystem, cardChecklists);
  };

  const handleAddCustomScreenType = () => {
    const trimmed = customScreenType.trim();
    if (!trimmed) return;
    const next = screenTypes.includes(trimmed)
      ? screenTypes
      : [...screenTypes, trimmed];
    setScreenTypes(next);
    setCustomScreenType("");
    applyQaFieldsToDescription(next, browsers, testedSystem, cardChecklists);
  };

  const handleToggleBrowser = (label: string) => {
    const next = browsers.includes(label)
      ? browsers.filter((b) => b !== label)
      : [...browsers, label];
    setBrowsers(next);
    applyQaFieldsToDescription(screenTypes, next, testedSystem, cardChecklists);
  };

  const handleAddCustomBrowser = () => {
    const trimmed = customBrowser.trim();
    if (!trimmed) return;
    const next = browsers.includes(trimmed)
      ? browsers
      : [...browsers, trimmed];
    setBrowsers(next);
    setCustomBrowser("");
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

  const typeOptions: SelectOption[] = useMemo(
    () =>
      (Object.keys(BOARD_TYPE_META) as QaBoardWorkItemType[]).map((k) => ({
        value: k,
        label: BOARD_TYPE_META[k].label,
        dotColor: BOARD_TYPE_META[k].dotClass,
      })),
    []
  );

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
      notify("Informe o título do bug ou alteração.", "error");
      return null;
    }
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
        occurred_at: isoOccurred,
        due_date: null,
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
        priority: "media",
        screen_key: screenKey || null,
        screen_name: screenMeta?.label ?? "",
        module_name: screenMeta?.moduleName ?? "",
        developer_id: developerId || null,
        developer_name: devName,
        occurred_at: isoOccurred,
        due_date: null,
        tags,
        screen_types: screenTypes,
        browsers,
        tested_system: testedSystem,
        linked_checklist_run_ids: linkedRunIds,
        card_checklists: cardChecklists,
        position: 1,
      });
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

      if (!card && pushToAzureOnCreate && azureCanPush) {
        try {
          const pushRes = await pushBoardCardToAzureDevOps(savedCard.id);
          if (pushRes.azure_work_item_id) {
            notify(
              `Card criado e lançado no Azure DevOps (#${pushRes.azure_work_item_id})!`
            );
          } else {
            notify("Card criado no board!");
          }
        } catch (pushErr) {
          notify(
            `Card salvo aqui, mas houve erro ao lançar no DevOps: ${
              pushErr instanceof Error ? pushErr.message : "Erro"
            }`,
            "error"
          );
        }
      } else if (
        card &&
        card.azure_origin === "qualitymax" &&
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
        notify(
          card ? `Card #${card.code} atualizado!` : "Card criado no board!"
        );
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
      await onSaved();
      notify("Imagem removida.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover imagem.",
        "error"
      );
    }
  };

  const handleAddHistoryNote = async () => {
    if (!card || !historyNote.trim()) return;
    setAddingNote(true);
    try {
      await addBoardCardHistoryNote({
        card_id: card.id,
        summary: historyNote,
        developer_id: developerId || null,
      });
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

  const allScreenTypeChoices = useMemo(
    () => Array.from(new Set([...QA_SCREEN_TYPE_PRESETS, ...screenTypes])),
    [screenTypes]
  );

  const allBrowserChoices = useMemo(
    () => Array.from(new Set([...QA_BROWSER_PRESETS, ...browsers])),
    [browsers]
  );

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
          onClose();
        }
        backdropMouseDownRef.current = false;
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 sm:p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[95vh] w-[96vw] max-w-[1380px] flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
      >
        {/* Header do Modal */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4">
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
                    : "Novo Card / Bug no Board"}
                </h2>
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
                  : "Preencha ambiente, checklist e cole prints diretamente na descrição com Ctrl+V"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
                title="Excluir card"
                className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
              >
                <Trash2 className="h-4.5 w-4.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Corpo em 2 colunas */}
        <form
          id="board-card-form"
          onSubmit={handleSubmit}
          className="qa-scroll flex-1 overflow-y-auto p-6"
        >
          {card?.azure_origin === "azure" && (
            <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-200">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                Este card veio do <strong>Azure DevOps</strong>. Alterações ou exclusões aqui permanecem apenas no Quality Max e{" "}
                <strong>nunca modificam ou apagam</strong> o item original no DevOps.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
            {/* COLUNA ESQUERDA: Título + Ambiente & Checklists QA + Descrição */}
            <div className="flex flex-col gap-5 lg:col-span-8">
              <div>
                <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                  Título do Bug / Alteração{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Botão salvar não valida placa no cadastro de veículos"
                  className="min-h-[44px] w-full rounded-xl border bg-[var(--gmax-bg)] px-4 py-2.5 text-sm font-medium text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                />
              </div>

              {/* Painel Estruturado: Tipos de Tela, Navegador, Sistema Testado & Checklists (auto-inscrição) */}
              <div className="rounded-2xl border border-[var(--gmax-border)] bg-[var(--gmax-bg)]/55 p-4 sm:p-5">
                <button
                  type="button"
                  onClick={() => setQaPanelOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-3 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                      <SlidersHorizontal className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold tracking-wide text-[var(--gmax-text)] uppercase">
                          Ambiente de Teste &amp; Checklists
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-blue)]">
                          <Sparkles className="h-3 w-3" />
                          <span>Auto-preenche acima da descrição</span>
                        </span>
                        {screenTypes.length +
                          browsers.length +
                          (testedSystem.trim() ? 1 : 0) +
                          cardChecklists.length >
                          0 && (
                          <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                            {screenTypes.length +
                              browsers.length +
                              (testedSystem.trim() ? 1 : 0) +
                              cardChecklists.length}{" "}
                            ativo(s)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-[var(--gmax-text-muted)] transition-transform",
                      qaPanelOpen && "rotate-180"
                    )}
                  />
                </button>

                <AnimatedCollapse open={qaPanelOpen}>
                  <div className="mt-4 space-y-3.5">
                    {/* Tipos de Tela + Qual Navegador (altura alinhada) */}
                    <div className="grid grid-cols-1 items-stretch gap-3.5 md:grid-cols-2">
                      {/* Tipos de tela */}
                      <div className="flex flex-col justify-between rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                              <MonitorSmartphone className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                              <span>Tipos de Tela</span>
                            </label>
                            {screenTypes.length > 0 && (
                              <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--gmax-blue)]">
                                {screenTypes.length}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap content-start gap-1.5">
                            {allScreenTypeChoices.map((opt) => {
                              const active = screenTypes.includes(opt);
                              const DevIcon = getScreenTypeIcon(opt);
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => handleToggleScreenType(opt)}
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all",
                                    active
                                      ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white shadow-2xs"
                                      : "border-[var(--gmax-border)] bg-[var(--gmax-bg)]/60 text-[var(--gmax-text)] hover:border-[var(--gmax-blue)]/60 hover:bg-[var(--gmax-blue-soft)]/50"
                                  )}
                                >
                                  <DevIcon className="h-3.5 w-3.5 shrink-0" />
                                  <span>{opt}</span>
                                  {active && <Check className="h-3 w-3 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center gap-1.5 border-t border-[var(--gmax-border)]/60 pt-2.5">
                          <input
                            type="text"
                            value={customScreenType}
                            onChange={(e) => setCustomScreenType(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddCustomScreenType();
                              }
                            }}
                            placeholder="+ Outro tipo de tela..."
                            className="h-8 flex-1 rounded-lg border bg-[var(--gmax-bg)]/70 px-2.5 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleAddCustomScreenType}
                            title="Adicionar tipo de tela"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-[var(--gmax-bg)]/70 text-xs font-semibold text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)] hover:text-[var(--gmax-blue)]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Qual Navegador? */}
                      <div className="flex flex-col justify-between rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                              <Globe className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                              <span>Qual Navegador?</span>
                            </label>
                            {browsers.length > 0 && (
                              <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--gmax-blue)]">
                                {browsers.length}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap content-start gap-1.5">
                            {allBrowserChoices.map((opt) => {
                              const active = browsers.includes(opt);
                              const BrowserIcon = getBrowserIcon(opt);
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => handleToggleBrowser(opt)}
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all",
                                    active
                                      ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white shadow-2xs"
                                      : "border-[var(--gmax-border)] bg-[var(--gmax-bg)]/60 text-[var(--gmax-text)] hover:border-[var(--gmax-blue)]/60 hover:bg-[var(--gmax-blue-soft)]/50"
                                  )}
                                >
                                  <BrowserIcon className="h-3.5 w-3.5 shrink-0" />
                                  <span>{opt}</span>
                                  {active && <Check className="h-3 w-3 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center gap-1.5 border-t border-[var(--gmax-border)]/60 pt-2.5">
                          <input
                            type="text"
                            value={customBrowser}
                            onChange={(e) => setCustomBrowser(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddCustomBrowser();
                              }
                            }}
                            placeholder="+ Outro navegador..."
                            className="h-8 flex-1 rounded-lg border bg-[var(--gmax-bg)]/70 px-2.5 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleAddCustomBrowser}
                            title="Adicionar navegador"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-[var(--gmax-bg)]/70 text-xs font-semibold text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)] hover:text-[var(--gmax-blue)]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Qual Sistema foi Testado? */}
                    <div className="rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                          <Cpu className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                          <span>Qual sistema foi testado?</span>
                        </label>
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--gmax-blue)]">
                          <Sparkles className="h-3 w-3" />
                          <span>Escreve automaticamente no topo do texto</span>
                        </span>
                      </div>
                      <div className="relative flex items-center">
                        <AppWindow className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
                        <input
                          type="text"
                          value={testedSystem}
                          onChange={(e) => handleTestedSystemChange(e.target.value)}
                          placeholder="Ex: GerenteMax Web v2.14 • Produção / Homologação..."
                          className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-bg)]/70 py-2 pr-3.5 pl-9 text-xs font-medium text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Checklists vinculados / respondidos */}
                    <div className="space-y-3 rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2">
                          <ListChecks className="h-4 w-4 text-[var(--gmax-blue)]" />
                          <span className="text-xs font-bold text-[var(--gmax-text)]">
                            Checklists no Card
                          </span>
                          <span className="rounded-full bg-[var(--gmax-surface-muted)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--gmax-text-muted)]">
                            {cardChecklists.length}
                          </span>
                        </div>
                        <div className="w-full sm:w-72">
                          <CustomSelect
                            searchable
                            size="sm"
                            value=""
                            onChange={handleAddChecklistTemplate}
                            options={checklistTemplateOptions}
                            placeholder="Adicionar checklist no card..."
                          />
                        </div>
                      </div>

                      {availableRunsForCard.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--gmax-border)]/50 pt-2.5">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                            <ClipboardList className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                            <span>Já lançados nas telas:</span>
                          </span>
                          {availableRunsForCard.slice(0, 6).map((r) => {
                            const linked = linkedRunIds.includes(r.id);
                            return (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => handleToggleRunLink(r.id)}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                                  linked
                                    ? "border-emerald-500 bg-emerald-500 text-white"
                                    : "bg-[var(--gmax-bg)]/70 text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-text)]"
                                )}
                              >
                                {linked ? (
                                  <Check className="h-3 w-3" />
                                ) : (
                                  <Plus className="h-3 w-3" />
                                )}
                                <span>
                                  {r.title}
                                  {r.screen_name ? ` (${r.screen_name})` : ""}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {cardChecklists.length > 0 && (
                        <div className="space-y-2.5 pt-1">
                          {cardChecklists.map((ck) => (
                            <div
                              key={ck.id}
                              className="rounded-xl border border-[var(--gmax-border)]/70 bg-[var(--gmax-bg)]/45 p-3"
                            >
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                                  <ClipboardCheck className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                                  <span>{ck.title}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCardChecklist(ck.id)}
                                  className="rounded-md p-1 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600"
                                  title="Remover checklist do card"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <div className="space-y-2">
                                {ck.items.map((it) => {
                                  const opts =
                                    it.options && it.options.length > 0
                                      ? it.options
                                      : [it.title];
                                  return (
                                    <div
                                      key={it.id}
                                      className="rounded-lg bg-[var(--gmax-surface)] px-2.5 py-2"
                                    >
                                      {it.options && it.options.length > 0 && (
                                        <div className="mb-1.5 text-[11.5px] font-semibold text-[var(--gmax-text)]">
                                          {it.title}
                                        </div>
                                      )}
                                      <div className="flex flex-wrap gap-1.5">
                                        {opts.map((optLabel, oIdx) => {
                                          const isChecked = (
                                            it.checked_options ?? []
                                          ).includes(oIdx);
                                          return (
                                            <button
                                              key={`${it.id}-${oIdx}`}
                                              type="button"
                                              onClick={() =>
                                                handleToggleCardChecklistOption(
                                                  ck.id,
                                                  it.id,
                                                  oIdx
                                                )
                                              }
                                              className={cn(
                                                "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
                                                isChecked
                                                  ? "border-emerald-500/40 bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300"
                                                  : "bg-[var(--gmax-bg)]/60 text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/50"
                                              )}
                                            >
                                              <span className="font-mono text-[10.5px]">
                                                [{isChecked ? "x" : " "}]
                                              </span>
                                              <span>{optLabel}</span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </AnimatedCollapse>
              </div>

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

              {/* Galeria completa de Anexos & Mídias (imagens, vídeos e arquivos do DevOps ou locais) */}
              {card && (card.attachments?.length ?? 0) > 0 && (
                <div className="space-y-3 rounded-2xl border border-[var(--gmax-border)] bg-[var(--gmax-bg)]/50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--gmax-text)]">
                      <Paperclip className="h-4 w-4 text-[var(--gmax-blue)]" />
                      <span>
                        Anexos &amp; Mídias ({card.attachments?.length ?? 0})
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                    {(card.attachments ?? []).map((att) => {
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
                                  className="rounded-md p-1 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600"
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
                        const DocIcon = isArchive ? FileArchive : FileText;
                        return (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-2.5 rounded-xl border bg-[var(--gmax-surface)] p-3 shadow-2xs"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                                <DocIcon className="h-4.5 w-4.5" />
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
                                title="Abrir arquivo"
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
                                className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={att.id}
                          className="group relative overflow-hidden rounded-xl border bg-[var(--gmax-surface)] shadow-2xs"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={att.public_url}
                            alt={att.file_name}
                            onClick={() => setLightboxUrl(att.public_url)}
                            className="aspect-video w-full cursor-pointer object-cover"
                          />
                          <div className="absolute top-1.5 right-1.5 left-1.5 flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => setLightboxUrl(att.public_url)}
                              title="Ampliar imagem"
                              className="rounded-lg bg-black/65 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
                            >
                              <Maximize2 className="h-3.5 w-3.5" />
                            </button>
                            <div className="flex items-center gap-1">
                              <a
                                href={downloadUrl}
                                download={att.file_name}
                                onClick={(e) => e.stopPropagation()}
                                title="Baixar imagem"
                                className="rounded-lg bg-black/65 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--gmax-blue)]"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => handleDeleteExistingAtt(att)}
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
                </div>
              )}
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
                  onChange={(v) =>
                    setWorkItemType(v as QaBoardWorkItemType)
                  }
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

              {/* Resumo dinâmico do Ambiente QA ancorado no rodapé da coluna direita */}
              <div className="mt-auto space-y-2.5 rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 text-xs shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-[var(--gmax-text)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                    <span>Resumo do Ambiente QA</span>
                  </span>
                  {(screenTypes.length > 0 ||
                    browsers.length > 0 ||
                    testedSystem.trim() ||
                    cardChecklists.length > 0) && (
                    <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      Ativo
                    </span>
                  )}
                </div>

                {screenTypes.length === 0 &&
                browsers.length === 0 &&
                !testedSystem.trim() &&
                cardChecklists.length === 0 ? (
                  <p className="text-[11px] leading-relaxed text-[var(--gmax-text-muted)]">
                    Selecione dispositivos, navegadores, sistema ou checklists ao
                    lado para inserir automaticamente no topo da descrição. Cole
                    prints direto na descrição com{" "}
                    <kbd className="rounded border bg-[var(--gmax-bg)] px-1 py-0.5 font-mono text-[10px]">
                      Ctrl+V
                    </kbd>
                    .
                  </p>
                ) : (
                  <div className="space-y-2 text-[11px]">
                    {screenTypes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <MonitorSmartphone className="h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
                        {screenTypes.map((st) => (
                          <span
                            key={st}
                            className="rounded-md bg-[var(--gmax-blue-soft)] px-1.5 py-0.5 font-semibold text-[var(--gmax-blue)]"
                          >
                            {st}
                          </span>
                        ))}
                      </div>
                    )}
                    {browsers.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
                        {browsers.map((b) => (
                          <span
                            key={b}
                            className="rounded-md bg-[var(--gmax-surface-muted)] px-1.5 py-0.5 font-semibold text-[var(--gmax-text)]"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    )}
                    {testedSystem.trim() && (
                      <div className="flex items-center gap-1.5 text-[var(--gmax-text)]">
                        <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
                        <span className="truncate font-medium">
                          {testedSystem.trim()}
                        </span>
                      </div>
                    )}
                    {cardChecklists.length > 0 && (
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                        <ListChecks className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {cardChecklists.length} checklist(s) vinculado(s)
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Histórico do Card (em modo edição) */}
          {card && (
            <div className="mt-6 rounded-2xl border bg-[var(--gmax-bg)]/40 p-4">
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
                  <div className="flex items-center gap-2">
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
                      className="min-h-[38px] flex-1 rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={addingNote || !historyNote.trim()}
                      onClick={handleAddHistoryNote}
                      className="inline-flex h-[38px] items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)] disabled:opacity-50"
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-[var(--gmax-bg)]/60 px-6 py-4">
          <div>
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
            {card?.azure_origin === "qualitymax" &&
              card?.azure_work_item_id != null &&
              azureCanPush && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <UploadCloud className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Sincroniza alterações automaticamente no DevOps #
                    {card.azure_work_item_id}
                  </span>
                </span>
              )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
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
                  : "Criar Card no Board"}
              </span>
            </button>
          </div>
        </div>
      </motion.div>

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-6"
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
