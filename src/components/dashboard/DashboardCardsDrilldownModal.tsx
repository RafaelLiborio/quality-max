"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertOctagon,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Layers,
  Search,
  X,
  XCircle,
} from "lucide-react";
import type { CriticalCardEntry, TestedCardEvent } from "@/lib/qa-dashboard";
import { formatShortDateKeyBr } from "@/lib/qa-dashboard";
import { BOARD_TYPE_META, type QaBoardCard } from "@/lib/types";
import { cn, formatDateTimeBr, matchesSearchQuery } from "@/lib/utils";

export interface DrilldownModalState {
  title: string;
  subtitle: string;
  mode: "cards" | "tested" | "critical";
  cards?: QaBoardCard[];
  testedItems?: TestedCardEvent[];
  criticalItems?: CriticalCardEntry[];
}

interface DashboardCardsDrilldownModalProps {
  data: DrilldownModalState | null;
  onClose: () => void;
}

export function DashboardCardsDrilldownModal({
  data,
  onClose,
}: DashboardCardsDrilldownModalProps) {
  const backdropMouseDownRef = useRef(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (data) setQuery("");
  }, [data]);

  useEffect(() => {
    if (!data) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [data, onClose]);

  const filterCard = (c: QaBoardCard) => {
    if (!query.trim()) return true;
    return matchesSearchQuery(
      query,
      c.title,
      c.screen_name,
      c.module_name,
      `#${c.code}`,
      c.azure_work_item_id ? `#${c.azure_work_item_id}` : "",
      c.qa_responsible_name
    );
  };

  return (
    <AnimatePresence>
      {data && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.14 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-[var(--gmax-text)]">
                  {data.title}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--gmax-text-muted)]">
                  {data.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b px-6 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--gmax-text-muted)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filtrar por título, tela, #código ou QA..."
                  className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-bg)] py-1.5 pr-3 pl-9 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                />
              </div>
            </div>

            <div className="qa-scroll flex-1 space-y-2.5 overflow-y-auto p-6">
              {data.mode === "cards" &&
                (data.cards ?? []).filter(filterCard).map((card) => {
                  const typeMeta = BOARD_TYPE_META[card.work_item_type];
                  return (
                    <Link
                      key={card.id}
                      href={`/boards?card=${encodeURIComponent(card.id)}`}
                      className="flex items-center justify-between gap-3 rounded-xl border bg-[var(--gmax-bg)]/50 px-4 py-3 transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-surface)]"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className={cn(
                              "rounded-md border px-2 py-0.5 font-bold",
                              typeMeta.badgeClass
                            )}
                          >
                            {typeMeta.label}
                          </span>
                          <span className="font-mono font-bold text-[var(--gmax-text-muted)]">
                            #{card.code}
                          </span>
                          {card.azure_work_item_id != null && (
                            <span className="rounded bg-sky-500/12 px-1.5 py-0.5 font-bold text-sky-700 dark:text-sky-300">
                              DevOps #{card.azure_work_item_id}
                            </span>
                          )}
                          {card.due_date && (
                            <span className="inline-flex items-center gap-1 rounded bg-[var(--gmax-blue-soft)] px-1.5 py-0.5 font-semibold text-[var(--gmax-blue)]">
                              <CalendarClock className="h-3 w-3" />
                              <span>
                                {card.due_date_owner === "dev" ? "Dev" : "QA"}{" "}
                                {formatShortDateKeyBr(card.due_date.slice(0, 10))}
                              </span>
                            </span>
                          )}
                        </div>
                        <div className="truncate text-sm font-bold text-[var(--gmax-text)]">
                          {card.title}
                        </div>
                        {card.screen_name && (
                          <div className="flex items-center gap-1 text-xs text-[var(--gmax-text-muted)]">
                            <Layers className="h-3 w-3 text-[var(--gmax-blue)]" />
                            <span className="truncate">{card.screen_name}</span>
                          </div>
                        )}
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 text-[var(--gmax-text-muted)]" />
                    </Link>
                  );
                })}

              {data.mode === "tested" &&
                (data.testedItems ?? [])
                  .filter((it) => filterCard(it.card))
                  .map((it) => (
                    <Link
                      key={`${it.card.id}-${it.testedAt}`}
                      href={`/boards?card=${encodeURIComponent(it.card.id)}`}
                      className="flex items-center justify-between gap-3 rounded-xl border bg-[var(--gmax-bg)]/50 px-4 py-3 transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-surface)]"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold",
                              it.verdict === "approved"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            )}
                          >
                            {it.verdict === "approved" ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <XCircle className="h-3 w-3" />
                            )}
                            <span>
                              {it.verdict === "approved"
                                ? "Aprovado"
                                : "Reprovado"}
                            </span>
                          </span>
                          <span className="font-mono font-bold text-[var(--gmax-text-muted)]">
                            #{it.card.code}
                          </span>
                          {it.card.azure_work_item_id != null && (
                            <span className="rounded bg-sky-500/12 px-1.5 py-0.5 font-bold text-sky-700 dark:text-sky-300">
                              DevOps #{it.card.azure_work_item_id}
                            </span>
                          )}
                          <span className="text-[var(--gmax-text-muted)]">
                            {formatDateTimeBr(it.testedAt)}
                          </span>
                        </div>
                        <div className="truncate text-sm font-bold text-[var(--gmax-text)]">
                          {it.card.title}
                        </div>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 text-[var(--gmax-text-muted)]" />
                    </Link>
                  ))}

              {data.mode === "critical" &&
                (data.criticalItems ?? [])
                  .filter((it) => filterCard(it.card))
                  .map((it) => (
                    <Link
                      key={it.card.id}
                      href={`/boards?card=${encodeURIComponent(it.card.id)}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-rose-200/80 bg-rose-50/40 px-4 py-3 transition-colors hover:border-rose-500 dark:border-rose-900/60 dark:bg-rose-950/20"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 font-bold text-white">
                            <AlertOctagon className="h-3 w-3" />
                            <span>
                              +{it.overdueDays}{" "}
                              {it.overdueDays === 1 ? "dia" : "dias"} de atraso
                            </span>
                          </span>
                          <span className="rounded bg-[var(--gmax-surface)] px-2 py-0.5 font-semibold text-[var(--gmax-text)]">
                            {it.columnTitle}
                          </span>
                          <span className="font-semibold text-[var(--gmax-text-muted)]">
                            Prazo QA: {formatShortDateKeyBr(it.dueDate)}
                          </span>
                        </div>
                        <div className="truncate text-sm font-bold text-[var(--gmax-text)]">
                          #{it.card.code} — {it.card.title}
                        </div>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 text-[var(--gmax-text-muted)]" />
                    </Link>
                  ))}

              {((data.mode === "cards" &&
                (data.cards ?? []).filter(filterCard).length === 0) ||
                (data.mode === "tested" &&
                  (data.testedItems ?? []).filter((it) => filterCard(it.card))
                    .length === 0) ||
                (data.mode === "critical" &&
                  (data.criticalItems ?? []).filter((it) => filterCard(it.card))
                    .length === 0)) && (
                <div className="rounded-2xl border border-dashed py-12 text-center text-sm text-[var(--gmax-text-muted)]">
                  Nenhum registro encontrado neste filtro.
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
