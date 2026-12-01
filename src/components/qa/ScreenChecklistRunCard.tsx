"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ClipboardCheck,
  Layers,
  Save,
  Trash2,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import {
  deleteChecklistRun,
  updateChecklistRunItem,
  updateChecklistRunMeta,
} from "@/lib/qa-api";
import type { QaChecklistRun, QaRunItemStatus, QaRunStatus } from "@/lib/types";
import { cn, formatShortDateBr } from "@/lib/utils";

export function ScreenChecklistRunCard({
  run,
  showScreenBadge = false,
}: {
  run: QaChecklistRun;
  showScreenBadge?: boolean;
}) {
  const { developers, refreshAll, notify } = useQa();
  const [expanded, setExpanded] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);

  const items = useMemo(() => run.items ?? [], [run.items]);

  // Estado otimista local para resposta imediata ao marcar/desmarcar e digitar
  const [localStatusById, setLocalStatusById] = useState<
    Record<string, QaRunItemStatus>
  >({});
  const [localNoteById, setLocalNoteById] = useState<Record<string, string>>(
    {}
  );

  useEffect(() => {
    const nextStatus: Record<string, QaRunItemStatus> = {};
    const nextNotes: Record<string, string> = {};
    for (const it of items) {
      nextStatus[it.id] = it.status;
      nextNotes[it.id] = it.note ?? "";
    }
    setLocalStatusById(nextStatus);
    setLocalNoteById(nextNotes);
  }, [items]);

  const stats = useMemo(() => {
    const total = items.length;
    const done = items.filter(
      (i) => (localStatusById[i.id] ?? i.status) === "aprovado"
    ).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, pct };
  }, [items, localStatusById]);

  const syncAutoRunStatus = async (
    updatedItemId: string,
    newStatus: QaRunItemStatus
  ) => {
    const simulated = items.map((it) => ({
      ...it,
      status:
        it.id === updatedItemId
          ? newStatus
          : localStatusById[it.id] ?? it.status,
    }));
    const allChecked =
      simulated.length > 0 &&
      simulated.every((i) => i.status === "aprovado");

    const targetStatus: QaRunStatus = allChecked ? "concluido" : "em_andamento";

    if (targetStatus !== run.status) {
      await updateChecklistRunMeta(run.id, {
        status: targetStatus,
        completed_at:
          targetStatus === "concluido" ? new Date().toISOString() : null,
      });
    }
  };

  const handleToggleCheckbox = async (itemId: string) => {
    const current =
      localStatusById[itemId] ??
      items.find((i) => i.id === itemId)?.status ??
      "pendente";
    const nextStatus: QaRunItemStatus =
      current === "aprovado" ? "pendente" : "aprovado";

    setLocalStatusById((prev) => ({ ...prev, [itemId]: nextStatus }));
    setSavingId(itemId);
    try {
      await updateChecklistRunItem(itemId, { status: nextStatus });
      await syncAutoRunStatus(itemId, nextStatus);
      await refreshAll();
    } catch (err) {
      setLocalStatusById((prev) => ({ ...prev, [itemId]: current }));
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar checkbox.",
        "error"
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveNote = async (itemId: string) => {
    const draftNote = localNoteById[itemId] ?? "";
    const persistedNote = items.find((i) => i.id === itemId)?.note ?? "";
    if (draftNote === persistedNote) return;

    setSavingNoteId(itemId);
    try {
      await updateChecklistRunItem(itemId, { note: draftNote });
      await refreshAll();
      notify("Descrição da resposta salva!");
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "Erro ao salvar descrição da resposta.",
        "error"
      );
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleDeleteRun = async () => {
    try {
      await deleteChecklistRun(run.id);
      await refreshAll();
      notify("Checklist desvinculado da tela.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover checklist.",
        "error"
      );
    }
  };

  const effectiveRunStatus: QaRunStatus =
    stats.total > 0 && stats.done === stats.total ? "concluido" : run.status;

  const statusBadge = {
    em_andamento: {
      label: "Em andamento",
      cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    },
    concluido: {
      label: "Concluído",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    },
    reprovado: {
      label: "Com reprovação",
      cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    },
  }[effectiveRunStatus];

  const assignedDev = developers.find((d) => d.id === run.developer_id);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16 }}
      className="overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-xs"
    >
      <div
        onClick={() => setExpanded((v) => !v)}
        className="flex cursor-pointer flex-wrap items-center justify-between gap-3 border-b bg-[var(--gmax-bg)]/50 px-5 py-4 transition-colors hover:bg-[var(--gmax-surface-muted)]/60"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h4 className="truncate text-[15px] font-bold text-[var(--gmax-text)]">
                {run.title}
              </h4>
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                  statusBadge.cls
                )}
              >
                {statusBadge.label}
              </span>
              {showScreenBadge && (
                <Link
                  href={`/tela?key=${encodeURIComponent(run.screen_key)}`}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gmax-blue)] transition-colors hover:bg-[var(--gmax-blue)] hover:text-white"
                >
                  <Layers className="h-3 w-3" />
                  <span>
                    {run.screen_name} ({run.module_name})
                  </span>
                </Link>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--gmax-text-muted)]">
              <span>Lançado em {formatShortDateBr(run.launched_at)}</span>
              <span>•</span>
              <span className="font-semibold text-[var(--gmax-text)]">
                {stats.done}/{stats.total} marcadas ({stats.pct}%)
              </span>
              {assignedDev && (
                <>
                  <span>•</span>
                  <span>Dev: {assignedDev.name}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div
          className="flex items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <motion.button
            whileTap={{ scale: 0.9 }}
            type="button"
            onClick={handleDeleteRun}
            title="Remover checklist desta tela"
            className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
          >
            <Trash2 className="h-4.5 w-4.5" />
          </motion.button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "Recolher perguntas" : "Expandir perguntas"}
            className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
          >
            <ChevronDown
              className={cn(
                "h-4.5 w-4.5 transition-transform duration-150",
                expanded && "rotate-180"
              )}
            />
          </button>
        </div>
      </div>

      {/* Barra de progresso */}
      <div className="h-2 w-full bg-[var(--gmax-surface-muted)]">
        <div
          style={{ width: `${stats.pct}%` }}
          className={cn(
            "h-full transition-[width,background-color] duration-300 ease-out",
            stats.pct === 100 ? "bg-emerald-500" : "bg-[var(--gmax-blue)]"
          )}
        />
      </div>

      <AnimatedCollapse open={expanded}>
        <div className="divide-y">
          {items.map((item) => {
            const currentStatus = localStatusById[item.id] ?? item.status;
            const checked = currentStatus === "aprovado";
            const busy = savingId === item.id;
            const noteVal = localNoteById[item.id] ?? item.note ?? "";
            const isDirty = noteVal !== (item.note ?? "");
            const savingNote = savingNoteId === item.id;

            return (
              <div
                key={item.id}
                className={cn(
                  "px-5 py-4 transition-colors",
                  checked && "bg-emerald-500/[0.03]"
                )}
              >
                <div className="flex items-start gap-3.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    disabled={busy}
                    onClick={() => handleToggleCheckbox(item.id)}
                    title={checked ? "Desmarcar pergunta" : "Marcar pergunta"}
                    className={cn(
                      "mt-0.5 flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md border-2 transition-all active:scale-90",
                      checked
                        ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                        : "border-[var(--gmax-border)] bg-[var(--gmax-surface)] text-transparent hover:border-[var(--gmax-blue)]"
                    )}
                  >
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </button>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCheckbox(item.id)}
                        className={cn(
                          "text-left text-sm font-bold transition-colors",
                          checked
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-[var(--gmax-text)] hover:text-[var(--gmax-blue)]"
                        )}
                      >
                        {item.position}. {item.title}
                      </button>

                      {checked && (
                        <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                          Marcado
                        </span>
                      )}
                    </div>

                    {item.description && (
                      <p className="text-xs leading-relaxed text-[var(--gmax-text-muted)]">
                        {item.description}
                      </p>
                    )}

                    <div className="pt-1">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label className="text-[11.5px] font-semibold text-[var(--gmax-text-muted)]">
                          Descrição da resposta
                        </label>
                        {isDirty && (
                          <button
                            type="button"
                            disabled={savingNote}
                            onClick={() => handleSaveNote(item.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--gmax-blue)] px-2.5 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
                          >
                            <Save className="h-3 w-3" />
                            <span>
                              {savingNote ? "Salvando..." : "Salvar resposta"}
                            </span>
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={noteVal}
                        onChange={(e) => {
                          const v = e.target.value;
                          setLocalNoteById((prev) => ({
                            ...prev,
                            [item.id]: v,
                          }));
                        }}
                        onBlur={() => void handleSaveNote(item.id)}
                        placeholder="Descreva a resposta ou o resultado observado na tela..."
                        className="w-full rounded-xl border bg-[var(--gmax-bg)]/80 px-3 py-2 text-xs leading-relaxed text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)]/70 focus:border-[var(--gmax-blue)] focus:bg-[var(--gmax-surface)] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </AnimatedCollapse>
    </motion.div>
  );
}
