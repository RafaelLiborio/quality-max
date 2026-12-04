"use client";

import React, { useMemo } from "react";
import {
  Bug,
  Calendar,
  GitCommitHorizontal,
  GripVertical,
  Layers,
  MessageCircle,
  Paperclip,
  Sparkles,
  Wrench,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  extractDescriptionImages,
  stripDescriptionImages,
} from "@/lib/board-api";
import {
  BOARD_TYPE_META,
  type QaBoardCard,
  type QaDeveloper,
  type QaProgressionStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface BoardCardItemProps {
  card: QaBoardCard;
  developer?: QaDeveloper | null;
  progressionStatus?: QaProgressionStatus | null;
  isDragging?: boolean;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, cardId: string) => void;
  onDragEnd: () => void;
  onSelectCard: (card: QaBoardCard) => void;
}

function formatDayMonth(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export const BoardCardItem = React.memo(function BoardCardItem({
  card,
  developer,
  progressionStatus,
  isDragging,
  onDragStart,
  onDragEnd,
  onSelectCard,
}: BoardCardItemProps) {
  const typeMeta = BOARD_TYPE_META[card.work_item_type];
  const attachments = card.attachments ?? [];

  const inlineImages = useMemo(
    () => extractDescriptionImages(card.description),
    [card.description]
  );
  const plainDescription = useMemo(
    () => stripDescriptionImages(card.description),
    [card.description]
  );

  const firstImageUrl =
    inlineImages[0] ?? attachments.find((a) => a.file_type === "image")?.public_url;
  const totalImages = inlineImages.length + attachments.length;
  const historyCount = card.history?.length ?? 0;
  const dateLabel = formatDayMonth(card.occurred_at || card.created_at);
  const devFirstName = developer?.name.trim().split(/\s+/)[0] ?? "";

  const TypeIcon =
    card.work_item_type === "bug"
      ? Bug
      : card.work_item_type === "alteracao"
      ? GitCommitHorizontal
      : card.work_item_type === "melhoria"
      ? Sparkles
      : Wrench;

  return (
    <Card
      draggable
      onDragStart={(e) => onDragStart(e, card.id)}
      onDragEnd={onDragEnd}
      onClick={() => onSelectCard(card)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelectCard(card);
        }
      }}
      className={cn(
        "group cursor-grab bg-[var(--gmax-surface)] transition-all duration-200 select-none active:cursor-grabbing",
        "hover:-translate-y-0.5 hover:border-[var(--gmax-blue)]/65 hover:shadow-md",
        isDragging && "scale-[0.97] opacity-45"
      )}
    >
      <CardContent className="p-4">
        <div className="space-y-3">
          {/* Top row: work item badge + #code + GripVertical */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="outline"
                className={cn(
                  "rounded-md px-2 py-0.5 text-[10.5px] font-bold",
                  typeMeta.badgeClass
                )}
              >
                <TypeIcon className="h-3 w-3" />
                <span>{typeMeta.label}</span>
              </Badge>
              <span className="font-mono text-xs font-semibold text-[var(--gmax-text-muted)]">
                #{card.code}
              </span>
            </div>
            <GripVertical className="h-4 w-4 shrink-0 text-[var(--gmax-text-muted)]/60 transition-colors group-hover:text-[var(--gmax-text-muted)]" />
          </div>

          {/* Title & concise description */}
          <div className="space-y-1.5">
            <h4 className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-[var(--gmax-text)] transition-colors group-hover:text-[var(--gmax-blue)]">
              {card.title}
            </h4>
            {plainDescription && (
              <p className="line-clamp-2 text-xs leading-relaxed text-[var(--gmax-text-muted)]">
                {plainDescription}
              </p>
            )}
          </div>

          {/* Inline image thumbnail preview */}
          {firstImageUrl && (
            <div className="relative overflow-hidden rounded-xl border border-[var(--gmax-border)] bg-[var(--gmax-bg)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={firstImageUrl}
                alt="Print anexado"
                loading="lazy"
                className="h-24 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
              />
              {totalImages > 1 && (
                <span className="absolute right-2 bottom-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  +{totalImages - 1}
                </span>
              )}
            </div>
          )}

          {/* Linked screen pill, Progression Status badge & tags */}
          {(card.screen_name || progressionStatus || (card.tags && card.tags.length > 0)) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {card.screen_name && (
                <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--gmax-border)] bg-[var(--gmax-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--gmax-text)]">
                  <Layers className="h-3 w-3 shrink-0 text-[var(--gmax-blue)]" />
                  <span className="truncate">{card.screen_name}</span>
                </span>
              )}

              {progressionStatus && (
                <Badge
                  variant="outline"
                  className="text-[10.5px] font-semibold"
                  style={{
                    borderColor: `color-mix(in oklab, ${progressionStatus.color} 35%, transparent)`,
                    backgroundColor: `color-mix(in oklab, ${progressionStatus.color} 12%, transparent)`,
                    color: progressionStatus.color,
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: progressionStatus.color }}
                  />
                  <span>{progressionStatus.name}</span>
                </Badge>
              )}

              {card.tags?.slice(0, 3).map((tag) => (
                <Badge
                  key={tag}
                  variant="secondary"
                  className="text-[10.5px] font-medium text-[var(--gmax-text-muted)]"
                >
                  {tag}
                </Badge>
              ))}
            </div>
          )}

          {/* Footer: date, history count, attachments count & developer Avatar */}
          <div className="flex items-center justify-between gap-2 border-t border-[var(--gmax-border)]/70 pt-2.5 text-[11px] text-[var(--gmax-text-muted)]">
            <div className="flex items-center gap-3">
              {dateLabel && (
                <span
                  className="inline-flex items-center gap-1"
                  title="Data registrada"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span className="font-medium">{dateLabel}</span>
                </span>
              )}
              {historyCount > 0 && (
                <span
                  className="inline-flex items-center gap-1"
                  title="Registros no histórico"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span className="font-medium">{historyCount}</span>
                </span>
              )}
              {totalImages > 0 && (
                <span
                  className="inline-flex items-center gap-1"
                  title="Imagens / evidências anexadas"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  <span className="font-medium">{totalImages}</span>
                </span>
              )}
            </div>

            {developer ? (
              <div
                className="flex min-w-0 items-center gap-1.5"
                title={developer.name}
              >
                <span className="max-w-[84px] truncate text-[11px] font-semibold text-[var(--gmax-text)]">
                  {devFirstName}
                </span>
                <Avatar className="h-6 w-6">
                  <AvatarFallback
                    style={{ backgroundColor: developer.avatar_color }}
                    className="text-[9.5px] font-bold text-white"
                  >
                    {developer.name.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </div>
            ) : (
              <span className="text-[11px] italic">Sem Dev</span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
});
