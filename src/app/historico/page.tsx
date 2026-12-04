"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FilterX,
  GitCommitHorizontal,
  History,
  Layers,
  RefreshCw,
  Search,
  SquareKanban,
  X,
} from "lucide-react";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { BoardCardDrawer } from "@/components/boards/BoardCardDrawer";
import { RetentionConfigModal } from "@/components/qa/RetentionConfigModal";
import { useQa } from "@/context/QaContext";
import {
  extractDescriptionImages,
  fetchBoardData,
  getBoardMemoryCache,
  setBoardMemoryCache,
  stripDescriptionImages,
} from "@/lib/board-api";
import { fetchAllScreenReviewHistory } from "@/lib/qa-api";
import {
  describeBoardRetention,
  describeScreenRetention,
  getStartOfCurrentWeekMs,
  isBoardCardExpired,
  isScreenReviewExpired,
} from "@/lib/retention";
import {
  BOARD_TYPE_META,
  QA_STATUS_META,
  type QaBoardCard,
  type QaBoardColumn,
  type QaScreenReviewHistory,
} from "@/lib/types";
import { cn, formatDateTimeBr, matchesSearchQuery } from "@/lib/utils";

type HistoryTab = "all" | "boards" | "screens";
type ArchiveFilter = "all" | "archived" | "active";
type DatePreset = "all" | "today" | "7d" | "last_week" | "30d" | "custom";

type UnifiedHistoryItem =
  | {
      kind: "board";
      id: string;
      timestampMs: number;
      occurredAt: string;
      archived: boolean;
      screenKey: string;
      screenName: string;
      moduleName: string;
      developerId: string | null;
      title: string;
      description: string;
      card: QaBoardCard;
      columnTitle: string;
    }
  | {
      kind: "screen";
      id: string;
      timestampMs: number;
      occurredAt: string;
      archived: boolean;
      screenKey: string;
      screenName: string;
      moduleName: string;
      developerId: string | null;
      historyRow: QaScreenReviewHistory;
    };

const PAGE_SIZE = 25;

