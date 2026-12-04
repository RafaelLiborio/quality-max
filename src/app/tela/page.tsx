"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  GitCommitHorizontal,
  History,
  ImagePlus,
  Save,
  SlidersHorizontal,
  SquareKanban,
  Star,
  UserPlus,
  X,
} from "lucide-react";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import {
  RichDescriptionEditor,
  type RichDescriptionHandle,
} from "@/components/boards/RichDescriptionEditor";
import { ScreenChecklistRunCard } from "@/components/qa/ScreenChecklistRunCard";
import { ProgressionStatusManagerModal } from "@/components/qa/ProgressionStatusManagerModal";
import { RetentionConfigModal } from "@/components/qa/RetentionConfigModal";
import { useQa } from "@/context/QaContext";
import {
  extractDescriptionImages,
  stripDescriptionImages,
  syncScreenReviewToBoardCard,
} from "@/lib/board-api";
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
  QA_STATUS_META,
  type QaChecklistRun,
  type QaScreenReviewHistory,
  type QaScreenStatus,
} from "@/lib/types";
import { cn, formatDateTimeBr } from "@/lib/utils";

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

function ScreenWorkspaceInner() {
  const searchParams = useSearchParams();
  const screenKey = searchParams.get("key") || "/inicio";

  const {
    developers,
    reviewsByKey,
    runs,
    progressionStatuses,
    defaultProgressionStatus,
    getScreenProgressionStatus,
    retentionSettings,
    patchScreenReview,
    findScreenByKey,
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

  useEffect(() => {
    if (existingReview && !reviewExpired) {
      setStatus(existingReview.status);
      setHasChanges(existingReview.has_changes);
      setDeveloperId(existingReview.developer_id ?? "");
      setNotes(existingReview.notes ?? "");
    } else {
      setStatus("pendente");
      setHasChanges(false);
      setDeveloperId("");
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
        progression_status_id:
          existingReview?.progression_status_id ??
          defaultProgressionStatus?.id ??
          null,
        notes,
      });

      const devName = developerId ? devMap.get(developerId) : undefined;
      let boardSyncError: string | null = null;
      try {
        await syncScreenReviewToBoardCard({
          review: saved,
          previousStatus,
          developerName: devName,
          createNewCard: reviewExpired,
        });
      } catch (syncErr) {
        boardSyncError =
          syncErr instanceof Error
            ? syncErr.message
            : "Erro ao sincronizar no Board.";
      }

      patchScreenReview(saved);
      const hist = await fetchScreenReviewHistory(saved.id);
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
      } else {
        notify(
          `Verificação de "${screenMeta.label}" salva e sincronizada no Board!`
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

  const isPinned = pinnedKeys.includes(screenKey);
  const devMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of developers) map.set(d.id, d.name);
    return map;
  }, [developers]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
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

      {/* Verificação QA & Dev Responsável */}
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
              <h2 className="text-base font-bold text-[var(--gmax-text)]">
                Status de Verificação & Alterações
              </h2>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                Registre se esta tela passou nos testes, se teve alterações e quem foi o Dev responsável.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {existingReview?.verified_at && !reviewExpired && (
              <span className="hidden text-xs text-[var(--gmax-text-muted)] sm:inline">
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

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Status do Card
            </label>
            <CustomSelect
              value={status}
              onChange={(val) => {
                const next = val as QaScreenStatus;
                setStatus(next);
                if (next === "com_alteracao") setHasChanges(true);
              }}
              options={statusSelectOptions}
              placeholder="Selecionar status..."
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Dev Responsável
            </label>
            <CustomSelect
              value={developerId}
              onChange={setDeveloperId}
              options={devSelectOptions}
              placeholder="Selecionar desenvolvedor..."
            />
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={() => {
                setHasChanges((prev) => {
                  const next = !prev;
                  if (next) {
                    setStatus("com_alteracao");
                  } else {
                    setStatus((curr) =>
                      curr === "com_alteracao" ? "pendente" : curr
                    );
                  }
                  return next;
                });
              }}
              className={cn(
                "flex min-h-[42px] items-center justify-between rounded-xl border px-4 py-2 text-sm font-semibold transition-colors",
                hasChanges
                  ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100/80 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-950"
                  : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/60 hover:bg-[var(--gmax-surface-muted)]/60 hover:text-[var(--gmax-text)]"
              )}
            >
              <span className="flex items-center gap-2">
                <GitCommitHorizontal className="h-4.5 w-4.5" />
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
        </div>

        <div className="mt-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label className="text-[13px] font-semibold text-[var(--gmax-text)]">
              Observações / Detalhes da Verificação ou Alteração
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
                  const picked = Array.from(e.target.files ?? []).filter((f) =>
                    f.type.startsWith("image/")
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
            className="min-h-[300px] sm:min-h-[380px] lg:min-h-[440px] max-h-[68vh] resize-y"
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--gmax-text-muted)]">
            As alterações salvas atualizam o relatório e o Board de QA &amp; Bugs automaticamente.
          </div>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={savingReview || uploadingInline}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
          >
            <Save className="h-4.5 w-4.5" />
            <span>
              {uploadingInline
                ? "Enviando imagem..."
                : savingReview
                ? "Salvando..."
                : "Salvar Verificação"}
            </span>
          </motion.button>
        </div>
      </form>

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
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-6"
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
    </div>
  );
}

export default function ScreenWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl rounded-2xl border bg-[var(--gmax-surface)] p-10 text-center text-sm text-[var(--gmax-text-muted)]">
          Carregando tela de QA...
        </div>
      }
    >
      <ScreenWorkspaceInner />
    </Suspense>
  );
}
