import type { QaBoardCard, QaBoardColumn } from "./types";

const BR_TIMEZONE = "America/Sao_Paulo";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const BR_DATE_KEY_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: BR_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const MONTH_LABEL_FMT = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function normalizeColTitle(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function isWaitingTestColTitle(title?: string | null): boolean {
  const n = normalizeColTitle(title);
  return /aguardando\s*test/.test(n);
}

export function isInTestColTitle(title?: string | null): boolean {
  const n = normalizeColTitle(title);
  return /^em\s*test/.test(n) || /\bem\s*test/.test(n);
}

export function isApprovedColTitle(title?: string | null): boolean {
  const n = normalizeColTitle(title);
  return /\baprovad/.test(n);
}

export function isRejectedColTitle(title?: string | null): boolean {
  const n = normalizeColTitle(title);
  return /\breprovad/.test(n);
}

export function isPostQaOrDoneCol(col?: QaBoardColumn | null): boolean {
  if (!col) return false;
  if (col.is_done) return true;
  const n = normalizeColTitle(col.title);
  return (
    isApprovedColTitle(col.title) ||
    isRejectedColTitle(col.title) ||
    /validacao\s*po|aguardando\s*publicac|publicad/.test(n)
  );
}

export function getBrDateKey(input: Date | string = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return getBrDateKey(new Date());
  const parts = BR_DATE_KEY_FMT.formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function parseDateKeyToUtcMs(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const ms = parseDateKeyToUtcMs(dateKey) + deltaDays * MS_PER_DAY;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function diffDateKeysDays(laterKey: string, earlierKey: string): number {
  return Math.round(
    (parseDateKeyToUtcMs(laterKey) - parseDateKeyToUtcMs(earlierKey)) /
      MS_PER_DAY
  );
}

export function formatDateKeyBr(dateKey: string): string {
  const [y, m, d] = dateKey.split("-");
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y}`;
}

export function formatShortDateKeyBr(dateKey: string): string {
  const [, m, d] = dateKey.split("-");
  if (!m || !d) return dateKey;
  return `${d}/${m}`;
}

export function getMondayDateKey(dateKey: string): string {
  const dt = new Date(parseDateKeyToUtcMs(dateKey));
  const dayOfWeek = dt.getUTCDay(); // 0=Dom..6=Sab
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return addDaysToDateKey(dateKey, diffToMon);
}

export function getMonthDaysInfo(monthKey: string): {
  year: number;
  month: number;
  daysInMonth: number;
  label: string;
} {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthName = MONTH_LABEL_FMT.format(new Date(Date.UTC(year, month - 1, 15)));
  return {
    year,
    month,
    daysInMonth,
    label: monthName.charAt(0).toUpperCase() + monthName.slice(1),
  };
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  const dt = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}`;
}

export interface TestedCardEvent {
  card: QaBoardCard;
  verdict: "approved" | "rejected";
  testedAt: string;
  dateKey: string;
}

export interface CriticalCardEntry {
  card: QaBoardCard;
  columnTitle: string;
  dueDate: string;
  overdueDays: number;
}

export interface WeeklyDayPoint {
  dateKey: string;
  weekdayShort: string;
  weekdayFull: string;
  shortDate: string;
  total: number;
  approved: number;
  rejected: number;
  items: TestedCardEvent[];
}

export interface MonthlyDayPoint {
  dayNumber: number;
  dateKey: string;
  shortDate: string;
  total: number;
  approved: number;
  rejected: number;
  cumulative: number;
  items: TestedCardEvent[];
}

export interface QaDashboardMetrics {
  todayKey: string;
  selectedDateKey: string;
  weekStartKey: string;
  weekEndKey: string;
  monthKey: string;
  monthLabel: string;
  toTest: {
    count: number;
    inTestCount: number;
    cards: QaBoardCard[];
    inTestCards: QaBoardCard[];
    withQaDeadlineCount: number;
    byType: { bug: number; alteracao: number; melhoria: number; tarefa: number };
  };
  testedDay: {
    totalTested: number;
    approvedCount: number;
    rejectedCount: number;
    approvalRate: number;
    dailyDemandTotal: number;
    completionPct: number;
    items: TestedCardEvent[];
  };
  critical: {
    count: number;
    cards: CriticalCardEntry[];
    dueTodayCards: QaBoardCard[];
    buckets: {
      d1_2: number;
      d3_5: number;
      d6_plus: number;
    };
  };
  weekly: {
    days: WeeklyDayPoint[];
    weekTotal: number;
    weekApproved: number;
    weekRejected: number;
    peakCount: number;
    peakDays: WeeklyDayPoint[];
    avgPerActiveDay: number;
  };
  monthly: {
    days: MonthlyDayPoint[];
    monthTotal: number;
    monthApproved: number;
    monthRejected: number;
    approvalRate: number;
    activeDays: number;
    avgPerActiveDay: number;
    bestDay: MonthlyDayPoint | null;
    currentQueueCount: number;
  };
}

const WEEKDAY_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const WEEKDAY_FULL = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
  "Domingo",
];

export function computeQaDashboardMetrics(params: {
  columns: QaBoardColumn[];
  cards: QaBoardCard[];
  selectedDateKey: string;
  weekRefDateKey?: string;
  monthKey?: string;
  qaFilterEmail?: string;
}): QaDashboardMetrics {
  const {
    columns,
    cards,
    selectedDateKey,
    weekRefDateKey = selectedDateKey,
    monthKey = selectedDateKey.slice(0, 7),
    qaFilterEmail = "all",
  } = params;

  const todayKey = getBrDateKey(new Date());
  const colById = new Map<string, QaBoardColumn>();
  for (const col of columns) colById.set(col.id, col);

  const cardById = new Map<string, QaBoardCard>();
  const cardByAzureId = new Map<number, QaBoardCard>();
  for (const c of cards) {
    cardById.set(c.id, c);
    if (c.azure_work_item_id != null) {
      cardByAzureId.set(c.azure_work_item_id, c);
    }
  }

  const isNestedChildBug = (card: QaBoardCard): boolean => {
    if (card.work_item_type !== "bug") return false;
    if (card.parent_card_id && cardById.has(card.parent_card_id)) return true;
    if (
      card.azure_parent_work_item_id != null &&
      cardByAzureId.has(card.azure_parent_work_item_id)
    ) {
      return true;
    }
    return false;
  };

  const matchesQaFilter = (card: QaBoardCard): boolean => {
    if (!qaFilterEmail || qaFilterEmail === "all") return true;
    const filterNorm = qaFilterEmail.trim().toLowerCase();
    const emailNorm = (card.qa_responsible_email || "").trim().toLowerCase();
    const nameNorm = (card.qa_responsible_name || "").trim().toLowerCase();
    if (filterNorm === "__none__") {
      return !emailNorm && !nameNorm;
    }
    return emailNorm === filterNorm || nameNorm === filterNorm;
  };

  const topLevelCards = cards.filter(
    (c) => !isNestedChildBug(c) && matchesQaFilter(c)
  );

  // 1. Para Testar (Aguardando teste) + Em teste
  const toTestCards: QaBoardCard[] = [];
  const inTestCards: QaBoardCard[] = [];
  const byType = { bug: 0, alteracao: 0, melhoria: 0, tarefa: 0 };
  let withQaDeadlineCount = 0;

  for (const card of topLevelCards) {
    const col = colById.get(card.column_id);
    if (!col) continue;
    if (isWaitingTestColTitle(col.title)) {
      toTestCards.push(card);
      byType[card.work_item_type] = (byType[card.work_item_type] ?? 0) + 1;
      if (card.due_date && card.due_date_owner === "qa") {
        withQaDeadlineCount++;
      }
    } else if (isInTestColTitle(col.title)) {
      inTestCards.push(card);
    }
  }

  // 2. Eventos Testados (Em teste -> Aprovado | Reprovado) agrupados por (dateKey, cardId)
  // Considera apenas topLevelCards para não duplicar contabilização quando child bugs acompanham o card pai
  const dailyCardEventMap = new Map<string, Map<string, TestedCardEvent>>();

  for (const card of topLevelCards) {
    const history = [...(card.history ?? [])].sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    for (const h of history) {
      if (h.action !== "movido") continue;

      const fromInTest = isInTestColTitle(h.from_column_title);
      const fromVerdict =
        isApprovedColTitle(h.from_column_title) ||
        isRejectedColTitle(h.from_column_title);
      const toApp = isApprovedColTitle(h.to_column_title);
      const toRej = isRejectedColTitle(h.to_column_title);
      const toBackToQueue =
        isInTestColTitle(h.to_column_title) ||
        isWaitingTestColTitle(h.to_column_title);

      const dateKey = getBrDateKey(h.created_at);

      if ((fromInTest || fromVerdict) && (toApp || toRej)) {
        let dayMap = dailyCardEventMap.get(dateKey);
        if (!dayMap) {
          dayMap = new Map<string, TestedCardEvent>();
          dailyCardEventMap.set(dateKey, dayMap);
        }
        dayMap.set(card.id, {
          card,
          verdict: toApp ? "approved" : "rejected",
          testedAt: h.created_at,
          dateKey,
        });
      } else if (fromVerdict && toBackToQueue) {
        const dayMap = dailyCardEventMap.get(dateKey);
        if (dayMap) {
          dayMap.delete(card.id);
        }
      }
    }
  }

  const getEventsForDate = (dateKey: string): TestedCardEvent[] => {
    const map = dailyCardEventMap.get(dateKey);
    if (!map) return [];
    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.testedAt).getTime() - new Date(a.testedAt).getTime()
    );
  };

  const testedItemsToday = getEventsForDate(selectedDateKey);
  const approvedCount = testedItemsToday.filter(
    (e) => e.verdict === "approved"
  ).length;
  const rejectedCount = testedItemsToday.filter(
    (e) => e.verdict === "rejected"
  ).length;
  const totalTested = testedItemsToday.length;
  const approvalRate =
    totalTested > 0 ? Math.round((approvedCount / totalTested) * 100) : 0;

  const isViewingToday = selectedDateKey === todayKey;
  const dailyDemandTotal = isViewingToday
    ? totalTested + inTestCards.length + toTestCards.length
    : totalTested;
  const completionPct =
    dailyDemandTotal > 0
      ? Math.min(100, Math.round((totalTested / dailyDemandTotal) * 100))
      : 0;

  // 3. Crítico (Prazo de entrega vencido com dono = QA, ainda não concluído pelo QA)
  const criticalEntries: CriticalCardEntry[] = [];
  const dueTodayCards: QaBoardCard[] = [];
  const buckets = { d1_2: 0, d3_5: 0, d6_plus: 0 };

  for (const card of topLevelCards) {
    if (!card.due_date || card.due_date_owner !== "qa") continue;
    const col = colById.get(card.column_id);
    if (isPostQaOrDoneCol(col)) continue;

    const dueKey = card.due_date.slice(0, 10);
    const overdueDays = diffDateKeysDays(selectedDateKey, dueKey);
    if (overdueDays >= 1) {
      criticalEntries.push({
        card,
        columnTitle: col?.title ?? "Sem coluna",
        dueDate: dueKey,
        overdueDays,
      });
      if (overdueDays <= 2) buckets.d1_2++;
      else if (overdueDays <= 5) buckets.d3_5++;
      else buckets.d6_plus++;
    } else if (overdueDays === 0) {
      dueTodayCards.push(card);
    }
  }

  criticalEntries.sort((a, b) => b.overdueDays - a.overdueDays);

  // 4. Produtividade da Semana (Seg..Dom)
  const weekStartKey = getMondayDateKey(weekRefDateKey);
  const weekEndKey = addDaysToDateKey(weekStartKey, 6);
  const weekDays: WeeklyDayPoint[] = [];
  let weekTotal = 0;
  let weekApproved = 0;
  let weekRejected = 0;
  let peakCount = 0;
  let activeWeekDays = 0;

  for (let i = 0; i < 7; i++) {
    const dk = addDaysToDateKey(weekStartKey, i);
    const items = getEventsForDate(dk);
    const app = items.filter((e) => e.verdict === "approved").length;
    const rej = items.filter((e) => e.verdict === "rejected").length;
    const total = items.length;
    weekTotal += total;
    weekApproved += app;
    weekRejected += rej;
    if (total > peakCount) peakCount = total;
    if (total > 0) activeWeekDays++;

    weekDays.push({
      dateKey: dk,
      weekdayShort: WEEKDAY_SHORT[i],
      weekdayFull: WEEKDAY_FULL[i],
      shortDate: formatShortDateKeyBr(dk),
      total,
      approved: app,
      rejected: rej,
      items,
    });
  }

  const peakDays =
    peakCount > 0 ? weekDays.filter((d) => d.total === peakCount) : [];
  const avgPerActiveDayWeek =
    activeWeekDays > 0 ? Number((weekTotal / activeWeekDays).toFixed(1)) : 0;

  // 5. Produtividade do Mês (1..N)
  const monthInfo = getMonthDaysInfo(monthKey);
  const monthDays: MonthlyDayPoint[] = [];
  let monthTotal = 0;
  let monthApproved = 0;
  let monthRejected = 0;
  let activeMonthDays = 0;
  let bestDay: MonthlyDayPoint | null = null;

  for (let day = 1; day <= monthInfo.daysInMonth; day++) {
    const dk = `${monthKey}-${String(day).padStart(2, "0")}`;
    const items = getEventsForDate(dk);
    const app = items.filter((e) => e.verdict === "approved").length;
    const rej = items.filter((e) => e.verdict === "rejected").length;
    const total = items.length;
    monthTotal += total;
    monthApproved += app;
    monthRejected += rej;
    if (total > 0) activeMonthDays++;

    const point: MonthlyDayPoint = {
      dayNumber: day,
      dateKey: dk,
      shortDate: `${String(day).padStart(2, "0")}/${String(
        monthInfo.month
      ).padStart(2, "0")}`,
      total,
      approved: app,
      rejected: rej,
      cumulative: monthTotal,
      items,
    };
    monthDays.push(point);

    if (total > 0 && (!bestDay || total > bestDay.total)) {
      bestDay = point;
    }
  }

  const monthApprovalRate =
    monthTotal > 0 ? Math.round((monthApproved / monthTotal) * 100) : 0;
  const avgPerActiveDayMonth =
    activeMonthDays > 0
      ? Number((monthTotal / activeMonthDays).toFixed(1))
      : 0;

  return {
    todayKey,
    selectedDateKey,
    weekStartKey,
    weekEndKey,
    monthKey,
    monthLabel: monthInfo.label,
    toTest: {
      count: toTestCards.length,
      inTestCount: inTestCards.length,
      cards: toTestCards,
      inTestCards,
      withQaDeadlineCount,
      byType,
    },
    testedDay: {
      totalTested,
      approvedCount,
      rejectedCount,
      approvalRate,
      dailyDemandTotal,
      completionPct,
      items: testedItemsToday,
    },
    critical: {
      count: criticalEntries.length,
      cards: criticalEntries,
      dueTodayCards,
      buckets,
    },
    weekly: {
      days: weekDays,
      weekTotal,
      weekApproved,
      weekRejected,
      peakCount,
      peakDays,
      avgPerActiveDay: avgPerActiveDayWeek,
    },
    monthly: {
      days: monthDays,
      monthTotal,
      monthApproved,
      monthRejected,
      approvalRate: monthApprovalRate,
      activeDays: activeMonthDays,
      avgPerActiveDay: avgPerActiveDayMonth,
      bestDay,
      currentQueueCount: toTestCards.length + inTestCards.length,
    },
  };
}
