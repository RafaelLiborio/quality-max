"use client";

import React, { useMemo } from "react";
import {
  Bug,
  Calendar,
  CalendarClock,
  ClipboardCheck,
  ExternalLink,
  GitCommitHorizontal,
  Globe,
  GripVertical,
  Layers,
  MessageCircle,
  Monitor,
  Paperclip,
  Plus,
  ShieldCheck,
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
  QA_AUTO_BLOCK_END,
  QA_AUTO_BLOCK_START,
} from "@/lib/board-card-template";
import {
  diffDateKeysDays,
  formatShortDateKeyBr,
  getBrDateKey,
} from "@/lib/qa-dashboard";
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
  childBugs?: QaBoardCard[];
  parentCard?: QaBoardCard | null;
  isPostQaOrDone?: boolean;
  todayDateKey?: string;
  isDragging?: boolean;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, cardId: string) => void;
  onDragEnd: () => void;
  onSelectCard: (card: QaBoardCard) => void;
  onLaunchBug?: (card: QaBoardCard) => void;
}

const EMPTY_CHILD_BUGS: QaBoardCard[] = [];
const DAY_MONTH_FMT = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
});

function extractMediaDedupeKey(raw: string): string {
  if (!raw) return "";
  if (raw.startsWith("azure:")) return raw.toLowerCase();
  let candidate = raw;
  if (raw.includes("/api/azure-devops/attachment")) {
    const matchUrl = raw.match(/[?&]url=([^&]+)/);
    if (matchUrl?.[1]) {
      try {
        candidate = decodeURIComponent(matchUrl[1]);
      } catch {
        candidate = matchUrl[1];
      }
    }
  }
  const guidMatch = candidate.match(/\/_apis\/wit\/attachments\/([0-9a-f-]+)/i);
  if (guidMatch?.[1]) return `azure:${guidMatch[1].toLowerCase()}`;
  return raw;
}

function formatDayMonth(iso?: string | null): string {
  if (!iso) return "";
  try {
    return DAY_MONTH_FMT.format(new Date(iso));
  } catch {
    return "";
  }
}

