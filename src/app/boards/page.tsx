"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Clock,
  CloudCog,
  Columns3,
  History,
  Kanban,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { Badge } from "@/components/ui/badge";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { AzureDevOpsConfigModal } from "@/components/boards/AzureDevOpsConfigModal";
import { BoardCardItem } from "@/components/boards/BoardCardItem";
import { BoardCardDrawer } from "@/components/boards/BoardCardDrawer";
import { BoardColumnsConfigDrawer } from "@/components/boards/BoardColumnsConfigDrawer";
import { BoardHistoryView } from "@/components/boards/BoardHistoryView";
import { RetentionConfigModal } from "@/components/qa/RetentionConfigModal";
import {
  fetchAzureDevOpsConfig,
  fetchBoardData,
  getBoardMemoryCache,
  isBoardCacheFresh,
  moveBoardCard,
  setBoardMemoryCache,
  syncAzureDevOpsBoardClient,
} from "@/lib/board-api";
import { describeBoardRetention, isBoardCardExpired } from "@/lib/retention";
import {
  BOARD_TYPE_META,
  type QaAzureDevOpsSettingsPublic,
  type QaBoardCard,
  type QaBoardColumn,
  type QaBoardWorkItemType,
} from "@/lib/types";
import { cn, matchesSearchQuery } from "@/lib/utils";

