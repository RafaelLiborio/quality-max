"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Minus,
  Trash2,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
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
      className="overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-[var(--gmax-bg)]/50 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <ClipboardCheck className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="truncate text-sm font-bold text-[var(--gmax-text)]">
                {run.title}
              </h4>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                  statusBadge.cls
                )}
              >
                {statusBadge.label}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--gmax-text-muted)]">
              <span>Lançado em {formatShortDateBr(run.launched_at)}</span>
              <span>•</span>
              <span>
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

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDeleteRun}
            title="Remover checklist desta tela"
            className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Barra de progresso estilo 21st.dev */}
      <div className="h-1.5 w-full bg-[var(--gmax-surface-muted)]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${stats.pct}%` }}
          transition={{ duration: 0.35 }}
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

      {expanded && (
        <div className="divide-y">
          {items.map((item) => {
            const busy = savingId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div
                    className={cn(
                      "text-[13px] font-medium",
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
                    <p className="mt-0.5 text-[11.5px] text-[var(--gmax-text-muted)]">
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
                    className="mt-1.5 w-full max-w-lg rounded-md border border-transparent bg-[var(--gmax-bg)]/70 px-2.5 py-1 text-[11.5px] text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)]/70 focus:border-[var(--gmax-blue)] focus:bg-[var(--gmax-surface)] focus:outline-none"
                  />
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleToggleItem(
                        item.id,
                        item.status === "aprovado" ? "pendente" : "aprovado"
                      )
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all",
                      item.status === "aprovado"
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-emerald-400 hover:text-emerald-600"
                    )}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>OK</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleToggleItem(
                        item.id,
                        item.status === "reprovado" ? "pendente" : "reprovado"
                      )
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all",
                      item.status === "reprovado"
                        ? "border-rose-500 bg-rose-500 text-white"
                        : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-rose-400 hover:text-rose-600"
                    )}
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Falha</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleToggleItem(
                        item.id,
                        item.status === "na" ? "pendente" : "na"
                      )
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-all",
                      item.status === "na"
                        ? "border-slate-500 bg-slate-500 text-white"
                        : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-slate-400"
                    )}
                  >
                    <Minus className="h-3 w-3" />
                    <span>N/A</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
