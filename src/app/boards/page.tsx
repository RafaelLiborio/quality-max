"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ChevronDown,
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
import { fetchBoardData, moveBoardCard } from "@/lib/board-api";
import {
  BOARD_PRIORITY_META,
  BOARD_TYPE_META,
  type QaBoardCard,
  type QaBoardColumn,
  type QaBoardLane,
  type QaBoardPriority,
  type QaBoardWorkItemType,
} from "@/lib/types";
import { cn } from "@/lib/utils";

function BoardsWorkspaceInner() {
  const searchParams = useSearchParams();
  const initialScreenParam = searchParams.get("screen") ?? "";

  const { developers, allScreens, notify } = useQa();

  const [loading, setLoading] = useState(true);
  const [columns, setColumns] = useState<QaBoardColumn[]>([]);
  const [lanes, setLanes] = useState<QaBoardLane[]>([]);
  const [cards, setCards] = useState<QaBoardCard[]>([]);

  const [viewMode, setViewMode] = useState<"kanban" | "history">("kanban");
  const [collapsedLanes, setCollapsedLanes] = useState<Record<string, boolean>>(
    {}
  );

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [screenFilter, setScreenFilter] = useState(initialScreenParam);
  const [laneFilter, setLaneFilter] = useState("all");
  const [devFilter, setDevFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");

  // Drag & Drop 2D state (coluna + linha)
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragOverCell, setDragOverCell] = useState<{
    colId: string;
    laneId: string;
  } | null>(null);

  // Drawers
  const [cardDrawerOpen, setCardDrawerOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [defaultColForNew, setDefaultColForNew] = useState("");
  const [defaultLaneForNew, setDefaultLaneForNew] = useState("");
  const [columnsDrawerOpen, setColumnsDrawerOpen] = useState(false);

  useEffect(() => {
    if (initialScreenParam) {
      setScreenFilter(initialScreenParam);
    }
  }, [initialScreenParam]);

  const loadBoard = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchBoardData();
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
  }, [notify]);

  useEffect(() => {
    void loadBoard();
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

  const priorityOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Todas Prioridades" },
      ...(Object.keys(BOARD_PRIORITY_META) as QaBoardPriority[]).map((k) => ({
        value: k,
        label: BOARD_PRIORITY_META[k].label,
        dotColor: BOARD_PRIORITY_META[k].dotClass,
      })),
    ],
    []
  );

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cards.filter((c) => {
      const effectiveLaneId = c.lane_id ?? firstLaneId;
      if (screenFilter && c.screen_key !== screenFilter) return false;
      if (laneFilter !== "all" && effectiveLaneId !== laneFilter) return false;
      if (devFilter === "none" && c.developer_id !== null) return false;
      if (devFilter !== "all" && devFilter !== "none" && c.developer_id !== devFilter)
        return false;
      if (typeFilter !== "all" && c.work_item_type !== typeFilter) return false;
      if (priorityFilter !== "all" && c.priority !== priorityFilter) return false;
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
    cards,
    firstLaneId,
    screenFilter,
    laneFilter,
    devFilter,
    typeFilter,
    priorityFilter,
    searchQuery,
    devMap,
  ]);

  const visibleLanes = useMemo(
    () =>
      laneFilter === "all" ? lanes : lanes.filter((l) => l.id === laneFilter),
    [lanes, laneFilter]
  );

  const hasActiveFilters =
    Boolean(searchQuery) ||
    Boolean(screenFilter) ||
    laneFilter !== "all" ||
    devFilter !== "all" ||
    typeFilter !== "all" ||
    priorityFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setScreenFilter("");
    setLaneFilter("all");
    setDevFilter("all");
    setTypeFilter("all");
    setPriorityFilter("all");
  };

  const openNewCard = (colId?: string, laneId?: string) => {
    setEditingCardId(null);
    setDefaultColForNew(colId || columns[0]?.id || "");
    setDefaultLaneForNew(laneId || firstLaneId);
    setCardDrawerOpen(true);
  };

  const openExistingCard = (card: QaBoardCard) => {
    setEditingCardId(card.id);
    setDefaultColForNew(card.column_id);
    setDefaultLaneForNew(card.lane_id ?? firstLaneId);
    setCardDrawerOpen(true);
  };

  const toggleLaneCollapse = (laneId: string) => {
    setCollapsedLanes((prev) => ({ ...prev, [laneId]: !prev[laneId] }));
  };

  // Drag & Drop 2D handlers
  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    cardId: string
  ) => {
    setDragCardId(cardId);
    e.dataTransfer.setData("text/plain", cardId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragEnd = () => {
    setDragCardId(null);
    setDragOverCell(null);
  };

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

    // Atualização otimista imediata 2D
    setCards((prev) =>
      prev.map((c) =>
        c.id === movingCard.id
          ? {
              ...c,
              column_id: targetColumnId,
              lane_id: targetLaneId,
              position: 1,
            }
          : c
      )
    );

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
      await loadBoard();
      notify(`#${movingCard.code} → ${toCol.title} (${toLane.title})`);
    } catch (err) {
      await loadBoard();
      notify(
        err instanceof Error ? err.message : "Erro ao mover card.",
        "error"
      );
    }
  };

  return (
    <div className="flex h-full flex-col gap-5">
      {/* Cabeçalho estilo Azure DevOps */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs">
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
                "relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                viewMode === "kanban"
                  ? "text-white"
                  : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              )}
            >
              {viewMode === "kanban" && (
                <motion.span
                  layoutId="board-view-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 30 }}
                  className="absolute inset-0 rounded-lg bg-[var(--gmax-blue)]"
                />
              )}
              <Kanban className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">Quadro</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode("history")}
              className={cn(
                "relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                viewMode === "history"
                  ? "text-white"
                  : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              )}
            >
              {viewMode === "history" && (
                <motion.span
                  layoutId="board-view-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 30 }}
                  className="absolute inset-0 rounded-lg bg-[var(--gmax-blue)]"
                />
              )}
              <History className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">Histórico</span>
            </button>
          </div>

          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setColumnsDrawerOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3.5 text-sm font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
          >
            <Columns3 className="h-4 w-4" />
            <span>Configurar Board</span>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => openNewCard()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)]"
          >
            <Plus className="h-4.5 w-4.5" />
            <span>Novo Bug / Card</span>
          </motion.button>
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
          <CustomSelect
            size="sm"
            value={priorityFilter}
            onChange={setPriorityFilter}
            options={priorityOptions}
            placeholder="Prio."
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
            onClick={() => void loadBoard()}
            title="Atualizar board"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Área Principal: Matriz Kanban 2D (Colunas × Linhas de Status) ou Histórico */}
      <AnimatePresence mode="wait">
        {viewMode === "history" ? (
          <motion.div
            key="history-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <BoardHistoryView
              cards={filteredCards}
              onOpenCard={openExistingCard}
            />
          </motion.div>
        ) : (
          <motion.div
            key="kanban-matrix"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="qa-scroll flex-1 overflow-auto rounded-2xl border bg-[var(--gmax-surface-muted)]/40"
          >
            <div className="min-w-max">
              {/* Cabeçalho fixo das Colunas */}
              <div className="sticky top-0 z-20 flex gap-3 border-b bg-[var(--gmax-surface)]/95 px-4 py-3 backdrop-blur-xs">
                {columns.map((col) => {
                  const colCardsCount = filteredCards.filter(
                    (c) => c.column_id === col.id
                  ).length;
                  const wipExceeded =
                    Boolean(col.wip_limit) &&
                    colCardsCount > (col.wip_limit ?? 0);

                  return (
                    <div
                      key={col.id}
                      className="w-[295px] shrink-0 rounded-xl border bg-[var(--gmax-bg)]/70 px-3.5 py-2.5"
                    >
                      <div
                        className="mb-2 h-1 w-full rounded-full"
                        style={{ backgroundColor: col.color }}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <h3 className="truncate text-sm font-bold text-[var(--gmax-text)]">
                            {col.title}
                          </h3>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-xs font-bold",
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
                              <AlertTriangle className="h-4 w-4 text-rose-500" />
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openNewCard(col.id, firstLaneId)}
                          title={`Adicionar card em ${col.title}`}
                          className="rounded-lg p-1 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-blue)]"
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
                  const laneCards = filteredCards.filter(
                    (c) => (c.lane_id ?? firstLaneId) === lane.id
                  );

                  return (
                    <div key={lane.id} className="bg-[var(--gmax-bg)]/30">
                      {/* Barra da Linha de Status */}
                      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleLaneCollapse(lane.id)}
                          className="flex items-center gap-2.5 text-left"
                        >
                          <motion.span
                            animate={{ rotate: isCollapsed ? -90 : 0 }}
                            transition={{
                              type: "spring",
                              stiffness: 380,
                              damping: 28,
                            }}
                            className="text-[var(--gmax-text-muted)]"
                          >
                            <ChevronDown className="h-4.5 w-4.5" />
                          </motion.span>
                          <span
                            className="h-3.5 w-3.5 rounded-full ring-2 ring-white dark:ring-[#1b1e27]"
                            style={{ backgroundColor: lane.color }}
                          />
                          <span className="text-sm font-extrabold text-[var(--gmax-text)]">
                            {lane.title}
                          </span>
                          <span
                            className="rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
                            style={{ backgroundColor: lane.color }}
                          >
                            {laneCards.length}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openNewCard(columns[0]?.id, lane.id)}
                          className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Novo em {lane.title}</span>
                        </button>
                      </div>

                      {/* Grade de Células (Colunas × esta Linha) */}
                      <AnimatedCollapse open={!isCollapsed}>
                        <div className="flex gap-3 px-4 pb-4">
                          {columns.map((col) => {
                            const cellCards = laneCards
                              .filter((c) => c.column_id === col.id)
                              .sort((a, b) => a.position - b.position);
                            const isDropTarget =
                              dragOverCell?.colId === col.id &&
                              dragOverCell?.laneId === lane.id;

                            return (
                              <motion.div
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
                                animate={{
                                  scale: isDropTarget ? 1.01 : 1,
                                }}
                                transition={{
                                  type: "spring",
                                  stiffness: 400,
                                  damping: 30,
                                }}
                                className={cn(
                                  "group/cell flex min-h-[150px] w-[295px] shrink-0 flex-col gap-2.5 rounded-xl border bg-[var(--gmax-surface)]/75 p-2.5 transition-colors",
                                  isDropTarget &&
                                    "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)]/55 ring-2 ring-[var(--gmax-blue)]/25"
                                )}
                              >
                                <AnimatePresence initial={false}>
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
                                      onClick={() => openExistingCard(card)}
                                    />
                                  ))}
                                </AnimatePresence>

                                {cellCards.length === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => openNewCard(col.id, lane.id)}
                                    className={cn(
                                      "flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed py-5 text-center text-xs transition-all",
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
                              </motion.div>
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

      {/* Drawer Criar / Editar Card + Ctrl+V + Histórico */}
      <BoardCardDrawer
        open={cardDrawerOpen}
        card={editingCard}
        columns={columns}
        lanes={lanes}
        defaultColumnId={defaultColForNew}
        defaultLaneId={defaultLaneForNew}
        defaultScreenKey={screenFilter}
        onClose={() => setCardDrawerOpen(false)}
        onSaved={loadBoard}
      />

      {/* Drawer Configuração das Colunas & Linhas de Status */}
      <BoardColumnsConfigDrawer
        open={columnsDrawerOpen}
        columns={columns}
        lanes={lanes}
        cards={cards}
        onClose={() => setColumnsDrawerOpen(false)}
        onUpdated={loadBoard}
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
