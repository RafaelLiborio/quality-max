import type { QaBoardCard, QaScreenReview } from "./types";

export type BoardResetMode = "rolling_days" | "calendar_week";

export interface QaRetentionSettings {
  id: string;
  screen_retention_days: number;
  screen_cutoff_at: string | null;
  board_retention_days: number;
  board_reset_mode: BoardResetMode;
  board_cutoff_at: string | null;
  updated_at: string;
}

export const DEFAULT_RETENTION_SETTINGS: QaRetentionSettings = {
  id: "default",
  screen_retention_days: 1,
  screen_cutoff_at: null,
  board_retention_days: 7,
  board_reset_mode: "rolling_days",
  board_cutoff_at: null,
  updated_at: "",
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseValidTimestamp(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function getScreenCutoffTimestamp(
  settings: QaRetentionSettings,
  now: Date = new Date()
): number | null {
  const rollingCutoff =
    settings.screen_retention_days > 0
      ? now.getTime() - settings.screen_retention_days * MS_PER_DAY
      : null;
  const manualCutoff = parseValidTimestamp(settings.screen_cutoff_at);

  if (rollingCutoff !== null && manualCutoff !== null) {
    return Math.max(rollingCutoff, manualCutoff);
  }
  return rollingCutoff ?? manualCutoff;
}

export function hasActiveScreenCardData(
  review: QaScreenReview | undefined | null
): boolean {
  if (!review) return false;
  return (
    review.status !== "pendente" ||
    review.has_changes ||
    Boolean(review.notes?.trim()) ||
    Boolean(review.developer_id)
  );
}

export function isScreenReviewExpired(
  review: QaScreenReview | undefined | null,
  settings: QaRetentionSettings,
  now: Date = new Date()
): boolean {
  if (!review || !hasActiveScreenCardData(review)) return false;
  const cutoff = getScreenCutoffTimestamp(settings, now);
  if (cutoff === null) return false;
  const refMs = parseValidTimestamp(
    review.verified_at || review.updated_at || review.created_at
  );
  if (refMs === null) return false;
  return refMs < cutoff;
}

export function getStartOfCurrentWeekMs(now: Date = new Date()): number {
  const start = new Date(now.getTime());
  const day = start.getDay(); // 0 (Dom) .. 6 (Sáb)
  const diffToMonday = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + diffToMonday);
  start.setHours(0, 0, 0, 0);
  return start.getTime();
}

export function getBoardCutoffTimestamp(
  settings: QaRetentionSettings,
  now: Date = new Date()
): number | null {
  let ruleCutoff: number | null = null;
  if (settings.board_reset_mode === "calendar_week") {
    ruleCutoff = getStartOfCurrentWeekMs(now);
  } else if (settings.board_retention_days > 0) {
    ruleCutoff = now.getTime() - settings.board_retention_days * MS_PER_DAY;
  }

  const manualCutoff = parseValidTimestamp(settings.board_cutoff_at);
  if (ruleCutoff !== null && manualCutoff !== null) {
    return Math.max(ruleCutoff, manualCutoff);
  }
  return ruleCutoff ?? manualCutoff;
}

export function isBoardCardExpired(
  card: QaBoardCard,
  settings: QaRetentionSettings,
  now: Date = new Date(),
  options?: { doneColumnIds?: Set<string> }
): boolean {
  if (
    card.azure_work_item_id != null &&
    !options?.doneColumnIds?.has(card.column_id)
  ) {
    return false;
  }
  const cutoff = getBoardCutoffTimestamp(settings, now);
  if (cutoff === null) return false;
  const refMs = parseValidTimestamp(card.occurred_at || card.created_at);
  if (refMs === null) return false;
  return refMs < cutoff;
}

export function describeScreenRetention(settings: QaRetentionSettings): string {
  const base =
    settings.screen_retention_days > 0
      ? settings.screen_retention_days === 1
        ? "1 dia"
        : `${settings.screen_retention_days} dias`
      : "Sem limpeza automática";
  if (settings.screen_cutoff_at) {
    return `${base} (corte manual ativo)`;
  }
  return base;
}

export function describeBoardRetention(settings: QaRetentionSettings): string {
  const base =
    settings.board_reset_mode === "calendar_week"
      ? "Semana atual (Seg–Dom)"
      : settings.board_retention_days > 0
      ? settings.board_retention_days === 7
        ? "Últimos 7 dias (1 semana)"
        : `Últimos ${settings.board_retention_days} dias`
      : "Sem limpeza automática";
  if (settings.board_cutoff_at) {
    return `${base} (corte manual ativo)`;
  }
  return base;
}
