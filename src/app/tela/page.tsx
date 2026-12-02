"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  ChevronDown,
  GitCommitHorizontal,
  History,
  ImagePlus,
  Save,
  SquareKanban,
  Star,
  UserPlus,
} from "lucide-react";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import {
  RichDescriptionEditor,
  type RichDescriptionHandle,
} from "@/components/boards/RichDescriptionEditor";
import { ScreenChecklistRunCard } from "@/components/qa/ScreenChecklistRunCard";
import { useQa } from "@/context/QaContext";
import { extractDescriptionImages, stripDescriptionImages } from "@/lib/board-api";
import {
  fetchScreenReviewHistory,
  upsertScreenReview,
} from "@/lib/qa-api";
import {
  QA_STATUS_META,
  type QaScreenReviewHistory,
  type QaScreenStatus,
} from "@/lib/types";
import { cn, formatDateTimeBr } from "@/lib/utils";

function ScreenWorkspaceInner() {
  const searchParams = useSearchParams();
  const screenKey = searchParams.get("key") || "/inicio";

  const {
    developers,
    reviewsByKey,
    runs,
    findScreenByKey,
    pinnedKeys,
    togglePin,
    refreshAll,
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
  const [uploadingInline, setUploadingInline] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [history, setHistory] = useState<QaScreenReviewHistory[]>([]);
  const [historyOpen, setHistoryOpen] = useState(true);

  const descEditorRef = useRef<RichDescriptionHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest?.("[data-rich-desc-editor='true']")) return;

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
      if (e.key === "Escape" && lightboxUrl) {
        setLightboxUrl(null);
      }
    };

    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxUrl]);

  useEffect(() => {
    if (existingReview) {
      setStatus(existingReview.status);
      setHasChanges(existingReview.has_changes);
      setDeveloperId(existingReview.developer_id ?? "");
      setNotes(existingReview.notes ?? "");
      void fetchScreenReviewHistory(existingReview.id)
        .then(setHistory)
        .catch(() => setHistory([]));
    } else {
      setStatus("pendente");
      setHasChanges(false);
      setDeveloperId("");
      setNotes("");
      setHistory([]);
    }
  }, [existingReview, screenKey]);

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

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingInline) {
      notify("Aguarde o envio da imagem terminar antes de salvar.", "info");
      return;
    }
    setSavingReview(true);
    try {
      const saved = await upsertScreenReview({
        screen_key: screenKey,
        screen_name: screenMeta.label,
        module_name: screenMeta.moduleName,
        status,
        has_changes: hasChanges,
        developer_id: developerId || null,
        notes,
      });
      await refreshAll();
      const hist = await fetchScreenReviewHistory(saved.id);
      setHistory(hist);
      notify(`Verificação de "${screenMeta.label}" salva!`);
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
              <span
                className={cn(
                  "rounded-full border px-3 py-0.5 text-xs font-semibold",
                  QA_STATUS_META[status].badgeClass
                )}
              >
                {QA_STATUS_META[status].label}
              </span>
            </div>
            <code className="mt-1.5 inline-block rounded-lg bg-[var(--gmax-bg)] px-2.5 py-0.5 text-xs text-[var(--gmax-text-muted)]">
              {screenKey}
            </code>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
                ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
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

          <div className="flex items-center gap-3">
            {existingReview?.verified_at && (
              <span className="hidden text-xs text-[var(--gmax-text-muted)] sm:inline">
                Última verificação: {formatDateTimeBr(existingReview.verified_at)}
              </span>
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

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Status da Tela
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
              onClick={() => setHasChanges((v) => !v)}
              className={cn(
                "flex min-h-[42px] items-center justify-between rounded-xl border px-4 py-2 text-sm font-semibold transition-all",
                hasChanges
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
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
            As alterações salvas atualizam o relatório do canto direito automaticamente.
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

      {/* Checklists executados na Tela */}
      {screenRuns.length > 0 && (
        <section className="space-y-4">
          {screenRuns.map((run) => (
            <ScreenChecklistRunCard key={run.id} run={run} />
          ))}
        </section>
      )}

      {/* Histórico de Verificações recolhível */}
      {history.length > 0 && (
        <section className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-2.5">
              <History className="h-4.5 w-4.5 text-[var(--gmax-blue)]" />
              <h3 className="text-base font-bold text-[var(--gmax-text)]">
                Histórico de Verificações ({history.length})
              </h3>
            </div>
            <ChevronDown
              className={cn(
                "h-4.5 w-4.5 text-[var(--gmax-text-muted)] transition-transform duration-150",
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
                    className="space-y-2 rounded-xl border bg-[var(--gmax-bg)]/50 px-4 py-3 text-sm"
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
                            className="overflow-hidden rounded-lg border bg-[var(--gmax-surface)] transition-transform hover:scale-[1.03]"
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
