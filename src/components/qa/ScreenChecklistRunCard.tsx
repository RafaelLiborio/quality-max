"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ClipboardCheck,
  Minus,
  Trash2,
  X,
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

export function ScreenChecklistRunCard({ run }: { run: QaChecklistRun }) {
  const { developers, refreshAll, notify } = useQa();
  const [expanded, setExpanded] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  const items = useMemo(() => run.items ?? [], [run.items]);
  const stats = useMemo(() => {
    const total = items.length;
    const approved = items.filter((i) => i.status === "aprovado").length;
    const rejected = items.filter((i) => i.status === "reprovado").length;
    const na = items.filter((i) => i.status === "na").length;
    const done = approved + rejected + na;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, approved, rejected, na, done, pct };
  }, [items]);

  const syncAutoRunStatus = async (
    updatedItemId: string,
    newStatus: QaRunItemStatus
  ) => {
    const simulated = items.map((it) =>
      it.id === updatedItemId ? { ...it, status: newStatus } : it
    );
    const hasRejected = simulated.some((i) => i.status === "reprovado");
    const allAnswered =
      simulated.length > 0 && simulated.every((i) => i.status !== "pendente");

    let targetStatus: QaRunStatus = "em_andamento";
    if (hasRejected) targetStatus = "reprovado";
    else if (allAnswered) targetStatus = "concluido";

    if (targetStatus !== run.status) {
      await updateChecklistRunMeta(run.id, {
        status: targetStatus,
        completed_at:
          targetStatus === "concluido" ? new Date().toISOString() : null,
      });
    }
  };

  const handleToggleItem = async (
    itemId: string,
    status: QaRunItemStatus
  ) => {
    setSavingId(itemId);
    try {
      await updateChecklistRunItem(itemId, { status });
      await syncAutoRunStatus(itemId, status);
      await refreshAll();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar item.",
        "error"
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleItemNote = async (itemId: string, note: string) => {
    try {
      await updateChecklistRunItem(itemId, { note });
      await refreshAll();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar observação.",
        "error"
      );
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
  }[run.status];

  const assignedDev = developers.find((d) => d.id === run.developer_id);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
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
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--gmax-text-muted)]">
              <span>Lançado em {formatShortDateBr(run.launched_at)}</span>
              <span>•</span>
              <span className="font-semibold text-[var(--gmax-text)]">
                {stats.done}/{stats.total} itens ({stats.pct}%)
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
            title={expanded ? "Recolher itens" : "Expandir itens"}
            className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
          >
            <motion.span
              animate={{ rotate: expanded ? 180 : 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              className="block"
            >
              <ChevronDown className="h-4.5 w-4.5" />
            </motion.span>
          </button>
        </div>
      </div>

      {/* Barra de progresso */}
      <div className="h-2 w-full bg-[var(--gmax-surface-muted)]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${stats.pct}%` }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className={cn(
            "h-full transition-colors",
            stats.rejected > 0
              ? "bg-rose-500"
              : stats.pct === 100
              ? "bg-emerald-500"
              : "bg-[var(--gmax-blue)]"
          )}
        />
      </div>

      <AnimatedCollapse open={expanded}>
        <div className="divide-y">
          {items.map((item) => {
            const busy = savingId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div
                    className={cn(
                      "text-sm font-semibold",
                      item.status === "aprovado"
                        ? "text-emerald-700 dark:text-emerald-300"
                        : item.status === "reprovado"
                        ? "text-rose-700 dark:text-rose-300"
                        : "text-[var(--gmax-text)]"
                    )}
                  >
                    {item.position}. {item.title}
                  </div>
                  {item.description && (
                    <p className="mt-1 text-xs leading-relaxed text-[var(--gmax-text-muted)]">
                      {item.description}
                    </p>
                  )}
                  <input
                    type="text"
                    defaultValue={item.note}
                    onBlur={(e) => {
                      if (e.target.value !== item.note) {
                        void handleItemNote(item.id, e.target.value);
                      }
                    }}
                    placeholder="Observação opcional deste item..."
                    className="mt-2 w-full max-w-xl rounded-lg border border-transparent bg-[var(--gmax-bg)]/80 px-3 py-1.5 text-xs text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)]/70 focus:border-[var(--gmax-blue)] focus:bg-[var(--gmax-surface)] focus:outline-none"
                  />
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleToggleItem(
                        item.id,
                        item.status === "aprovado" ? "pendente" : "aprovado"
                      )
                    }
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all",
                      item.status === "aprovado"
                        ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                        : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-emerald-400 hover:text-emerald-600"
                    )}
                  >
                    <Check className="h-4 w-4" />
                    <span>OK</span>
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleToggleItem(
                        item.id,
                        item.status === "reprovado" ? "pendente" : "reprovado"
                      )
                    }
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all",
                      item.status === "reprovado"
                        ? "border-rose-500 bg-rose-500 text-white shadow-xs"
                        : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-rose-400 hover:text-rose-600"
                    )}
                  >
                    <X className="h-4 w-4" />
                    <span>Falha</span>
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleToggleItem(
                        item.id,
                        item.status === "na" ? "pendente" : "na"
                      )
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all",
                      item.status === "na"
                        ? "border-slate-500 bg-slate-500 text-white shadow-xs"
                        : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-slate-400"
                    )}
                  >
                    <Minus className="h-3.5 w-3.5" />
                    <span>N/A</span>
                  </motion.button>
                </div>
              </div>
            );
          })}
        </div>
      </AnimatedCollapse>
    </motion.div>
  );
}