export const BoardCardItem = React.memo(function BoardCardItem({
  card,
  developer,
  progressionStatus,
  childBugs = EMPTY_CHILD_BUGS,
  parentCard = null,
  isPostQaOrDone = false,
  todayDateKey,
  isDragging,
  onDragStart,
  onDragEnd,
  onSelectCard,
  onLaunchBug,
}: BoardCardItemProps) {
  const typeMeta = BOARD_TYPE_META[card.work_item_type];
  const attachments = card.attachments ?? [];
  const qaFirstName = card.qa_responsible_name?.trim().split(/\s+/)[0] ?? "";
  const isChildBug =
    card.work_item_type === "bug" &&
    Boolean(card.parent_card_id || card.azure_parent_work_item_id != null);

  const inlineImages = useMemo(
    () => extractDescriptionImages(card.description),
    [card.description]
  );
  const plainDescription = useMemo(() => {
    const raw = stripDescriptionImages(card.description);
    return raw
      .replaceAll(QA_AUTO_BLOCK_START, "")
      .replaceAll(QA_AUTO_BLOCK_END, "")
      .replace(/\n{2,}/g, "\n")
      .trim();
  }, [card.description]);

  const checklistProgress = useMemo(() => {
    const lists = card.card_checklists ?? [];
    if (lists.length === 0) return null;
    let total = 0;
    let done = 0;
    for (const ck of lists) {
      for (const it of ck.items ?? []) {
        const optLen = it.options?.length ?? 0;
        if (optLen > 0) {
          total += optLen;
          done += (it.checked_options ?? []).length;
        } else {
          total += 1;
          if ((it.checked_options ?? []).includes(0)) done += 1;
        }
      }
    }
    return total > 0 ? { done, total } : null;
  }, [card.card_checklists]);

  const imageAttachments = useMemo(
    () =>
      attachments.filter(
        (a) => a.file_type === "image" || a.mime_type?.startsWith("image/")
      ),
    [attachments]
  );

  const firstImageUrl = inlineImages[0] ?? imageAttachments[0]?.public_url;

  const totalImages = useMemo(() => {
    const keys = new Set<string>();
    for (const imgUrl of inlineImages) {
      const k = extractMediaDedupeKey(imgUrl);
      if (k) keys.add(k);
    }
    for (const att of attachments) {
      const k = extractMediaDedupeKey(
        att.storage_path?.startsWith("azure:")
          ? att.storage_path
          : att.public_url
      );
      if (k) keys.add(k);
    }
    return keys.size;
  }, [inlineImages, attachments]);
  const historyCount = card.history?.length ?? 0;
  const dateLabel = formatDayMonth(card.occurred_at || card.created_at);
  const devFirstName = developer?.name.trim().split(/\s+/)[0] ?? "";
  const dueDateKey = card.due_date ? card.due_date.slice(0, 10) : "";
  const dueOverdueDays =
    dueDateKey && card.due_date_owner === "qa" && !isPostQaOrDone
      ? diffDateKeysDays(todayDateKey || getBrDateKey(new Date()), dueDateKey)
      : 0;

  const TypeIcon =
    card.work_item_type === "bug"
      ? Bug
      : card.work_item_type === "alteracao"
      ? GitCommitHorizontal
      : card.work_item_type === "melhoria"
      ? Sparkles
      : Wrench;

  const hasQaMeta =
    (card.screen_types?.length ?? 0) > 0 ||
    (card.browsers?.length ?? 0) > 0 ||
    Boolean(checklistProgress);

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
        "group cursor-grab bg-[var(--gmax-surface)] transition-[transform,border-color,box-shadow,opacity] duration-200 select-none active:cursor-grabbing",
        "[content-visibility:auto] [contain-intrinsic-size:auto_220px]",
        "hover:-translate-y-0.5 hover:border-[var(--gmax-blue)]/65 hover:shadow-md",
        isDragging && "scale-[0.97] opacity-45"
      )}
    >
      <CardContent className="p-4">
        <div className="space-y-3">
          {/* Top row: work item badge + #code + DevOps badge + GripVertical */}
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
              {card.azure_work_item_id != null &&
                (card.azure_work_item_url ? (
                  <a
                    href={card.azure_work_item_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title="Abrir Work Item no Azure DevOps"
                    className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                  >
                    <span>DevOps #{card.azure_work_item_id}</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                    DevOps #{card.azure_work_item_id}
                  </span>
                ))}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {onLaunchBug && !isChildBug && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onLaunchBug(card);
                  }}
                  title="Lançar Bug vinculado a este card (igual ao Add Bug no DevOps)"
                  className="inline-flex items-center gap-0.5 rounded-md border border-rose-200/80 bg-rose-50/90 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300"
                >
                  <Plus className="h-2.5 w-2.5" />
                  <span>Bug</span>
                </button>
              )}
              <GripVertical className="h-4 w-4 shrink-0 text-[var(--gmax-text-muted)]/60 transition-colors group-hover:text-[var(--gmax-text-muted)]" />
            </div>
          </div>

          {/* Badge de Card Pai quando um Child Bug é exibido */}
          {isChildBug && (parentCard || card.azure_parent_work_item_id != null) && (
            <div className="flex items-center gap-1.5 rounded-lg border border-rose-200/70 bg-rose-50/50 px-2 py-1 text-[10.5px] font-semibold text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-300">
              <Bug className="h-3 w-3 shrink-0" />
              <span className="truncate">
                Bug do card{" "}
                {parentCard
                  ? `#${parentCard.code} — ${parentCard.title}`
                  : `DevOps #${card.azure_parent_work_item_id}`}
              </span>
            </div>
          )}

          {/* Title & concise description */}
          <div className="space-y-1.5">
            <h4 className="line-clamp-2 break-words text-[13.5px] font-semibold leading-snug text-[var(--gmax-text)] transition-colors group-hover:text-[var(--gmax-blue)]">
              {card.title}
            </h4>
            {plainDescription && (
              <p className="line-clamp-2 break-words text-xs leading-relaxed text-[var(--gmax-text-muted)]">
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
                decoding="async"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.retried === "1") return;
                  if (firstImageUrl.startsWith("data:")) return;
                  img.dataset.retried = "1";
                  img.src = `${firstImageUrl}${firstImageUrl.includes("?") ? "&" : "?"}_r=${Date.now()}`;
                }}
                className="h-24 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
              />
              {totalImages > 1 && (
                <span className="absolute right-2 bottom-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  +{totalImages - 1}
                </span>
              )}
            </div>
          )}

          {/* Ambiente de Teste & Checklist pills */}
          {hasQaMeta && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              {(card.screen_types?.length ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gmax-surface-muted)] px-1.5 py-0.5 font-medium text-[var(--gmax-text)]">
                  <Monitor className="h-3 w-3 text-[var(--gmax-blue)]" />
                  <span>{card.screen_types?.join(", ")}</span>
                </span>
              )}
              {(card.browsers?.length ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gmax-surface-muted)] px-1.5 py-0.5 font-medium text-[var(--gmax-text)]">
                  <Globe className="h-3 w-3 text-[var(--gmax-blue)]" />
                  <span>{card.browsers?.join(", ")}</span>
                </span>
              )}
              {checklistProgress && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                  <ClipboardCheck className="h-3 w-3" />
                  <span>
                    {checklistProgress.done}/{checklistProgress.total}
                  </span>
                </span>
              )}
            </div>
          )}

          {/* Linked screen pill, QA Responsável, Progression Status badge & tags */}
          {(card.screen_name ||
            qaFirstName ||
            progressionStatus ||
            (card.tags && card.tags.length > 0)) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {card.screen_name && (
                <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--gmax-border)] bg-[var(--gmax-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--gmax-text)]">
                  <Layers className="h-3 w-3 shrink-0 text-[var(--gmax-blue)]" />
                  <span className="truncate">{card.screen_name}</span>
                </span>
              )}

              {qaFirstName && (
                <span
                  title={`QA Responsável: ${card.qa_responsible_name}`}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  <ShieldCheck className="h-3 w-3 shrink-0" />
                  <span>QA: {qaFirstName}</span>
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

          {/* Lista aninhada de Child Bugs vinculados ao card (padrão Azure DevOps) */}
          {childBugs.length > 0 && (
            <div className="space-y-1 rounded-xl border border-rose-200/70 bg-rose-50/45 p-2 dark:border-rose-900/60 dark:bg-rose-950/25">
              <div className="flex items-center justify-between px-1 text-[10px] font-extrabold tracking-wide text-rose-700 uppercase dark:text-rose-300">
                <span className="inline-flex items-center gap-1">
                  <Bug className="h-3 w-3" />
                  <span>Bugs ({childBugs.length})</span>
                </span>
              </div>
              <div className="space-y-1">
                {childBugs.map((bug) => (
                  <button
                    key={bug.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCard(bug);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-rose-200/60 bg-[var(--gmax-surface)] px-2 py-1 text-left text-[11px] transition-colors hover:border-rose-400 hover:bg-rose-50/40 dark:border-rose-800/50"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                      <span className="font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400">
                        {bug.azure_work_item_id != null
                          ? `#${bug.azure_work_item_id}`
                          : `#${bug.code}`}
                      </span>
                      <span className="truncate font-medium text-[var(--gmax-text)]">
                        {bug.title}
                      </span>
                    </div>
                    <span className="shrink-0 rounded bg-[var(--gmax-surface-muted)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--gmax-text-muted)]">
                      {bug.azure_state || "New"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Footer: date, history count, attachments count & developer Avatar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--gmax-border)]/70 pt-2.5 text-[11px] text-[var(--gmax-text-muted)]">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {dateLabel && (
                <span
                  className="inline-flex items-center gap-1"
                  title="Data registrada"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span className="font-medium">{dateLabel}</span>
                </span>
              )}
              {dueDateKey && (
                <span
                  title={`Prazo de entrega (${
                    card.due_date_owner === "dev" ? "Dev" : "QA"
                  })`}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-bold",
                    dueOverdueDays >= 1
                      ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                      : card.due_date_owner === "qa"
                      ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                      : "bg-[var(--gmax-surface-muted)] text-[var(--gmax-text-muted)]"
                  )}
                >
                  <CalendarClock className="h-3 w-3 shrink-0" />
                  <span>
                    {dueOverdueDays >= 1
                      ? `Crítico +${dueOverdueDays}d`
                      : `${card.due_date_owner === "dev" ? "Dev" : "QA"} ${formatShortDateKeyBr(dueDateKey)}`}
                  </span>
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
                className="ml-auto flex shrink-0 items-center gap-1.5"
                title={developer.name}
              >
                <span className="max-w-[92px] truncate text-[11px] font-semibold text-[var(--gmax-text)]">
                  {devFirstName}
                </span>
                <Avatar className="h-6 w-6 shrink-0">
                  <AvatarFallback
                    style={{ backgroundColor: developer.avatar_color }}
                    className="text-[9.5px] font-bold text-white"
                  >
                    {developer.name.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </div>
            ) : (
              <span className="ml-auto shrink-0 text-[11px] italic">Sem Dev</span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
});
