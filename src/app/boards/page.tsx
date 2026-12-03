"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ChevronDown,
  Clock,
  Columns3,
  History,
  Kanban,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { BoardCardItem } from "@/components/boards/BoardCardItem";
import { BoardCardDrawer } from "@/components/boards/BoardCardDrawer";
import { BoardColumnsConfigDrawer } from "@/components/boards/BoardColumnsConfigDrawer";
import { BoardHistoryView } from "@/components/boards/BoardHistoryView";
import { RetentionConfigModal } from "@/components/qa/RetentionConfigModal";
import {
  fetchBoardData,
  getBoardMemoryCache,
  isBoardCacheFresh,
  moveBoardCard,
  setBoardMemoryCache,
} from "@/lib/board-api";
import { describeBoardRetention, isBoardCardExpired } from "@/lib/retention";
import {
  BOARD_TYPE_META,
  type QaBoardCard,
  type QaBoardColumn,
  type QaBoardLane,
  type QaBoardWorkItemType,
} from "@/lib/types";
import { cn } from "@/lib/utils";

function BoardsWorkspaceInner() {
  const searchParams = useSearchParams();
  const initialScreenParam = searchParams.get("screen") ?? "";

  const { developers, allScreens, retentionSettings, notify } = useQa();
  const initialCache = getBoardMemoryCache();

  const [loading, setLoading] = useState(!initialCache);
  const [columns, setColumns] = useState<QaBoardColumn[]>(
    initialCache?.columns ?? []
  );
  const [lanes, setLanes] = useState<QaBoardLane[]>(initialCache?.lanes ?? []);
  const [cards, setCards] = useState<QaBoardCard[]>(initialCache?.cards ?? []);

  const [viewMode, setViewMode] = useState<"kanban" | "history">("kanban");
  const [collapsedLanes, setCollapsedLanes] = useState<Record<string, boolean>>(
    {}
  );
  const [retentionModalOpen, setRetentionModalOpen] = useState(false);

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [screenFilter, setScreenFilter] = useState(initialScreenParam);
  const [laneFilter, setLaneFilter] = useState("all");
  const [devFilter, setDevFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  // Drag & Drop 2D state (coluna + linha)
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragOverCell, setDragOverCell] = useState<{
    colId: string;
    laneId: string;
  } | null>(null);

  // Modais / Drawers
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [defaultColForNew, setDefaultColForNew] = useState("");
  const [defaultLaneForNew, setDefaultLaneForNew] = useState("");
  const [columnsDrawerOpen, setColumnsDrawerOpen] = useState(false);

  useEffect(() => {
    if (initialScreenParam) {
      setScreenFilter(initialScreenParam);
    }
  }, [initialScreenParam]);

  const loadBoard = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const data = await fetchBoardData();
        setBoardMemoryCache(data);
        setColumns(data.columns);
        setLanes(data.lanes);
        setCards(data.cards);
      } catch (err) {
        notify(
          err instanceof Error ? err.message : "Erro ao carregar boards.",
          "error"
        );
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (isBoardCacheFresh(20000)) return;
    void loadBoard(Boolean(getBoardMemoryCache()));
  }, [loadBoard]);

  const devMap = useMemo(() => {
    const map = new Map<string, (typeof developers)[number]>();
    for (const d of developers) map.set(d.id, d);
    return map;
  }, [developers]);

  const editingCard = useMemo(
    () =>
      editingCardId ? cards.find((c) => c.id === editingCardId) ?? null : null,
    [cards, editingCardId]
  );

  const firstLaneId = lanes[0]?.id ?? "";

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

  const laneFilterOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Todos Status (Linhas)" },
      ...lanes.map((l) => ({
        value: l.id,
        label: l.title,
        avatarText: l.title.slice(0, 1).toUpperCase(),
        avatarColor: l.color,
      })),
    ],
    [lanes]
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
      { value: "none", label: "Sem Dev" },
    ],
    [developers]
  );

  const typeOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Todos os Tipos" },
      ...(Object.keys(BOARD_TYPE_META) as QaBoardWorkItemType[]).map((k) => ({
        value: k,
        label: BOARD_TYPE_META[k].label,
        dotColor: BOARD_TYPE_META[k].dotClass,
      })),
    ],
    []
  );

  const { activeBoardCards, archivedBoardCardsCount } = useMemo(() => {
    const active: QaBoardCard[] = [];
    for (const c of cards) {
      if (!isBoardCardExpired(c, retentionSettings)) {
        active.push(c);
      }
    }
    return {
      activeBoardCards: active,
      archivedBoardCardsCount: cards.length - active.length,
    };
  }, [cards, retentionSettings]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeBoardCards.filter((c) => {
      const effectiveLaneId = c.lane_id ?? firstLaneId;
      if (screenFilter && c.screen_key !== screenFilter) return false;
      if (laneFilter !== "all" && effectiveLaneId !== laneFilter) return false;
      if (devFilter === "none" && c.developer_id !== null) return false;
      if (devFilter !== "all" && devFilter !== "none" && c.developer_id !== devFilter)
        return false;
      if (typeFilter !== "all" && c.work_item_type !== typeFilter) return false;
      if (q) {
        const devName = c.developer_id
          ? devMap.get(c.developer_id)?.name.toLowerCase() ?? ""
          : "";
        return (
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.screen_name.toLowerCase().includes(q) ||
          `#${c.code}`.includes(q) ||
          devName.includes(q)
        );
      }
      return true;
    });
  }, [
    activeBoardCards,
    firstLaneId,
    screenFilter,
    laneFilter,
    devFilter,
    typeFilter,
    searchQuery,
    devMap,
  ]);

  const visibleLanes = useMemo(
    () =>
      laneFilter === "all" ? lanes : lanes.filter((l) => l.id === laneFilter),
    [lanes, laneFilter]
  );

  // Pré-computa contagens e células em uma única passada O(N) para evitar re-cálculos no drag-and-drop
  const { columnCounts, laneCounts, cardsByCell } = useMemo(() => {
    const colMap = new Map<string, number>();
    const laneMap = new Map<string, number>();
    const cellMap = new Map<string, QaBoardCard[]>();

    for (const c of filteredCards) {
      colMap.set(c.column_id, (colMap.get(c.column_id) ?? 0) + 1);
      const effLane = c.lane_id ?? firstLaneId;
      laneMap.set(effLane, (laneMap.get(effLane) ?? 0) + 1);
      const cellKey = `${effLane}:${c.column_id}`;
      const arr = cellMap.get(cellKey);
      if (arr) {
        arr.push(c);
      } else {
        cellMap.set(cellKey, [c]);
      }
    }

    for (const arr of cellMap.values()) {
      if (arr.length > 1) {
        arr.sort((a, b) => a.position - b.position);
      }
    }

    return {
      columnCounts: colMap,
      laneCounts: laneMap,
      cardsByCell: cellMap,
    };
  }, [filteredCards, firstLaneId]);

  const hasActiveFilters =
    Boolean(searchQuery) ||
    Boolean(screenFilter) ||
    laneFilter !== "all" ||
    devFilter !== "all" ||
    typeFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setScreenFilter("");
    setLaneFilter("all");
    setDevFilter("all");
    setTypeFilter("all");
  };

  const openNewCard = useCallback(
    (colId?: string, laneId?: string) => {
      setEditingCardId(null);
      setDefaultColForNew(colId || columns[0]?.id || "");
      setDefaultLaneForNew(laneId || firstLaneId);
      setCardModalOpen(true);
    },
    [columns, firstLaneId]
  );

  const openExistingCard = useCallback(
    (card: QaBoardCard) => {
      setEditingCardId(card.id);
      setDefaultColForNew(card.column_id);
      setDefaultLaneForNew(card.lane_id ?? firstLaneId);
      setCardModalOpen(true);
    },
    [firstLaneId]
  );

  const toggleLaneCollapse = (laneId: string) => {
    setCollapsedLanes((prev) => ({ ...prev, [laneId]: !prev[laneId] }));
  };

  const handleDragStart = useCallback(
    (e: React.DragEvent<HTMLDivElement>, cardId: string) => {
      setDragCardId(cardId);
      e.dataTransfer.setData("text/plain", cardId);
      e.dataTransfer.effectAllowed = "move";
    },
    []
  );

  const handleDragEnd = useCallback(() => {
    setDragCardId(null);
    setDragOverCell(null);
  }, []);

  const handleCloseCardModal = useCallback(() => {
    setCardModalOpen(false);
  }, []);

  const handleCloseColumnsDrawer = useCallback(() => {
    setColumnsDrawerOpen(false);
  }, []);

  const handleBoardReload = useCallback(
    () => loadBoard(true),
    [loadBoard]
  );

  const handleDropOnCell = async (
    e: React.DragEvent<HTMLDivElement>,
    targetColumnId: string,
    targetLaneId: string
  ) => {
    e.preventDefault();
    const cardId = dragCardId || e.dataTransfer.getData("text/plain");
    setDragCardId(null);
    setDragOverCell(null);
    if (!cardId) return;

    const movingCard = cards.find((c) => c.id === cardId);
    if (!movingCard) return;

    const currentLaneId = movingCard.lane_id ?? firstLaneId;
    if (
      movingCard.column_id === targetColumnId &&
      currentLaneId === targetLaneId
    ) {
      return;
    }

    const fromCol = columns.find((c) => c.id === movingCard.column_id);
    const toCol = columns.find((c) => c.id === targetColumnId);
    const fromLane = lanes.find((l) => l.id === currentLaneId);
    const toLane = lanes.find((l) => l.id === targetLaneId);
    if (!toCol || !toLane) return;

    const targetCellCards = cards
      .filter(
        (c) =>
          c.column_id === targetColumnId &&
          (c.lane_id ?? firstLaneId) === targetLaneId &&
          c.id !== movingCard.id
      )
      .sort((a, b) => a.position - b.position);
    const nextCellIds = [movingCard.id, ...targetCellCards.map((c) => c.id)];

    const colChanged = movingCard.column_id !== targetColumnId;
    const laneChanged = currentLaneId !== targetLaneId;
    const summaryParts: string[] = [];
    if (colChanged) {
      summaryParts.push(`Coluna: "${fromCol?.title ?? ""}" → "${toCol.title}"`);
    }
    if (laneChanged) {
      summaryParts.push(`Status: "${fromLane?.title ?? ""}" → "${toLane.title}"`);
    }

    const optimisticHistoryEntry = {
      id: `opt-${Date.now()}`,
      card_id: movingCard.id,
      action: "movido",
      summary: summaryParts.join(" • "),
      from_column_title: colChanged ? fromCol?.title ?? null : null,
      to_column_title: colChanged ? toCol.title : null,
      from_lane_title: laneChanged ? fromLane?.title ?? null : null,
      to_lane_title: laneChanged ? toLane.title : null,
      developer_id: movingCard.developer_id,
      changed_by: "QA",
      created_at: new Date().toISOString(),
    };

    const nextCards = cards.map((c) =>
      c.id === movingCard.id
        ? {
            ...c,
            column_id: targetColumnId,
            lane_id: targetLaneId,
            position: 1,
            history: [optimisticHistoryEntry, ...(c.history ?? [])],
          }
        : c
    );
    setCards(nextCards);
    const cachedBoard = getBoardMemoryCache();
    if (cachedBoard) {
      setBoardMemoryCache({ ...cachedBoard, cards: nextCards });
    }

    try {
      await moveBoardCard({
        card: movingCard,
        targetColumnId,
        targetLaneId,
        fromColumnTitle: fromCol?.title ?? "",
        toColumnTitle: toCol.title,
        fromLaneTitle: fromLane?.title ?? "",
        toLaneTitle: toLane.title,
        targetCellCardIds: nextCellIds,
      });
      notify(`#${movingCard.code} → ${toCol.title} (${toLane.title})`);
    } catch (err) {
      await loadBoard(true);
      notify(
        err instanceof Error ? err.message : "Erro ao mover card.",
        "error"
      );
    }
  };

  // Grid fluido: adapta as colunas ao espaço disponível sem cortar na direita (scroll só em telas muito estreitas)
  const gridTemplateStyle = useMemo(
    () => ({
      gridTemplateColumns: `repeat(${Math.max(columns.length, 1)}, minmax(205px, 1fr))`,
    }),
    [columns.length]
  );

  return (
    <div className="flex h-full flex-col gap-4 pb-14">
      {/* Cabeçalho estilo Azure DevOps */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-xs sm:p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <Kanban className="h-5.5 w-5.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-extrabold text-[var(--gmax-text)] sm:text-2xl">
                Boards QA & Bugs
              </h1>
              <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--gmax-blue)]">
                {filteredCards.length} item(ns)
              </span>
              <button
                type="button"
                onClick={() => setRetentionModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border bg-[var(--gmax-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                title="Configurar prazo de limpeza semanal do Board"
              >
                <Clock className="h-3 w-3" />
                <span>{describeBoardRetention(retentionSettings)}</span>
              </button>
              {archivedBoardCardsCount > 0 && (
                <Link
                  href="/historico?tab=boards"
                  className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                >
                  <History className="h-3 w-3" />
                  <span>{archivedBoardCardsCount} no Histórico Geral →</span>
                </Link>
              )}
            </div>
            <p className="text-xs text-[var(--gmax-text-muted)] sm:text-sm">
              Arraste cards entre colunas e linhas de status (A Desenvolver, Em Teste, Reprovado, Aprovado) com prints via Ctrl+V.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Toggle Quadro / Histórico */}
          <div className="flex items-center rounded-xl border bg-[var(--gmax-bg)] p-1">
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                viewMode === "kanban"
                  ? "bg-[var(--gmax-blue)] text-white shadow-2xs"
                  : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              )}
            >
              <Kanban className="h-3.5 w-3.5" />
              <span>Quadro</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode("history")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                viewMode === "history"
                  ? "bg-[var(--gmax-blue)] text-white shadow-2xs"
                  : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              )}
            >
              <History className="h-3.5 w-3.5" />
              <span>Histórico</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setColumnsDrawerOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3.5 text-sm font-semibold text-[var(--gmax-text)] transition-transform hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)] active:scale-97"
          >
            <Columns3 className="h-4 w-4" />
            <span>Configurar Board</span>
          </button>

          <button
            type="button"
            onClick={() => openNewCard()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-4 text-sm font-semibold text-white shadow-sm transition-transform hover:bg-[var(--gmax-blue-hover)] active:scale-97"
          >
            <Plus className="h-4.5 w-4.5" />
            <span>Novo Bug / Card</span>
          </button>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="grid grid-cols-1 gap-2.5 rounded-2xl border bg-[var(--gmax-surface)] p-3.5 shadow-xs sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative flex items-center lg:col-span-3">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar bug, #ID, tela ou dev..."
            className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-bg)] py-1.5 pr-3 pl-9 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
          />
        </div>

        <div className="lg:col-span-2">
          <CustomSelect
            searchable
            size="sm"
            value={screenFilter}
            onChange={setScreenFilter}
            options={screenOptions}
            placeholder="Todas as telas"
          />
        </div>

        <div className="lg:col-span-2">
          <CustomSelect
            size="sm"
            value={laneFilter}
            onChange={setLaneFilter}
            options={laneFilterOptions}
            placeholder="Status (Linha)"
          />
        </div>

        <div className="lg:col-span-2">
          <CustomSelect
            size="sm"
            value={devFilter}
            onChange={setDevFilter}
            options={devOptions}
            placeholder="Dev"
          />
        </div>

        <div className="flex items-center gap-2 lg:col-span-3">
          <CustomSelect
            size="sm"
            value={typeFilter}
            onChange={setTypeFilter}
            options={typeOptions}
            placeholder="Tipo"
            className="flex-1"
          />
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              title="Limpar filtros"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-[var(--gmax-text-muted)] hover:border-rose-300 hover:text-rose-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadBoard(false)}
            title="Atualizar board"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Área Principal: Matriz Kanban 2D fluida ou Histórico */}
      <AnimatePresence mode="wait">
        {viewMode === "history" ? (
          <motion.div
            key="history-view"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            <BoardHistoryView
              cards={filteredCards}
              onOpenCard={openExistingCard}
            />
          </motion.div>
        ) : (
          <motion.div
            key="kanban-matrix"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="qa-scroll flex-1 overflow-auto rounded-2xl border bg-[var(--gmax-surface-muted)]/40"
          >
            <div className="min-w-full w-fit">
              {/* Cabeçalho fixo das Colunas em Grid fluido */}
              <div
                style={gridTemplateStyle}
                className="sticky top-0 z-20 grid gap-3 border-b bg-[var(--gmax-surface)] px-4 py-3"
              >
                {columns.map((col) => {
                  const colCardsCount = columnCounts.get(col.id) ?? 0;
                  const wipExceeded =
                    Boolean(col.wip_limit) &&
                    colCardsCount > (col.wip_limit ?? 0);

                  return (
                    <div
                      key={col.id}
                      className="min-w-0 rounded-xl border bg-[var(--gmax-bg)]/70 px-3 py-2.5 transition-colors hover:border-[var(--gmax-blue)]/40"
                    >
                      <div
                        className="mb-2 h-1 w-full rounded-full"
                        style={{ backgroundColor: col.color }}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <h3 className="truncate text-[13.5px] font-bold text-[var(--gmax-text)]">
                            {col.title}
                          </h3>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold",
                              wipExceeded
                                ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                                : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)]"
                            )}
                          >
                            {colCardsCount}
                            {col.wip_limit ? `/${col.wip_limit}` : ""}
                          </span>
                          {wipExceeded && (
                            <span title="Limite WIP excedido">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openNewCard(col.id, firstLaneId)}
                          title={`Adicionar card em ${col.title}`}
                          className="shrink-0 rounded-lg p-1 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-blue)]"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Linhas Horizontais de Status (Swimlanes) */}
              <div className="divide-y">
                {visibleLanes.map((lane) => {
                  const isCollapsed = Boolean(collapsedLanes[lane.id]);
                  const laneCardsCount = laneCounts.get(lane.id) ?? 0;

                  return (
                    <div key={lane.id} className="bg-[var(--gmax-bg)]/30">
                      {/* Barra da Linha de Status com ação à esquerda para nunca cortar */}
                      <div className="flex items-center gap-3 px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleLaneCollapse(lane.id)}
                          className="group flex items-center gap-2.5 text-left transition-colors hover:text-[var(--gmax-blue)]"
                        >
                          <ChevronDown
                            className={cn(
                              "h-4.5 w-4.5 text-[var(--gmax-text-muted)] transition-all duration-200 group-hover:text-[var(--gmax-blue)]",
                              isCollapsed && "-rotate-90"
                            )}
                          />
                          <span
                            className="h-3.5 w-3.5 rounded-full ring-2 ring-white dark:ring-[#1b1e27]"
                            style={{ backgroundColor: lane.color }}
                          />
                          <span className="text-sm font-extrabold text-[var(--gmax-text)] transition-colors group-hover:text-[var(--gmax-blue)]">
                            {lane.title}
                          </span>
                          <span
                            className="rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
                            style={{ backgroundColor: lane.color }}
                          >
                            {laneCardsCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openNewCard(columns[0]?.id, lane.id)}
                          className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Novo</span>
                        </button>
                      </div>

                      {/* Grade de Células (Colunas × esta Linha) em Grid fluido */}
                      <AnimatedCollapse open={!isCollapsed}>
                        <div
                          style={gridTemplateStyle}
                          className="grid gap-3 px-4 pb-4"
                        >
                          {columns.map((col) => {
                            const cellCards =
                              cardsByCell.get(`${lane.id}:${col.id}`) ?? [];
                            const isDropTarget =
                              dragOverCell?.colId === col.id &&
                              dragOverCell?.laneId === lane.id;

                            return (
                              <div
                                key={`${lane.id}-${col.id}`}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  if (
                                    dragOverCell?.colId !== col.id ||
                                    dragOverCell?.laneId !== lane.id
                                  ) {
                                    setDragOverCell({
                                      colId: col.id,
                                      laneId: lane.id,
                                    });
                                  }
                                }}
                                onDragLeave={(e) => {
                                  if (
                                    !e.currentTarget.contains(
                                      e.relatedTarget as Node
                                    )
                                  ) {
                                    setDragOverCell(null);
                                  }
                                }}
                                onDrop={(e) =>
                                  void handleDropOnCell(e, col.id, lane.id)
                                }
                                className={cn(
                                  "group/cell flex min-h-[132px] min-w-0 flex-col gap-2.5 rounded-xl border bg-[var(--gmax-surface)]/75 p-2.5 transition-colors duration-150",
                                  isDropTarget &&
                                    "scale-[1.01] border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)]/55 ring-2 ring-[var(--gmax-blue)]/25"
                                )}
                              >
                                {cellCards.map((card) => (
                                  <BoardCardItem
                                    key={card.id}
                                    card={card}
                                    developer={
                                      card.developer_id
                                        ? devMap.get(card.developer_id)
                                        : null
                                    }
                                    isDragging={dragCardId === card.id}
                                    onDragStart={handleDragStart}
                                    onDragEnd={handleDragEnd}
                                    onSelectCard={openExistingCard}
                                  />
                                ))}

                                {cellCards.length === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => openNewCard(col.id, lane.id)}
                                    className={cn(
                                      "flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed py-4 text-center text-xs transition-all",
                                      isDropTarget
                                        ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                                        : "border-transparent text-[var(--gmax-text-muted)]/60 opacity-0 group-hover/cell:border-[var(--gmax-border)] group-hover/cell:opacity-100 hover:text-[var(--gmax-blue)]"
                                    )}
                                  >
                                    <Plus className="mb-1 h-4 w-4" />
                                    <span>
                                      {isDropTarget
                                        ? "Soltar aqui"
                                        : "Adicionar aqui"}
                                    </span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openNewCard(col.id, lane.id)}
                                    className="flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-semibold text-[var(--gmax-text-muted)] opacity-0 transition-opacity group-hover/cell:opacity-100 hover:bg-[var(--gmax-bg)] hover:text-[var(--gmax-blue)]"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Adicionar</span>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </AnimatedCollapse>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Criar / Editar Card (2 colunas) + Ctrl+V + Histórico */}
      <BoardCardDrawer
        open={cardModalOpen}
        card={editingCard}
        columns={columns}
        lanes={lanes}
        defaultColumnId={defaultColForNew}
        defaultLaneId={defaultLaneForNew}
        defaultScreenKey={screenFilter}
        onClose={handleCloseCardModal}
        onSaved={handleBoardReload}
      />

      {/* Drawer Configuração das Colunas & Linhas de Status */}
      <BoardColumnsConfigDrawer
        open={columnsDrawerOpen}
        columns={columns}
        lanes={lanes}
        cards={cards}
        onClose={handleCloseColumnsDrawer}
        onUpdated={handleBoardReload}
      />

      <RetentionConfigModal
        open={retentionModalOpen}
        onClose={() => setRetentionModalOpen(false)}
      />
    </div>
  );
}

export default function BoardsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border bg-[var(--gmax-surface)] p-10 text-center text-sm text-[var(--gmax-text-muted)]">
          Carregando Boards QA...
        </div>
      }
    >
      <BoardsWorkspaceInner />
    </Suspense>
  );
}
