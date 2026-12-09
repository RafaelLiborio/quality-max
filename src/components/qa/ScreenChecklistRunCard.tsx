"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ClipboardCheck,
  Layers,
  Trash2,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import {
  deleteChecklistRun,
  updateChecklistRunItem,
  updateChecklistRunMeta,
} from "@/lib/qa-api";
import { syncChecklistRunToLinkedBoardCards } from "@/lib/board-api";
import type {
  QaChecklistRun,
  QaChecklistRunItem,
  QaRunItemStatus,
  QaRunStatus,
} from "@/lib/types";
import { cn, formatShortDateBr } from "@/lib/utils";

function getAnswerOptions(item: QaChecklistRunItem): string[] {
  if (Array.isArray(item.options) && item.options.length > 0) {
    return item.options;
  }
  if (item.description?.trim()) {
    return [item.description.trim()];
  }
  return [item.title];
}

function getInitialChecked(
  item: QaChecklistRunItem,
  optionCount: number
): number[] {
  if (Array.isArray(item.checked_options) && item.checked_options.length > 0) {
    return Array.from(
      new Set(
        item.checked_options.filter(
          (idx) => typeof idx === "number" && idx >= 0 && idx < optionCount
        )
      )
    );
  }
  if (item.status === "aprovado") {
    return Array.from({ length: optionCount }, (_, idx) => idx);
  }
  return [];
}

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

  const items = useMemo(() => run.items ?? [], [run.items]);

  const [localCheckedById, setLocalCheckedById] = useState<
    Record<string, number[]>
  >({});

  useEffect(() => {
    const nextChecked: Record<string, number[]> = {};
    for (const it of items) {
      const opts = getAnswerOptions(it);
      nextChecked[it.id] = getInitialChecked(it, opts.length);
    }
    setLocalCheckedById(nextChecked);
  }, [items]);

  const stats = useMemo(() => {
    let total = 0;
    let done = 0;
    for (const it of items) {
      const opts = getAnswerOptions(it);
      const checkedList =
        localCheckedById[it.id] ?? getInitialChecked(it, opts.length);
      total += opts.length;
      done += checkedList.length;
    }
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, pct };
  }, [items, localCheckedById]);

  const syncAutoRunStatus = async (
    updatedItemId: string,
    updatedCheckedCount: number,
    updatedOptionCount: number
  ) => {
    const allCompleted =
      items.length > 0 &&
      items.every((it) => {
        const opts = getAnswerOptions(it);
        const count =
          it.id === updatedItemId
            ? updatedCheckedCount
            : (localCheckedById[it.id] ?? getInitialChecked(it, opts.length))
                .length;
        const targetOpts =
          it.id === updatedItemId ? updatedOptionCount : opts.length;
        return targetOpts > 0 && count >= targetOpts;
      });

    const targetStatus: QaRunStatus = allCompleted
      ? "concluido"
      : "em_andamento";

    if (targetStatus !== run.status) {
      await updateChecklistRunMeta(run.id, {
        status: targetStatus,
        completed_at:
          targetStatus === "concluido" ? new Date().toISOString() : null,
      });
    }
  };

  const handleToggleOption = async (
    item: QaChecklistRunItem,
    optionIdx: number
  ) => {
    const opts = getAnswerOptions(item);
    const prevChecked =
      localCheckedById[item.id] ?? getInitialChecked(item, opts.length);
    const exists = prevChecked.includes(optionIdx);
    const nextChecked = exists
      ? prevChecked.filter((i) => i !== optionIdx)
      : [...prevChecked, optionIdx].sort((a, b) => a - b);

    const nextItemStatus: QaRunItemStatus =
      nextChecked.length === opts.length && opts.length > 0
        ? "aprovado"
        : "pendente";

    setLocalCheckedById((prev) => ({ ...prev, [item.id]: nextChecked }));
    setSavingId(item.id);
    try {
      await updateChecklistRunItem(item.id, {
        checked_options: nextChecked,
        status: nextItemStatus,
      });
      await syncAutoRunStatus(item.id, nextChecked.length, opts.length);
      const updatedItems: QaChecklistRunItem[] = items.map((it) =>
        it.id === item.id
          ? { ...it, checked_options: nextChecked, status: nextItemStatus }
          : {
              ...it,
              checked_options:
                localCheckedById[it.id] ??
                getInitialChecked(it, getAnswerOptions(it).length),
            }
      );
      void syncChecklistRunToLinkedBoardCards({
        ...run,
        items: updatedItems,
      }).catch(() => {});
      await refreshAll();
    } catch (err) {
      setLocalCheckedById((prev) => ({ ...prev, [item.id]: prevChecked }));
      notify(
        err instanceof Error ? err.message : "Erro ao marcar resposta.",
        "error"
      );
    } finally {
      setSavingId(null);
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
                {stats.done}/{stats.total} respostas marcadas ({stats.pct}%)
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
            const options = getAnswerOptions(item);
            const checkedIndices =
              localCheckedById[item.id] ??
              getInitialChecked(item, options.length);
            const checkedSet = new Set(checkedIndices);
            const allOptionsChecked =
              options.length > 0 && checkedSet.size === options.length;
            const busy = savingId === item.id;

            return (
              <div
                key={item.id}
                className={cn(
                  "px-5 py-4 transition-colors",
                  allOptionsChecked && "bg-emerald-500/[0.03]"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[var(--gmax-text)]">
                    {item.position}. {item.title}
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                      allOptionsChecked
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                        : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)]"
                    )}
                  >
                    {checkedSet.size}/{options.length}
                  </span>
                </div>

                <div className="mt-3 space-y-2 pl-1">
                  {options.map((optText, optIdx) => {
                    const isChecked = checkedSet.has(optIdx);
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        disabled={busy}
                        onClick={() => handleToggleOption(item, optIdx)}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[13px] transition-colors",
                          isChecked
                            ? "border-emerald-300/70 bg-emerald-500/[0.06] font-semibold text-emerald-800 dark:border-emerald-800/70 dark:text-emerald-200"
                            : "border-[var(--gmax-border)] bg-[var(--gmax-bg)]/50 text-[var(--gmax-text)] hover:border-[var(--gmax-blue)]/50 hover:bg-[var(--gmax-surface-muted)]/60"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                            isChecked
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-[var(--gmax-border)] bg-[var(--gmax-surface)] text-transparent"
                          )}
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                        <span className="min-w-0 flex-1 leading-snug">
                          {optText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </AnimatedCollapse>
    </motion.div>
  );
}