function HistoricoGeralInner() {
  const searchParams = useSearchParams();
  const initialScreen = searchParams.get("screen") ?? "";
  const initialTabParam = searchParams.get("tab");
  const initialTab: HistoryTab =
    initialTabParam === "boards" || initialTabParam === "screens"
      ? initialTabParam
      : "all";

  const {
    developers,
    screenReviews,
    allScreens,
    getScreenProgressionStatus,
    retentionSettings,
    notify,
  } = useQa();

  const cachedBoard = getBoardMemoryCache();
  const [loading, setLoading] = useState(!cachedBoard);
  const [columns, setColumns] = useState<QaBoardColumn[]>(
    cachedBoard?.columns ?? []
  );
  const [cards, setCards] = useState<QaBoardCard[]>(cachedBoard?.cards ?? []);
  const [screenHistoryRows, setScreenHistoryRows] = useState<
    QaScreenReviewHistory[]
  >([]);

  const [tab, setTab] = useState<HistoryTab>(initialTab);
  const [search, setSearch] = useState("");
  const [screenFilter, setScreenFilter] = useState(initialScreen);
  const [devFilter, setDevFilter] = useState("all");
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>("all");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const [configOpen, setConfigOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [drawerCardId, setDrawerCardId] = useState<string | null>(null);

  useEffect(() => {
    if (initialScreen) setScreenFilter(initialScreen);
  }, [initialScreen]);

  useEffect(() => {
    if (initialTabParam === "boards" || initialTabParam === "screens") {
      setTab(initialTabParam);
    }
  }, [initialTabParam]);

  const loadAllHistory = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const [boardData, revHistory] = await Promise.all([
          fetchBoardData(),
          fetchAllScreenReviewHistory(300),
        ]);
        setBoardMemoryCache(boardData);
        setColumns(boardData.columns);
        setCards(boardData.cards);
        setScreenHistoryRows(revHistory);
      } catch (err) {
        notify(
          err instanceof Error
            ? err.message
            : "Erro ao carregar Histórico Geral.",
          "error"
        );
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    void loadAllHistory(Boolean(cachedBoard));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadAllHistory]);

  const devMap = useMemo(() => {
    const map = new Map<string, (typeof developers)[number]>();
    for (const d of developers) map.set(d.id, d);
    return map;
  }, [developers]);

  const colMap = useMemo(() => {
    const map = new Map<string, QaBoardColumn>();
    for (const c of columns) map.set(c.id, c);
    return map;
  }, [columns]);

  const reviewById = useMemo(() => {
    const map = new Map<string, (typeof screenReviews)[number]>();
    for (const r of screenReviews) map.set(r.id, r);
    return map;
  }, [screenReviews]);

  // Latest history id per screen_review_id
  const latestHistoryIdByReview = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of screenHistoryRows) {
      if (!map.has(h.screen_review_id)) {
        map.set(h.screen_review_id, h.id);
      }
    }
    return map;
  }, [screenHistoryRows]);

  const unifiedItems = useMemo<UnifiedHistoryItem[]>(() => {
    const items: UnifiedHistoryItem[] = [];

    for (const c of cards) {
      const occurredAt = c.occurred_at || c.created_at;
      const ms = new Date(occurredAt).getTime();
      items.push({
        kind: "board",
        id: `board-${c.id}`,
        timestampMs: Number.isFinite(ms) ? ms : 0,
        occurredAt,
        archived: isBoardCardExpired(c, retentionSettings),
        screenKey: c.screen_key ?? "",
        screenName: c.screen_name || "Geral",
        moduleName: c.module_name || "",
        developerId: c.developer_id,
        title: c.title,
        description: c.description,
        card: c,
        columnTitle: colMap.get(c.column_id)?.title ?? "",
      });
    }

    for (const h of screenHistoryRows) {
      const review = reviewById.get(h.screen_review_id);
      const isLatest = latestHistoryIdByReview.get(h.screen_review_id) === h.id;
      const archived =
        !review ||
        !isLatest ||
        isScreenReviewExpired(review, retentionSettings);
      const ms = new Date(h.created_at).getTime();
      items.push({
        kind: "screen",
        id: `screen-${h.id}`,
        timestampMs: Number.isFinite(ms) ? ms : 0,
        occurredAt: h.created_at,
        archived,
        screenKey: review?.screen_key ?? "",
        screenName: review?.screen_name ?? "Tela removida",
        moduleName: review?.module_name ?? "",
        developerId: h.developer_id,
        historyRow: h,
      });
    }

    items.sort((a, b) => b.timestampMs - a.timestampMs);
    return items;
  }, [
    cards,
    screenHistoryRows,
    retentionSettings,
    colMap,
    reviewById,
    latestHistoryIdByReview,
  ]);

  const counts = useMemo(() => {
    let archived = 0;
    let boardCount = 0;
    let screenCount = 0;
    for (const it of unifiedItems) {
      if (it.archived) archived++;
      if (it.kind === "board") boardCount++;
      else screenCount++;
    }
    return {
      total: unifiedItems.length,
      archived,
      boardCount,
      screenCount,
    };
  }, [unifiedItems]);

  const filteredItems = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const weekStartMs = getStartOfCurrentWeekMs(now);
    const prevWeekStartMs = weekStartMs - 7 * 86400000;

    let minMs: number | null = null;
    let maxMs: number | null = null;

    if (datePreset === "today") {
      minMs = startOfToday;
    } else if (datePreset === "7d") {
      minMs = now.getTime() - 7 * 86400000;
    } else if (datePreset === "last_week") {
      minMs = prevWeekStartMs;
      maxMs = weekStartMs - 1;
    } else if (datePreset === "30d") {
      minMs = now.getTime() - 30 * 86400000;
    } else if (datePreset === "custom") {
      if (customFrom) {
        const d = new Date(`${customFrom}T00:00:00`).getTime();
        if (Number.isFinite(d)) minMs = d;
      }
      if (customTo) {
        const d = new Date(`${customTo}T23:59:59.999`).getTime();
        if (Number.isFinite(d)) maxMs = d;
      }
    }

    return unifiedItems.filter((it) => {
      if (tab === "boards" && it.kind !== "board") return false;
      if (tab === "screens" && it.kind !== "screen") return false;
      if (archiveFilter === "archived" && !it.archived) return false;
      if (archiveFilter === "active" && it.archived) return false;
      if (screenFilter && it.screenKey !== screenFilter) return false;
      if (devFilter === "none" && it.developerId !== null) return false;
      if (
        devFilter !== "all" &&
        devFilter !== "none" &&
        it.developerId !== devFilter
      ) {
        return false;
      }
      if (minMs !== null && it.timestampMs < minMs) return false;
      if (maxMs !== null && it.timestampMs > maxMs) return false;

      if (search.trim()) {
        const devName = it.developerId
          ? devMap.get(it.developerId)?.name ?? ""
          : "";
        if (it.kind === "board") {
          return matchesSearchQuery(
            search,
            it.title,
            it.description,
            it.screenName,
            `#${it.card.code}`,
            devName
          );
        }
        return matchesSearchQuery(
          search,
          it.screenName,
          it.moduleName,
          it.historyRow.notes || "",
          devName
        );
      }

      return true;
    });
  }, [
    unifiedItems,
    tab,
    archiveFilter,
    screenFilter,
    devFilter,
    datePreset,
    customFrom,
    customTo,
    search,
    devMap,
  ]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit]
  );

  const screenOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Todas as telas" },
      ...allScreens.map((s) => ({
        value: s.screenKey,
        label: s.label,
        description: s.moduleName,
      })),
    ],
    [allScreens]
  );

  const devOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Todos os Devs" },
      ...developers.map((d) => ({
        value: d.id,
        label: d.name,
        avatarText: d.name.slice(0, 2).toUpperCase(),
        avatarColor: d.avatar_color,
      })),
      { value: "none", label: "Sem Dev atribuído" },
    ],
    [developers]
  );

  const archiveOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Todos (Ativos + Arquivados)" },
      { value: "archived", label: "Somente Arquivados" },
      { value: "active", label: "Somente Ativos" },
    ],
    []
  );

  const datePresetOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Qualquer data" },
      { value: "today", label: "Hoje" },
      { value: "7d", label: "Últimos 7 dias" },
      { value: "last_week", label: "Semana passada" },
      { value: "30d", label: "Últimos 30 dias" },
      { value: "custom", label: "Período personalizado" },
    ],
    []
  );

  const hasFilters =
    Boolean(search) ||
    Boolean(screenFilter) ||
    devFilter !== "all" ||
    archiveFilter !== "all" ||
    datePreset !== "all";

  const clearFilters = () => {
    setSearch("");
    setScreenFilter("");
    setDevFilter("all");
    setArchiveFilter("all");
    setDatePreset("all");
    setCustomFrom("");
    setCustomTo("");
    setVisibleLimit(PAGE_SIZE);
  };

  const drawerCard = useMemo(
    () =>
      drawerCardId ? cards.find((c) => c.id === drawerCardId) ?? null : null,
    [cards, drawerCardId]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <History className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-extrabold text-[var(--gmax-text)] sm:text-2xl">
                Histórico Geral
              </h1>
              <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--gmax-blue)]">
                {counts.total} registro(s)
              </span>
              {counts.archived > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  <Archive className="h-3 w-3" />
                  <span>{counts.archived} arquivado(s)</span>
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--gmax-text-muted)]">
              Telas: <strong>{describeScreenRetention(retentionSettings)}</strong>{" "}
              • Boards:{" "}
              <strong>{describeBoardRetention(retentionSettings)}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setConfigOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-3.5 text-xs font-bold text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
          >
            <CalendarClock className="h-4 w-4" />
            <span>Configurar Prazos &amp; Datas</span>
          </button>

          <button
            type="button"
            onClick={() => void loadAllHistory(false)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3.5 text-xs font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
            title="Atualizar histórico"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Tabs + Filtros */}
      <div className="space-y-3 rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-[var(--gmax-bg)] p-1">
            {(
              [
                { key: "all", label: `Todos (${counts.total})` },
                {
                  key: "boards",
                  label: `Cards do Board (${counts.boardCount})`,
                },
                {
                  key: "screens",
                  label: `Verificações das Telas (${counts.screenCount})`,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setVisibleLimit(PAGE_SIZE);
                }}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  tab === item.key
                    ? "bg-[var(--gmax-blue)] text-white shadow-2xs"
                    : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
            >
              <FilterX className="h-3.5 w-3.5" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar título, #ID, tela ou dev..."
              className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-bg)] py-1.5 pr-7 pl-9 text-xs text-[var(--gmax-text)] outline-none focus:border-[var(--gmax-blue)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <CustomSelect
            size="sm"
            value={screenFilter}
            onChange={setScreenFilter}
            options={screenOptions}
            placeholder="Todas as telas"
          />

          <CustomSelect
            size="sm"
            value={devFilter}
            onChange={setDevFilter}
            options={devOptions}
            placeholder="Todos os Devs"
          />

          <CustomSelect
            size="sm"
            value={archiveFilter}
            onChange={(v) => setArchiveFilter(v as ArchiveFilter)}
            options={archiveOptions}
            searchable={false}
          />

          <CustomSelect
            size="sm"
            value={datePreset}
            onChange={(v) => setDatePreset(v as DatePreset)}
            options={datePresetOptions}
            searchable={false}
          />
        </div>

        {datePreset === "custom" && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-[var(--gmax-bg)]/50 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-[var(--gmax-text)]">
              Período:
            </span>
            <label className="flex items-center gap-1.5 text-[var(--gmax-text-muted)]">
              <span>De</span>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1 text-xs text-[var(--gmax-text)]"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[var(--gmax-text-muted)]">
              <span>Até</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1 text-xs text-[var(--gmax-text)]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Feed Cronológico */}
      {loading && unifiedItems.length === 0 ? (
        <div className="rounded-2xl border bg-[var(--gmax-surface)] p-10 text-center text-sm text-[var(--gmax-text-muted)]">
          Carregando Histórico Geral...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-[var(--gmax-surface)] py-14 text-center">
          <History className="mb-2.5 h-9 w-9 text-[var(--gmax-text-muted)]/60" />
          <p className="text-sm font-bold text-[var(--gmax-text)]">
            Nenhum registro encontrado
          </p>
          <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
            Ajuste os filtros ou salve uma verificação de tela / card no Board.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const dev = item.developerId
              ? devMap.get(item.developerId) ?? null
              : null;

            if (item.kind === "board") {
              const typeMeta = BOARD_TYPE_META[item.card.work_item_type];
              const imgs = extractDescriptionImages(item.description);
              const plain = stripDescriptionImages(item.description);
              const progStatus = item.screenKey
                ? getScreenProgressionStatus(item.screenKey)
                : null;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-2xs transition-colors hover:border-[var(--gmax-blue)]/60"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "rounded-md border px-2 py-0.5 text-[11px] font-bold",
                            typeMeta.badgeClass
                          )}
                        >
                          {typeMeta.label}
                        </span>
                        <span className="font-mono text-xs font-bold text-[var(--gmax-text-muted)]">
                          #{item.card.code}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                            item.archived
                              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          )}
                        >
                          {item.archived ? (
                            <Archive className="h-3 w-3" />
                          ) : (
                            <SquareKanban className="h-3 w-3" />
                          )}
                          <span>{item.archived ? "Arquivado" : "No Board"}</span>
                        </span>
                        {item.columnTitle && (
                          <span className="rounded-md bg-[var(--gmax-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--gmax-text)]">
                            {item.columnTitle}
                          </span>
                        )}
                        {progStatus && (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold"
                            style={{
                              borderColor: `color-mix(in oklab, ${progStatus.color} 35%, transparent)`,
                              backgroundColor: `color-mix(in oklab, ${progStatus.color} 12%, transparent)`,
                              color: progStatus.color,
                            }}
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: progStatus.color }}
                            />
                            <span>{progStatus.name}</span>
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                        {item.title}
                      </h3>

                      {plain && (
                        <p className="line-clamp-3 whitespace-pre-wrap text-xs text-[var(--gmax-text-muted)]">
                          {plain}
                        </p>
                      )}

                      {imgs.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {imgs.slice(0, 4).map((url, idx) => (
                            <button
                              key={`${item.id}-img-${idx}`}
                              type="button"
                              onClick={() => setLightboxUrl(url)}
                              className="overflow-hidden rounded-lg border bg-[var(--gmax-bg)] hover:border-[var(--gmax-blue)]"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={url}
                                alt={`Print ${idx + 1}`}
                                loading="lazy"
                                className="h-16 w-24 object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <span className="text-xs font-medium text-[var(--gmax-text-muted)]">
                        {formatDateTimeBr(item.occurredAt)}
                      </span>
                      {dev && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border bg-[var(--gmax-bg)] py-0.5 pr-2.5 pl-1 text-xs font-semibold text-[var(--gmax-text)]">
                          <span
                            className="flex h-4.5 w-4.5 items-center justify-center rounded-full text-[9px] font-bold text-white"
                            style={{ backgroundColor: dev.avatar_color }}
                          >
                            {dev.name.slice(0, 2).toUpperCase()}
                          </span>
                          <span>{dev.name}</span>
                        </span>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDrawerCardId(item.card.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
                        >
                          <span>Abrir Card</span>
                        </button>
                        {item.screenKey && (
                          <Link
                            href={`/tela?key=${encodeURIComponent(
                              item.screenKey
                            )}`}
                            className="inline-flex items-center gap-1 rounded-xl border bg-[var(--gmax-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                          >
                            <span>{item.screenName}</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const statusMeta = QA_STATUS_META[item.historyRow.status];
            const imgs = extractDescriptionImages(item.historyRow.notes || "");
            const plain = stripDescriptionImages(item.historyRow.notes || "");

            return (
              <div
                key={item.id}
                className="rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-2xs transition-colors hover:border-[var(--gmax-blue)]/60"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <Layers className="h-3 w-3 text-[var(--gmax-blue)]" />
                        <span>Verificação de Tela</span>
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                          statusMeta.badgeClass
                        )}
                      >
                        {statusMeta.label}
                      </span>
                      {item.historyRow.has_changes && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          <GitCommitHorizontal className="h-3 w-3" />
                          <span>Teve alterações</span>
                        </span>
                      )}
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                          item.archived
                            ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        )}
                      >
                        {item.archived ? (
                          <Archive className="h-3 w-3" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        <span>
                          {item.archived ? "Arquivado" : "Ativo na Tela"}
                        </span>
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                      {item.screenName}
                      {item.moduleName ? (
                        <span className="ml-2 text-xs font-medium text-[var(--gmax-text-muted)]">
                          ({item.moduleName})
                        </span>
                      ) : null}
                    </h3>

                    {plain && (
                      <p className="line-clamp-3 whitespace-pre-wrap text-xs text-[var(--gmax-text-muted)]">
                        {plain}
                      </p>
                    )}

                    {imgs.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {imgs.slice(0, 4).map((url, idx) => (
                          <button
                            key={`${item.id}-img-${idx}`}
                            type="button"
                            onClick={() => setLightboxUrl(url)}
                            className="overflow-hidden rounded-lg border bg-[var(--gmax-bg)] hover:border-[var(--gmax-blue)]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Print ${idx + 1}`}
                              loading="lazy"
                              className="h-16 w-24 object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span className="text-xs font-medium text-[var(--gmax-text-muted)]">
                      {formatDateTimeBr(item.occurredAt)}
                    </span>
                    {dev && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border bg-[var(--gmax-bg)] py-0.5 pr-2.5 pl-1 text-xs font-semibold text-[var(--gmax-text)]">
                        <span
                          className="flex h-4.5 w-4.5 items-center justify-center rounded-full text-[9px] font-bold text-white"
                          style={{ backgroundColor: dev.avatar_color }}
                        >
                          {dev.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span>{dev.name}</span>
                      </span>
                    )}
                    {item.screenKey && (
                      <Link
                        href={`/tela?key=${encodeURIComponent(item.screenKey)}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
                      >
                        <span>Abrir Tela</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {filteredItems.length > visibleItems.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
                className="rounded-xl border bg-[var(--gmax-surface)] px-5 py-2 text-xs font-bold text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)]"
              >
                Carregar mais ({filteredItems.length - visibleItems.length} restantes)
              </button>
            </div>
          )}
        </div>
      )}

      <RetentionConfigModal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
      />

      <BoardCardDrawer
        open={Boolean(drawerCard)}
        card={drawerCard}
        columns={columns}
        defaultColumnId={columns[0]?.id ?? ""}
        onClose={() => setDrawerCardId(null)}
        onSaved={() => loadAllHistory(true)}
      />

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-6"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Print ampliado"
            className="max-h-[88vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}

export default function HistoricoGeralPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl rounded-2xl border bg-[var(--gmax-surface)] p-10 text-center text-sm text-[var(--gmax-text-muted)]">
          Carregando Histórico Geral...
        </div>
      }
    >
      <HistoricoGeralInner />
    </Suspense>
  );
}
