"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { CalendarClock, History, Layers } from "lucide-react";
import { useQa } from "@/context/QaContext";
import { BOARD_TYPE_META, type QaBoardCard } from "@/lib/types";
import { cn, formatDateTimeBr } from "@/lib/utils";

interface BoardHistoryViewProps {
  cards: QaBoardCard[];
  onOpenCard: (card: QaBoardCard) => void;
}

export function BoardHistoryView({ cards, onOpenCard }: BoardHistoryViewProps) {
  const { developers } = useQa();

  const devMap = useMemo(() => {
    const map = new Map<string, (typeof developers)[number]>();
    for (const d of developers) map.set(d.id, d);
    return map;
  }, [developers]);

  const timeline = useMemo(() => {
    const entries: {
      id: string;
      created_at: string;
      summary: string;
      action: string;
      developer_id: string | null;
      card: QaBoardCard;
    }[] = [];

    for (const card of cards) {
      for (const h of card.history ?? []) {
        entries.push({
          id: h.id,
          created_at: h.created_at,
          summary: h.summary,
          action: h.action,
          developer_id: h.developer_id ?? card.developer_id,
          card,
        });
      }
    }

    entries.sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    return entries;
  }, [cards]);

  if (timeline.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-[var(--gmax-surface)] py-16 text-center">
        <History className="mb-3 h-9 w-9 text-[var(--gmax-text-muted)]/60" />
        <p className="text-base font-bold text-[var(--gmax-text)]">
          Nenhum registro no histórico ainda
        </p>
        <p className="mt-1 text-sm text-[var(--gmax-text-muted)]">
          Crie ou mova cards no quadro para acompanhar o histórico de bugs e alterações por data.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {timeline.map((entry, idx) => {
        const dev = entry.developer_id ? devMap.get(entry.developer_id) : null;
        const typeMeta = BOARD_TYPE_META[entry.card.work_item_type];

        return (
          <motion.button
            key={entry.id}
            type="button"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(idx * 0.02, 0.25) }}
            onClick={() => onOpenCard(entry.card)}
            className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[var(--gmax-surface)] px-5 py-4 text-left transition-all hover:border-[var(--gmax-blue)] hover:shadow-sm"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-[11px] font-bold",
                    typeMeta.badgeClass
                  )}
                >
                  {typeMeta.label} #{entry.card.code}
                </span>
                <span className="text-sm font-bold text-[var(--gmax-text)]">
                  {entry.card.title}
                </span>
                {entry.card.screen_name && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gmax-bg)] px-2 py-0.5 text-xs font-medium text-[var(--gmax-text-muted)]">
                    <Layers className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                    {entry.card.screen_name}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                {entry.summary}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              {dev && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gmax-bg)] py-1 pr-2.5 pl-1 text-xs font-semibold text-[var(--gmax-text)]">
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[9.5px] font-bold text-white"
                    style={{ backgroundColor: dev.avatar_color }}
                  >
                    {dev.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span>{dev.name}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--gmax-text-muted)]">
                <CalendarClock className="h-3.5 w-3.5" />
                {formatDateTimeBr(entry.created_at)}
              </span>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}