function BoardsWorkspaceInner() {
  const searchParams = useSearchParams();
  const initialScreenParam = searchParams.get("screen") ?? "";

  const {
    developers,
    allScreens,
    progressionStatuses,
    getScreenProgressionStatus,
    retentionSettings,
    notify,
  } = useQa();
  const initialCache = getBoardMemoryCache();

  const [loading, setLoading] = useState(!initialCache);
  const [columns, setColumns] = useState<QaBoardColumn[]>(
    initialCache?.columns ?? []
  );
  const [cards, setCards] = useState<QaBoardCard[]>(initialCache?.cards ?? []);

  const [viewMode, setViewMode] = useState<"kanban" | "history">("kanban");
  const [retentionModalOpen, setRetentionModalOpen] = useState(false);
  const [azureConfig, setAzureConfig] =
    useState<QaAzureDevOpsSettingsPublic | null>(null);
  const [azureModalOpen, setAzureModalOpen] = useState(false);
  const [azureSyncing, setAzureSyncing] = useState(false);

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [screenFilter, setScreenFilter] = useState(initialScreenParam);
  const [progressionFilter, setProgressionFilter] = useState("all");
  const [devFilter, setDevFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  // Drag & Drop 1D state (colunas)
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);

  // Modais / Drawers
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [defaultColForNew, setDefaultColForNew] = useState("");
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

  useEffect(() => {
    fetchAzureDevOpsConfig()
      .then(setAzureConfig)
      .catch(() => {});
  }, []);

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

  const progressionFilterOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Todos Status de Progressão" },
      ...progressionStatuses.map((st) => ({
        value: st.id,
        label: st.name,
        dotColor: st.color,
        badge: st.is_ready ? "Pronta" : undefined,
      })),
      { value: "__none__", label: "Sem tela vinculada" },
    ],
    [progressionStatuses]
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

  const doneColumnIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of columns) {
      if (c.is_done) set.add(c.id);
    }
    return set;
  }, [columns]);

  const { activeBoardCards, archivedBoardCardsCount } = useMemo(() => {
    const active: QaBoardCard[] = [];
    for (const c of cards) {
      if (!isBoardCardExpired(c, retentionSettings, undefined, { doneColumnIds })) {
        active.push(c);
      }
    }
    return {
      activeBoardCards: active,
      archivedBoardCardsCount: cards.length - active.length,
    };
  }, [cards, retentionSettings, doneColumnIds]);

  const pendingLocalForAzureCount = useMemo(
    () =>
      cards.filter(
        (c) => c.azure_work_item_id == null && c.azure_origin !== "azure"
      ).length,
    [cards]
  );

  const handleQuickAzureSync = async () => {
    setAzureSyncing(true);
    try {
      const res = await syncAzureDevOpsBoardClient({ pushLocalPending: false });
      await loadBoard(true);
      fetchAzureDevOpsConfig().then(setAzureConfig).catch(() => {});
      notify(
        `DevOps "${res.boardName}": ${res.cardsImported} novo(s), ${res.cardsUpdated} atualizado(s).`
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "Erro ao sincronizar com Azure DevOps.",
        "error"
      );
    } finally {
      setAzureSyncing(false);
    }
  };

  const filteredCards = useMemo(() => {
    return activeBoardCards.filter((c) => {
      if (screenFilter && c.screen_key !== screenFilter) return false;
      if (progressionFilter !== "all") {
        const progId = c.screen_key
          ? getScreenProgressionStatus(c.screen_key)?.id ?? null
          : null;
        if (progressionFilter === "__none__") {
          if (progId !== null) return false;
        } else if (progId !== progressionFilter) {
          return false;
        }
      }
      if (devFilter === "none" && c.developer_id !== null) return false;
      if (devFilter !== "all" && devFilter !== "none" && c.developer_id !== devFilter)
        return false;
      if (typeFilter !== "all" && c.work_item_type !== typeFilter) return false;
      if (searchQuery.trim()) {
        const devName = c.developer_id
          ? devMap.get(c.developer_id)?.name ?? ""
          : "";
        return matchesSearchQuery(
          searchQuery,
          c.title,
          c.description,
          c.screen_name,
          `#${c.code}`,
          devName
        );
      }
      return true;
    });
  }, [
    activeBoardCards,
    screenFilter,
    progressionFilter,
    devFilter,
    typeFilter,
    searchQuery,
    devMap,
    getScreenProgressionStatus,
  ]);

  const cardsByColumn = useMemo(() => {
    const map = new Map<string, QaBoardCard[]>();
    for (const col of columns) {
      map.set(col.id, []);
    }
    for (const c of filteredCards) {
      const arr = map.get(c.column_id);
      if (arr) {
        arr.push(c);
      } else if (columns[0]) {
        const fallbackArr = map.get(columns[0].id);
        if (fallbackArr) fallbackArr.push(c);
      }
    }
    for (const arr of map.values()) {
      if (arr.length > 1) {
        arr.sort((a, b) => a.position - b.position);
      }
    }
    return map;
  }, [filteredCards, columns]);

  const hasActiveFilters =
    Boolean(searchQuery) ||
    Boolean(screenFilter) ||
    progressionFilter !== "all" ||
    devFilter !== "all" ||
    typeFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setScreenFilter("");
    setProgressionFilter("all");
    setDevFilter("all");
    setTypeFilter("all");
  };

  const openNewCard = useCallback(
    (colId?: string) => {
      setEditingCardId(null);
      setDefaultColForNew(colId || columns[0]?.id || "");
      setCardModalOpen(true);
    },
    [columns]
  );

  const openExistingCard = useCallback((card: QaBoardCard) => {
    setEditingCardId(card.id);
    setDefaultColForNew(card.column_id);
    setCardModalOpen(true);
  }, []);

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
    setDragOverColId(null);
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

  const handleDropOnColumn = async (
    e: React.DragEvent<HTMLDivElement>,
    targetColumnId: string
  ) => {
    e.preventDefault();
    const cardId = dragCardId || e.dataTransfer.getData("text/plain");
    setDragCardId(null);
    setDragOverColId(null);
    if (!cardId) return;

    const movingCard = cards.find((c) => c.id === cardId);
    if (!movingCard || movingCard.column_id === targetColumnId) return;

    const fromCol = columns.find((c) => c.id === movingCard.column_id);
    const toCol = columns.find((c) => c.id === targetColumnId);
    if (!toCol) return;

    const targetColCards = cards
      .filter((c) => c.column_id === targetColumnId && c.id !== movingCard.id)
      .sort((a, b) => a.position - b.position);
    const nextColIds = [movingCard.id, ...targetColCards.map((c) => c.id)];

    const optimisticHistoryEntry = {
      id: `opt-${Date.now()}`,
      card_id: movingCard.id,
      action: "movido",
      summary: `Coluna: "${fromCol?.title ?? ""}" → "${toCol.title}"`,
      from_column_title: fromCol?.title ?? null,
      to_column_title: toCol.title,
      from_lane_title: null,
      to_lane_title: null,
      developer_id: movingCard.developer_id,
      changed_by: "QA",
      created_at: new Date().toISOString(),
    };

    const nextCards = cards.map((c) =>
      c.id === movingCard.id
        ? {
            ...c,
            column_id: targetColumnId,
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
        fromColumnTitle: fromCol?.title ?? "",
        toColumnTitle: toCol.title,
        targetColumnCardIds: nextColIds,
      });
      notify(`#${movingCard.code} → ${toCol.title}`);
    } catch (err) {
      await loadBoard(true);
      notify(
        err instanceof Error ? err.message : "Erro ao mover card.",
        "error"
      );
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 pb-1">
      {/* Cabeçalho do Board Kanban */}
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
              Arraste cards entre colunas para gerenciar bugs, alterações e acompanhar o status de progressão das telas.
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
            onClick={() => setAzureModalOpen(true)}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition-transform active:scale-97",
              azureConfig?.enabled && azureConfig?.has_token
                ? "border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
                : "bg-[var(--gmax-surface)] text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
            )}
          >
            <CloudCog className="h-4 w-4" />
            <span>Azure DevOps</span>
            {azureConfig?.enabled && azureConfig?.has_token && (
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            )}
          </button>

          {azureConfig?.enabled && azureConfig?.has_token && (
            <button
              type="button"
              disabled={azureSyncing}
              onClick={() => void handleQuickAzureSync()}
              title="Sincronizar colunas e cards do Azure DevOps agora"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-sky-200 bg-[var(--gmax-surface)] px-3 text-xs font-bold text-sky-700 hover:bg-sky-50 disabled:opacity-60 dark:border-sky-800 dark:text-sky-300"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", azureSyncing && "animate-spin")}
              />
              <span className="hidden sm:inline">Sincronizar</span>
            </button>
          )}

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
            value={progressionFilter}
            onChange={setProgressionFilter}
            options={progressionFilterOptions}
            placeholder="Status de Progressão"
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

      {/* Área Principal: Quadro Kanban de Colunas ou Histórico */}
      {viewMode === "history" ? (
        <BoardHistoryView cards={filteredCards} onOpenCard={openExistingCard} />
      ) : (
        <div className="qa-scroll min-h-0 flex-1 overflow-x-auto pb-1">
          <div className="grid min-h-full min-w-full grid-flow-col auto-cols-[minmax(300px,1fr)] items-stretch gap-5">
            {columns.map((col) => {
              const colCards = cardsByColumn.get(col.id) ?? [];
              const isDropTarget = dragOverColId === col.id;
              const wipExceeded =
                Boolean(col.wip_limit) &&
                colCards.length > (col.wip_limit ?? 0);

              return (
                <div
                  key={col.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverColId !== col.id) {
                      setDragOverColId(col.id);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (
                      !e.currentTarget.contains(e.relatedTarget as Node)
                    ) {
                      setDragOverColId(null);
                    }
                  }}
                  onDrop={(e) => void handleDropOnColumn(e, col.id)}
                  className={cn(
                    "group/col flex min-h-[460px] flex-col rounded-3xl border border-[var(--gmax-border)] bg-[var(--gmax-surface)]/85 p-4 transition-colors duration-150 sm:p-5 dark:bg-[var(--gmax-surface)]/75",
                    isDropTarget &&
                      "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)]/45 ring-2 ring-[var(--gmax-blue)]/25"
                  )}
                >
                  {/* Cabeçalho da Coluna */}
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full"
                        style={{ backgroundColor: col.color }}
                      />
                      <h3 className="truncate text-[15px] font-semibold text-[var(--gmax-text)]">
                        {col.title}
                      </h3>
                      {col.azure_column_id && (
                        <span
                          title={`Vinculada à coluna "${col.azure_column_name || col.title}" do Azure DevOps`}
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-300"
                        >
                          <CloudCog className="h-3 w-3" />
                        </span>
                      )}
                      <Badge
                        variant={wipExceeded ? "destructive" : "secondary"}
                        className="shrink-0"
                      >
                        {colCards.length}
                        {col.wip_limit ? `/${col.wip_limit}` : ""}
                      </Badge>
                      {wipExceeded && (
                        <span title="Limite WIP excedido">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openNewCard(col.id)}
                      title={`Adicionar card em ${col.title}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--gmax-border)] bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)] hover:text-[var(--gmax-blue)]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Stack vertical de Cards */}
                  <div className="flex flex-1 flex-col gap-3.5">
                    {colCards.map((card) => (
                      <BoardCardItem
                        key={card.id}
                        card={card}
                        developer={
                          card.developer_id
                            ? devMap.get(card.developer_id)
                            : null
                        }
                        progressionStatus={
                          card.screen_key
                            ? getScreenProgressionStatus(card.screen_key)
                            : null
                        }
                        isDragging={dragCardId === card.id}
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onSelectCard={openExistingCard}
                      />
                    ))}

                    {colCards.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => openNewCard(col.id)}
                        className={cn(
                          "flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed py-10 text-center text-xs transition-all",
                          isDropTarget
                            ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                            : "border-[var(--gmax-border)]/80 text-[var(--gmax-text-muted)]/75 hover:border-[var(--gmax-blue)]/60 hover:text-[var(--gmax-blue)]"
                        )}
                      >
                        <Plus className="mb-1.5 h-5 w-5" />
                        <span>
                          {isDropTarget ? "Soltar card aqui" : "Adicionar card"}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openNewCard(col.id)}
                        className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-[var(--gmax-text-muted)] opacity-0 transition-opacity group-hover/col:opacity-100 hover:bg-[var(--gmax-bg)] hover:text-[var(--gmax-blue)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Adicionar card</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Criar / Editar Card */}
      <BoardCardDrawer
        open={cardModalOpen}
        card={editingCard}
        columns={columns}
        defaultColumnId={defaultColForNew}
        defaultScreenKey={screenFilter}
        azureConfig={azureConfig}
        onClose={handleCloseCardModal}
        onSaved={handleBoardReload}
      />

      {/* Drawer Configuração das Colunas */}
      <BoardColumnsConfigDrawer
        open={columnsDrawerOpen}
        columns={columns}
        cards={cards}
        onClose={handleCloseColumnsDrawer}
        onUpdated={handleBoardReload}
      />

      <RetentionConfigModal
        open={retentionModalOpen}
        onClose={() => setRetentionModalOpen(false)}
      />

      <AzureDevOpsConfigModal
        open={azureModalOpen}
        config={azureConfig}
        pendingLocalCount={pendingLocalForAzureCount}
        onClose={() => setAzureModalOpen(false)}
        onConfigUpdated={setAzureConfig}
        onSynced={handleBoardReload}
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
