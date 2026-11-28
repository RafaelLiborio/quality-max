"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  ClipboardPlus,
  ExternalLink,
  GitCommitHorizontal,
  History,
  Plus,
  Save,
  Star,
  UserPlus,
} from "lucide-react";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { MediaAttachmentsPanel } from "@/components/qa/MediaAttachmentsPanel";
import { ScreenChecklistRunCard } from "@/components/qa/ScreenChecklistRunCard";
import { useQa } from "@/context/QaContext";
import { findErpScreenByKey } from "@/data/erp-navigation";
import {
  fetchScreenReviewHistory,
  launchChecklistToScreens,
  upsertScreenReview,
} from "@/lib/qa-api";
import { ERP_HOMOLOG_BASE_URL } from "@/lib/supabase";
import {
  QA_STATUS_META,
  type QaScreenReviewHistory,
  type QaScreenStatus,
} from "@/lib/types";
import { cn, formatDateTimeBr } from "@/lib/utils";

function ScreenWorkspaceInner() {
  const searchParams = useSearchParams();
  const screenKey = searchParams.get("key") || "/inicio";

  const screenMeta = useMemo(
    () =>
      findErpScreenByKey(screenKey) ?? {
        screenKey,
        label: screenKey,
        moduleName: "ERP",
        breadcrumb: ["ERP", screenKey],
        icon: "box" as const,
      },
    [screenKey]
  );

  const {
    developers,
    reviewsByKey,
    checklists,
    runs,
    pinnedKeys,
    togglePin,
    refreshAll,
    notify,
  } = useQa();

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
  const [history, setHistory] = useState<QaScreenReviewHistory[]>([]);

  const [selectedChecklistId, setSelectedChecklistId] = useState("");
  const [launchingChecklist, setLaunchingChecklist] = useState(false);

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

  useEffect(() => {
    if (!selectedChecklistId && checklists.length > 0) {
      setSelectedChecklistId(checklists[0].id);
    }
  }, [checklists, selectedChecklistId]);

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const handleLaunchChecklist = async () => {
    const template = checklists.find((c) => c.id === selectedChecklistId);
    if (!template) {
      notify("Selecione um checklist para vincular.", "error");
      return;
    }
    setLaunchingChecklist(true);
    try {
      await launchChecklistToScreens({
        checklist: template,
        screens: [
          {
            screen_key: screenKey,
            screen_name: screenMeta.label,
            module_name: screenMeta.moduleName,
          },
        ],
        developer_id: developerId || null,
      });
      await refreshAll();
      notify(`Checklist "${template.title}" vinculado à tela!`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao vincular checklist.",
        "error"
      );
    } finally {
      setLaunchingChecklist(false);
    }
  };

  const isPinned = pinnedKeys.includes(screenKey);
  const devMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of developers) map.set(d.id, d.name);
    return map;
  }, [developers]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Cabeçalho da Tela */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <ErpIcon name={screenMeta.icon} className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-[var(--gmax-text-muted)]">
              {screenMeta.breadcrumb.join(" › ")}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-extrabold text-[var(--gmax-text)] sm:text-xl">
                {screenMeta.label}
              </h1>
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  QA_STATUS_META[status].badgeClass
                )}
              >
                {QA_STATUS_META[status].label}
              </span>
            </div>
            <code className="mt-1 inline-block rounded bg-[var(--gmax-bg)] px-2 py-0.5 text-[11px] text-[var(--gmax-text-muted)]">
              {screenKey}
            </code>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => togglePin(screenKey)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors",
              isPinned
                ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
            )}
          >
            <Star
              className={cn("h-3.5 w-3.5", isPinned && "fill-amber-400")}
            />
            <span>{isPinned ? "Nos Atalhos" : "Fixar Atalho"}</span>
          </button>

          <a
            href={`${ERP_HOMOLOG_BASE_URL}${screenKey}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs font-semibold text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)]"
          >
            <span>Abrir no ERP Homolog</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Verificação QA & Dev Responsável */}
      <form
        onSubmit={handleSaveReview}
        className="rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--gmax-text)]">
                Status de Verificação & Alterações
              </h2>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                Registre se esta tela passou nos testes, se teve alterações e quem foi o Dev responsável.
              </p>
            </div>
          </div>

          {existingReview?.verified_at && (
            <span className="hidden text-[11px] text-[var(--gmax-text-muted)] sm:inline">
              Última verificação: {formatDateTimeBr(existingReview.verified_at)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--gmax-text)]">
              Status da Tela
            </label>
            <select
              value={status}
              onChange={(e) => {
                const val = e.target.value as QaScreenStatus;
                setStatus(val);
                if (val === "com_alteracao") setHasChanges(true);
              }}
              className="w-full rounded-xl border bg-[var(--gmax-bg)] px-3 py-2 text-xs font-medium text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            >
              <option value="pendente">Pendente</option>
              <option value="em_teste">Em teste</option>
              <option value="aprovada">Aprovada</option>
              <option value="com_alteracao">Com alteração</option>
              <option value="reprovada">Reprovada</option>
            </select>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-[var(--gmax-text)]">
                Dev Responsável
              </label>
              <Link
                href="/desenvolvedores"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--gmax-blue)] hover:underline"
              >
                <UserPlus className="h-3 w-3" />
                <span>Cadastrar Dev</span>
              </Link>
            </div>
            <select
              value={developerId}
              onChange={(e) => setDeveloperId(e.target.value)}
              className="w-full rounded-xl border bg-[var(--gmax-bg)] px-3 py-2 text-xs font-medium text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            >
              <option value="">Selecionar desenvolvedor...</option>
              {developers
                .filter((d) => d.active || d.id === developerId)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} — {d.role}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={() => setHasChanges((v) => !v)}
              className={cn(
                "flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all",
                hasChanges
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              )}
            >
              <span className="flex items-center gap-2">
                <GitCommitHorizontal className="h-4 w-4" />
                <span>Teve alterações?</span>
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                  hasChanges
                    ? "bg-amber-500 text-white"
                    : "bg-[var(--gmax-border)] text-[var(--gmax-text-muted)]"
                )}
              >
                {hasChanges ? "SIM" : "NÃO"}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1.5 block text-xs font-semibold text-[var(--gmax-text)]">
            Observações / Detalhes da Verificação ou Alteração
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Descreva o que foi testado, bugs encontrados ou ajustes realizados pelo Dev..."
            className="w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2.5 text-xs text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:border-[var(--gmax-blue)] focus:outline-none"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-[var(--gmax-text-muted)]">
            As alterações salvas atualizam o relatório do canto direito automaticamente.
          </div>
          <button
            type="submit"
            disabled={savingReview}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{savingReview ? "Salvando..." : "Salvar Verificação"}</span>
          </button>
        </div>
      </form>

      {/* Checklists Vinculados à Tela */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
              <ClipboardPlus className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                Checklists Vinculados ({screenRuns.length})
              </h3>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                Vincule e execute checklists de QA diretamente nesta tela.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedChecklistId}
              onChange={(e) => setSelectedChecklistId(e.target.value)}
              className="rounded-xl border bg-[var(--gmax-bg)] px-3 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            >
              {checklists.length === 0 ? (
                <option value="">Nenhum modelo cadastrado</option>
              ) : (
                checklists.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.items?.length ?? 0} itens)
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              disabled={launchingChecklist || !selectedChecklistId}
              onClick={handleLaunchChecklist}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {launchingChecklist ? "Vinculando..." : "Vincular Checklist"}
              </span>
            </button>
            <Link
              href="/checklists"
              className="rounded-xl border px-3 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
            >
              Novo Modelo
            </Link>
          </div>
        </div>

        {screenRuns.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-[var(--gmax-surface)]/60 p-8 text-center text-xs text-[var(--gmax-text-muted)]">
            Nenhum checklist vinculado a esta tela ainda. Selecione um modelo acima e clique em{" "}
            <strong>Vincular Checklist</strong>.
          </div>
        ) : (
          <div className="space-y-4">
            {screenRuns.map((run) => (
              <ScreenChecklistRunCard key={run.id} run={run} />
            ))}
          </div>
        )}
      </section>

      {/* Anexos com Ctrl+V */}
      <MediaAttachmentsPanel screenKey={screenKey} runs={screenRuns} />

      {/* Histórico de Verificações */}
      {history.length > 0 && (
        <section className="rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--gmax-blue)]" />
            <h3 className="text-sm font-bold text-[var(--gmax-text)]">
              Histórico de Verificações
            </h3>
          </div>
          <div className="space-y-2">
            {history.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-bg)]/50 px-3.5 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                      QA_STATUS_META[h.status]?.badgeClass
                    )}
                  >
                    {QA_STATUS_META[h.status]?.label ?? h.status}
                  </span>
                  {h.has_changes && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      Alteração
                    </span>
                  )}
                  {h.developer_id && (
                    <span className="font-medium text-[var(--gmax-text)]">
                      Dev: {devMap.get(h.developer_id) ?? "—"}
                    </span>
                  )}
                  {h.notes && (
                    <span className="text-[var(--gmax-text-muted)]">
                      — {h.notes}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[var(--gmax-text-muted)]">
                  {formatDateTimeBr(h.created_at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function ScreenWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl rounded-2xl border bg-[var(--gmax-surface)] p-8 text-center text-xs text-[var(--gmax-text-muted)]">
          Carregando tela de QA...
        </div>
      }
    >
      <ScreenWorkspaceInner />
    </Suspense>
  );
}
