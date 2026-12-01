"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Bug,
  CalendarClock,
  GitCommitHorizontal,
  History,
  ImageIcon,
  Layers,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  BOARD_PRIORITY_META,
  BOARD_TYPE_META,
  type QaBoardCard,
  type QaDeveloper,
} from "@/lib/types";
import { cn, formatShortDateBr } from "@/lib/utils";

interface BoardCardItemProps {
  card: QaBoardCard;
  developer?: QaDeveloper | null;
  isDragging?: boolean;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, cardId: string) => void;
  onDragEnd: () => void;
  onClick: () => void;
}

export function BoardCardItem({
  card,
  developer,
  isDragging,
  onDragStart,
  onDragEnd,
  onClick,
}: BoardCardItemProps) {
  const typeMeta = BOARD_TYPE_META[card.work_item_type];
  const prioMeta = BOARD_PRIORITY_META[card.priority];
  const attachments = card.attachments ?? [];
  const firstImage = attachments.find((a) => a.file_type === "image");
  const historyCount = card.history?.length ?? 0;

  const TypeIcon =
    card.work_item_type === "bug"
      ? Bug
      : card.work_item_type === "alteracao"
      ? GitCommitHorizontal
      : card.work_item_type === "melhoria"
      ? Sparkles
      : Wrench;

  return (
    <motion.div
      layout
      layoutId={`board-card-${card.id}`}
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{
        opacity: isDragging ? 0.45 : 1,
        y: 0,
        scale: isDragging ? 0.97 : 1,
      }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -2 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
    >
      <div
        draggable
        onDragStart={(e) => onDragStart(e, card.id)}
        onDragEnd={onDragEnd}
        onClick={onClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        className={cn(
          "group relative cursor-grab overflow-hidden rounded-xl border bg-[var(--gmax-surface)] shadow-2xs transition-all active:cursor-grabbing",
          "hover:border-[var(--gmax-blue)]/70 hover:shadow-md"
        )}
      >
        {/* Barra lateral estilo Azure DevOps */}
        <div
          className="absolute left-0 top-0 bottom-0 w-1"
          style={{ backgroundColor: typeMeta.accentColor }}
        />

        <div className="space-y-2.5 py-3 pr-3.5 pl-4">
          {/* Topo: Tipo + Código #ID + Prioridade */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold",
                  typeMeta.badgeClass
                )}
              >
                <TypeIcon className="h-3 w-3" />
                <span>{typeMeta.label}</span>
              </span>
              <span className="font-mono text-xs font-bold text-[var(--gmax-text-muted)]">
                #{card.code}
              </span>
            </div>

            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                prioMeta.badgeClass
              )}
            >
              {prioMeta.label}
            </span>
          </div>

          {/* Título */}
          <h4 className="line-clamp-2 text-sm font-bold leading-snug text-[var(--gmax-text)] group-hover:text-[var(--gmax-blue)]">
            {card.title}
          </h4>

          {/* Tela do ERP vinculada */}
          {card.screen_name && (
            <div className="flex items-center gap-1.5 rounded-lg bg-[var(--gmax-bg)] px-2.5 py-1 text-xs font-medium text-[var(--gmax-text)]">
              <Layers className="h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
              <span className="truncate">{card.screen_name}</span>
              {card.module_name && (
                <span className="shrink-0 text-[10.5px] text-[var(--gmax-text-muted)]">
                  • {card.module_name}
                </span>
              )}
            </div>
          )}

          {/* Miniatura da primeira foto colada */}
          {firstImage && (
            <div className="relative overflow-hidden rounded-lg border bg-black/5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={firstImage.public_url}
                alt={firstImage.file_name}
                className="h-28 w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              {attachments.length > 1 && (
                <span className="absolute right-1.5 bottom-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  +{attachments.length - 1}
                </span>
              )}
            </div>
          )}

          {/* Tags */}
          {card.tags && card.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {card.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-[var(--gmax-surface-muted)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--gmax-text-muted)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Rodapé: Dev responsável + Data + Contadores */}
          <div className="flex items-center justify-between gap-2 border-t pt-2.5 text-[11.5px] text-[var(--gmax-text-muted)]">
            <div className="flex min-w-0 items-center gap-1.5">
              {developer ? (
                <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--gmax-bg)] py-0.5 pr-2 pl-0.5 font-semibold text-[var(--gmax-text)]">
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9.5px] font-bold text-white"
                    style={{ backgroundColor: developer.avatar_color }}
                  >
                    {developer.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="truncate">{developer.name}</span>
                </span>
              ) : (
                <span className="italic">Sem Dev</span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {attachments.length > 0 && (
                <span
                  className="inline-flex items-center gap-0.5"
                  title="Imagens anexadas"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  {attachments.length}
                </span>
              )}
              {historyCount > 0 && (
                <span
                  className="inline-flex items-center gap-0.5"
                  title="Registros no histórico"
                >
                  <History className="h-3.5 w-3.5" />
                  {historyCount}
                </span>
              )}
              <span
                className="inline-flex items-center gap-1"
                title="Data registrada"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                {formatShortDateBr(card.occurred_at)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
