"use client";

import React, {
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Clock,
  CloudCog,
  Columns3,
  History,
  Kanban,
  MessageSquareShare,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { Badge } from "@/components/ui/badge";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { BoardCardItem } from "@/components/boards/BoardCardItem";
import {
  BoardWorkspaceFilter,
  useBoardWorkspaceState,
} from "@/components/boards/BoardWorkspaceFilter";
import type { TeamsPostDraft } from "@/lib/teams-links";
import {
  fetchAzureDevOpsConfig,
  fetchBoardData,
  fetchTeamsConfig,
  getBoardMemoryCache,
  isBoardCacheFresh,
  moveBoardCard,
  pushBoardCardToAzureDevOps,
  setBoardMemoryCache,
  syncAzureDevOpsBoardClient,
} from "@/lib/board-api";
import { describeBoardRetention, isBoardCardExpired } from "@/lib/retention";
import { getBrDateKey, isPostQaOrDoneCol } from "@/lib/qa-dashboard";
import {
  BOARD_TYPE_META,
  type QaAzureDevOpsSettingsPublic,
  type QaBoardCard,
  type QaBoardColumn,
  type QaBoardWorkItemType,
  type QaTeamsSettingsPublic,
  type QaTeamsSettingsSummary,
} from "@/lib/types";
import { cn, normalizeSearchText } from "@/lib/utils";

const EMPTY_CHILD_BUGS: QaBoardCard[] = [];

const BoardCardDrawer = dynamic(
  () =>
    import("@/components/boards/BoardCardDrawer").then(
      (m) => m.BoardCardDrawer
    ),
  { ssr: false }
);
const BoardColumnsConfigDrawer = dynamic(
  () =>
    import("@/components/boards/BoardColumnsConfigDrawer").then(
      (m) => m.BoardColumnsConfigDrawer
    ),
  { ssr: false }
);
const BoardHistoryView = dynamic(
  () =>
    import("@/components/boards/BoardHistoryView").then(
      (m) => m.BoardHistoryView
    ),
  { ssr: false }
);
const AzureDevOpsConfigModal = dynamic(
  () =>
    import("@/components/boards/AzureDevOpsConfigModal").then(
      (m) => m.AzureDevOpsConfigModal
    ),
  { ssr: false }
);
const TeamsConfigModal = dynamic(
  () =>
    import("@/components/boards/TeamsConfigModal").then(
      (m) => m.TeamsConfigModal
    ),
  { ssr: false }
);
const TeamsDesktopPostModal = dynamic(
  () =>
    import("@/components/boards/TeamsDesktopPostModal").then(
      (m) => m.TeamsDesktopPostModal
    ),
  { ssr: false }
);
const RetentionConfigModal = dynamic(
  () =>
    import("@/components/qa/RetentionConfigModal").then(
      (m) => m.RetentionConfigModal
    ),
  { ssr: false }
);

function BoardsWorkspaceInner() {
  const searchParams = useSearchParams();
  const initialScreenParam = searchParams.get("screen") ?? "";

  const {
    currentUser,
    developers,
    allScreens,
    findScreenByKey,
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
  const [teamsConfig, setTeamsConfig] =
    useState<QaTeamsSettingsSummary | QaTeamsSettingsPublic | null>(null);
  const [teamsModalOpen, setTeamsModalOpen] = useState(false);
  const [teamsPostDraft, setTeamsPostDraft] = useState<TeamsPostDraft | null>(
    null
  );
  const handledCardDeepLinkRef = useRef<string | null>(null);

  const teamsActive = Boolean(
    teamsConfig?.enabled &&
      ("is_configured" in teamsConfig
        ? teamsConfig.is_configured
        : teamsConfig.delivery_mode === "email"
        ? teamsConfig.has_email_config
        : teamsConfig.delivery_mode === "desktop"
        ? Boolean(teamsConfig.channel_link)
        : teamsConfig.has_webhook)
  );

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [screenFilter, setScreenFilter] = useState(initialScreenParam);
  const [progressionFilter, setProgressionFilter] = useState("all");
  const [devFilter, setDevFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  // Drag & Drop 1D state (colunas)
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);

  // Modais / Drawers
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [cardDrawerMounted, setCardDrawerMounted] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [bugParentCard, setBugParentCard] = useState<QaBoardCard | null>(null);
  const [defaultColForNew, setDefaultColForNew] = useState("");
  const [columnsDrawerOpen, setColumnsDrawerOpen] = useState(false);
  const todayDateKey = useMemo(() => getBrDateKey(new Date()), []);

  useEffect(() => {
    if (cardModalOpen) setCardDrawerMounted(true);
  }, [cardModalOpen]);

  const { visibleColumnIds, setVisibleColumnIds } =
    useBoardWorkspaceState(columns);

  const visibleColumns = useMemo(() => {
    if (visibleColumnIds === null) return columns;
    const set = new Set(visibleColumnIds);
    return columns.filter((c) => set.has(c.id));
  }, [columns, visibleColumnIds]);

  useEffect(() => {
    if (initialScreenParam) {
      setScreenFilter(initialScreenParam);
      const found = findScreenByKey(initialScreenParam);
      if (found?.moduleName) {
        setModuleFilter(found.moduleName);
      }
    }
  }, [initialScreenParam, findScreenByKey]);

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

  useEffect(() => {
    if (!currentUser?.id) return;
    fetchTeamsConfig()
      .then(setTeamsConfig)
      .catch(() => {});
  }, [currentUser?.id]);

  useEffect(() => {
    const cardParam = searchParams.get("card")?.trim();
    if (!cardParam || cards.length === 0) return;
    if (handledCardDeepLinkRef.current === cardParam) return;
    const found = cards.find(
      (c) =>
        c.id === cardParam ||
        String(c.code) === cardParam ||
        (c.azure_work_item_id != null &&
          String(c.azure_work_item_id) === cardParam)
    );
    if (!found) return;
    handledCardDeepLinkRef.current = cardParam;
    setBugParentCard(null);
    setEditingCardId(found.id);
    setDefaultColForNew(found.column_id);
    setCardModalOpen(true);
  }, [searchParams, cards]);

  const devMap = useMemo(() => {
    const map = new Map<string, (typeof developers)[number]>();
    for (const d of developers) map.set(d.id, d);
    return map;
  }, [developers]);

  const getCardModuleName = useCallback(
    (card: QaBoardCard) =>
      card.module_name ||
      (card.screen_key ? findScreenByKey(card.screen_key)?.moduleName ?? "" : ""),
    [findScreenByKey]
  );

  const handleModuleFilterChange = useCallback(
    (nextMod: string) => {
      setModuleFilter(nextMod);
      if (nextMod === "__none__") {
        setScreenFilter("");
        return;
      }
      if (nextMod !== "all" && screenFilter && screenFilter !== "__none__") {
        const meta = findScreenByKey(screenFilter);
        if (meta && meta.moduleName !== nextMod) {
          setScreenFilter("");
        }
      }
    },
    [screenFilter, findScreenByKey]
  );

  const handleScreenFilterChange = useCallback(
    (nextScreen: string) => {
      setScreenFilter(nextScreen);
      if (nextScreen === "__none__") {
        if (moduleFilter !== "all" && moduleFilter !== "__none__") {
          setModuleFilter("all");
        }
        return;
      }
      if (nextScreen) {
        const meta = findScreenByKey(nextScreen);
        if (
          meta?.moduleName &&
          (moduleFilter === "__none__" ||
            (moduleFilter !== "all" && moduleFilter !== meta.moduleName))
        ) {
          setModuleFilter(meta.moduleName);
        }
      }
    },
    [moduleFilter, findScreenByKey]
  );

  const editingCard = useMemo(
    () =>
      editingCardId ? cards.find((c) => c.id === editingCardId) ?? null : null,
    [cards, editingCardId]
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

  const cardById = useMemo(() => {
    const map = new Map<string, QaBoardCard>();
    for (const c of cards) map.set(c.id, c);
    return map;
  }, [cards]);

  const cardByAzureId = useMemo(() => {
    const map = new Map<number, QaBoardCard>();
    for (const c of cards) {
      if (c.azure_work_item_id != null) {
        map.set(c.azure_work_item_id, c);
      }
    }
    return map;
  }, [cards]);

  const resolveParentCard = useCallback(
    (card: QaBoardCard): QaBoardCard | null => {
      if (card.work_item_type !== "bug") return null;
      if (card.parent_card_id) {
        return cardById.get(card.parent_card_id) ?? null;
      }
      if (card.azure_parent_work_item_id != null) {
        return cardByAzureId.get(card.azure_parent_work_item_id) ?? null;
      }
      return null;
    },
    [cardById, cardByAzureId]
  );

  const isNestedChildBug = useCallback(
    (card: QaBoardCard) => Boolean(resolveParentCard(card)),
    [resolveParentCard]
  );

  const childBugsByParentId = useMemo(() => {
    const map = new Map<string, QaBoardCard[]>();
    for (const c of activeBoardCards) {
      const parent = resolveParentCard(c);
      if (!parent) continue;
      const arr = map.get(parent.id) ?? [];
      arr.push(c);
      map.set(parent.id, arr);
    }
    return map;
  }, [activeBoardCards, resolveParentCard]);

  const deferredSearchQuery = useDeferredValue(searchQuery);

  const normalizedSearchTokens = useMemo(() => {
    const q = normalizeSearchText(deferredSearchQuery);
    return q ? q.split(/\s+/).filter(Boolean) : [];
  }, [deferredSearchQuery]);

  const searchIndexByCardId = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of activeBoardCards) {
      const children = childBugsByParentId.get(c.id) ?? EMPTY_CHILD_BUGS;
      const devName = c.developer_id
        ? devMap.get(c.developer_id)?.name ?? ""
        : "";
      const devopsQueryStr =
        c.azure_work_item_id != null
          ? `#${c.azure_work_item_id} ${c.azure_work_item_id}`
          : "";
      const childSearchBlob = children
        .map(
          (b) =>
            `#${b.code} ${b.azure_work_item_id ? `#${b.azure_work_item_id}` : ""} ${b.title} ${b.qa_responsible_name ?? ""}`
        )
        .join(" ");
      const plainDesc = (c.description || "")
        .replace(/data:image\/[^"'\s)]+/gi, "")
        .replace(/<[^>]+>/g, " ");
      const indexed = normalizeSearchText(
        [
          c.title,
          plainDesc,
          c.screen_name,
          getCardModuleName(c),
          `#${c.code}`,
          devopsQueryStr,
          devName,
          c.qa_responsible_name,
          c.qa_responsible_email,
          (c.tags ?? []).join(" "),
          childSearchBlob,
        ]
          .filter(Boolean)
          .join(" ")
      );
      map.set(c.id, indexed);
    }
    return map;
  }, [activeBoardCards, childBugsByParentId, devMap, getCardModuleName]);

  const matchesFilters = useCallback(
    (
      c: QaBoardCard,
      ignoreKey?: "module" | "screen" | "progression" | "dev" | "type"
    ) => {
      const children = childBugsByParentId.get(c.id) ?? EMPTY_CHILD_BUGS;

      if (normalizedSearchTokens.length > 0) {
        const haystack = searchIndexByCardId.get(c.id) ?? "";
        if (!normalizedSearchTokens.every((token) => haystack.includes(token))) {
          return false;
        }
      }

      if (ignoreKey !== "module" && moduleFilter !== "all") {
        if (moduleFilter === "__none__") {
          if (c.screen_key) return false;
        } else if (getCardModuleName(c) !== moduleFilter) {
          return false;
        }
      }

      if (ignoreKey !== "screen" && screenFilter) {
        if (screenFilter === "__none__") {
          if (c.screen_key) return false;
        } else if (c.screen_key !== screenFilter) {
          return false;
        }
      }

      if (ignoreKey !== "progression" && progressionFilter !== "all") {
        const progId = c.screen_key
          ? getScreenProgressionStatus(c.screen_key)?.id ?? null
          : null;
        if (progressionFilter === "__none__") {
          if (progId !== null) return false;
        } else if (progId !== progressionFilter) {
          return false;
        }
      }

      if (ignoreKey !== "dev" && devFilter !== "all") {
        if (devFilter === "none") {
          if (c.developer_id !== null) return false;
        } else if (c.developer_id !== devFilter) {
          return false;
        }
      }

      if (ignoreKey !== "type" && typeFilter !== "all") {
        if (typeFilter === "bug") {
          if (c.work_item_type !== "bug" && children.length === 0) return false;
        } else if (c.work_item_type !== typeFilter) {
          return false;
        }
      }

      return true;
    },
    [
      normalizedSearchTokens,
      searchIndexByCardId,
      moduleFilter,
      screenFilter,
      progressionFilter,
      devFilter,
      typeFilter,
      childBugsByParentId,
      getCardModuleName,
      getScreenProgressionStatus,
    ]
  );

  const moduleOptions: SelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    let noneCount = 0;
    let total = 0;
    for (const c of activeBoardCards) {
      if (!matchesFilters(c, "module")) continue;
      total++;
      const mod = getCardModuleName(c);
      if (!c.screen_key || !mod) {
        noneCount++;
      } else {
        counts.set(mod, (counts.get(mod) ?? 0) + 1);
      }
    }

    const moduleNames = new Set<string>();
    for (const s of allScreens) {
      if (s.moduleName) moduleNames.add(s.moduleName);
    }
    for (const m of counts.keys()) {
      moduleNames.add(m);
    }

    const sortedModules = Array.from(moduleNames).sort((a, b) => {
      const diff = (counts.get(b) ?? 0) - (counts.get(a) ?? 0);
      if (diff !== 0) return diff;
      return a.localeCompare(b, "pt-BR");
    });

    return [
      { value: "all", label: "Todos os módulos", badge: String(total) },
      ...sortedModules.map((m) => {
        const cnt = counts.get(m) ?? 0;
        return {
          value: m,
          label: m,
          badge: cnt > 0 ? String(cnt) : undefined,
        };
      }),
      {
        value: "__none__",
        label: "Sem tela / Geral",
        badge: String(noneCount),
      },
    ];
  }, [activeBoardCards, allScreens, matchesFilters, getCardModuleName]);

  const screenOptions: SelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    let noneCount = 0;
    let total = 0;
    for (const c of activeBoardCards) {
      if (!matchesFilters(c, "screen")) continue;
      total++;
      if (!c.screen_key) {
        noneCount++;
      } else {
        counts.set(c.screen_key, (counts.get(c.screen_key) ?? 0) + 1);
      }
    }

    const scopedScreens =
      moduleFilter !== "all" && moduleFilter !== "__none__"
        ? allScreens.filter((s) => s.moduleName === moduleFilter)
        : allScreens;

    const sortedScreens = [...scopedScreens].sort((a, b) => {
      const ca = counts.get(a.screenKey) ?? 0;
      const cb = counts.get(b.screenKey) ?? 0;
      if (ca > 0 && cb === 0) return -1;
      if (ca === 0 && cb > 0) return 1;
      if (cb !== ca) return cb - ca;
      return a.label.localeCompare(b.label, "pt-BR");
    });

    const opts: SelectOption[] = [
      { value: "", label: "Todas as telas", badge: String(total) },
    ];
    if (moduleFilter === "all" || moduleFilter === "__none__") {
      opts.push({
        value: "__none__",
        label: "Sem tela vinculada (Geral)",
        badge: String(noneCount),
      });
    }
    for (const s of sortedScreens) {
      const cnt = counts.get(s.screenKey) ?? 0;
      opts.push({
        value: s.screenKey,
        label: s.label,
        description: s.moduleName,
        badge: cnt > 0 ? String(cnt) : undefined,
      });
    }
    return opts;
  }, [activeBoardCards, allScreens, moduleFilter, matchesFilters]);

  const progressionFilterOptions: SelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    let noneCount = 0;
    let total = 0;
    for (const c of activeBoardCards) {
      if (!matchesFilters(c, "progression")) continue;
      total++;
      const progId = c.screen_key
        ? getScreenProgressionStatus(c.screen_key)?.id ?? null
        : null;
      if (!progId) {
        noneCount++;
      } else {
        counts.set(progId, (counts.get(progId) ?? 0) + 1);
      }
    }

    return [
      {
        value: "all",
        label: "Todos Status de Progressão",
        badge: String(total),
      },
      ...progressionStatuses.map((st) => ({
        value: st.id,
        label: st.name,
        dotColor: st.color,
        badge: String(counts.get(st.id) ?? 0),
      })),
      {
        value: "__none__",
        label: "Sem tela vinculada",
        badge: String(noneCount),
      },
    ];
  }, [
    activeBoardCards,
    progressionStatuses,
    matchesFilters,
    getScreenProgressionStatus,
  ]);

  const devOptions: SelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    let noneCount = 0;
    let total = 0;
    for (const c of activeBoardCards) {
      if (!matchesFilters(c, "dev")) continue;
      total++;
      if (!c.developer_id) {
        noneCount++;
      } else {
        counts.set(c.developer_id, (counts.get(c.developer_id) ?? 0) + 1);
      }
    }

    const sortedDevs = [...developers].sort((a, b) => {
      const diff = (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name, "pt-BR");
    });

    return [
      { value: "all", label: "Todos os Devs", badge: String(total) },
      ...sortedDevs.map((d) => ({
        value: d.id,
        label: d.name,
        avatarText: d.name.slice(0, 2).toUpperCase(),
        avatarColor: d.avatar_color,
        badge: String(counts.get(d.id) ?? 0),
      })),
      { value: "none", label: "Sem Dev", badge: String(noneCount) },
    ];
  }, [activeBoardCards, developers, matchesFilters]);

  const typeOptions: SelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const c of activeBoardCards) {
      if (!matchesFilters(c, "type")) continue;
      total++;
      counts.set(c.work_item_type, (counts.get(c.work_item_type) ?? 0) + 1);
    }

    return [
      { value: "all", label: "Todos os Tipos", badge: String(total) },
      ...(Object.keys(BOARD_TYPE_META) as QaBoardWorkItemType[]).map((k) => ({
        value: k,
        label: BOARD_TYPE_META[k].label,
        dotColor: BOARD_TYPE_META[k].dotClass,
        badge: String(counts.get(k) ?? 0),
      })),
    ];
  }, [activeBoardCards, matchesFilters]);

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
        `DevOps "${res.boardName}": ${res.cardsImported} novo(s), ${res.cardsUpdated} atualizado(s)${
          (res.screensLinked ?? 0) > 0
            ? `, ${res.screensLinked} tela(s) vinculada(s)`
            : ""
        }${
          res.cardsPushed > 0
            ? `, ${res.cardsPushed} enviado(s)/atualizado(s) no DevOps`
            : ""
        }${
          (res.cardsUnlinked ?? 0) > 0
            ? `, ${res.cardsUnlinked} vínculo(s) excluído(s) no DevOps limpo(s)`
            : ""
        }.`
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

  const filteredCards = useMemo(
    () => activeBoardCards.filter((c) => matchesFilters(c)),
    [activeBoardCards, matchesFilters]
  );

  const activeColCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of activeBoardCards) {
      if (isNestedChildBug(c)) continue;
      map.set(c.column_id, (map.get(c.column_id) ?? 0) + 1);
    }
    return map;
  }, [activeBoardCards, isNestedChildBug]);

  const cardsByColumn = useMemo(() => {
    const map = new Map<string, QaBoardCard[]>();
    for (const col of columns) {
      map.set(col.id, []);
    }
    for (const c of filteredCards) {
      if (isNestedChildBug(c)) continue;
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
  }, [filteredCards, columns, isNestedChildBug]);

  const hasActiveFilters =
    Boolean(searchQuery) ||
    moduleFilter !== "all" ||
    Boolean(screenFilter) ||
    progressionFilter !== "all" ||
    devFilter !== "all" ||
    typeFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setModuleFilter("all");
    setScreenFilter("");
    setProgressionFilter("all");
    setDevFilter("all");
    setTypeFilter("all");
  };

  const openNewCard = useCallback(
    (colId?: string) => {
      setEditingCardId(null);
      setBugParentCard(null);
      setDefaultColForNew(colId || columns[0]?.id || "");
      setCardModalOpen(true);
    },
    [columns]
  );

  const openExistingCard = useCallback((card: QaBoardCard) => {
    setBugParentCard(null);
    setEditingCardId(card.id);
    setDefaultColForNew(card.column_id);
    setCardModalOpen(true);
  }, []);

  const openLaunchBugModal = useCallback((parent: QaBoardCard) => {
    setEditingCardId(null);
    setBugParentCard(parent);
    setDefaultColForNew(parent.column_id);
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
    setBugParentCard(null);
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
      setBoardMemoryCache({
        ...cachedBoard,
        cards: nextCards,
        fetchedAt: Date.now(),
      });
    }

    try {
      await moveBoardCard({
        card: movingCard,
        targetColumnId,
        fromColumnTitle: fromCol?.title ?? "",
        toColumnTitle: toCol.title,
        targetColumnCardIds: nextColIds,
        changed_by: currentUser?.full_name || "QA",
      });
      notify(`#${movingCard.code} → ${toCol.title}`);

      if (
        movingCard.azure_work_item_id != null &&
        azureConfig?.enabled &&
        azureConfig?.has_token
      ) {
        pushBoardCardToAzureDevOps(movingCard.id, false, "column_only")
          .then(() => loadBoard(true))
          .catch((pushErr) => {
            notify(
              `Card movido aqui, mas não foi possível atualizar no DevOps: ${
                pushErr instanceof Error ? pushErr.message : "Erro"
              }`,
              "error"
            );
          });
      }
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
      <div className="flex flex-col gap-4 rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 sm:items-center">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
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

          {/* Filtro Workspace (canto superior direito do cabeçalho) */}
          <div className="flex w-full min-w-0 max-w-full justify-end sm:ml-auto sm:w-auto">
            <BoardWorkspaceFilter
              columns={columns}
              cardCountByColId={activeColCountMap}
              visibleColumnIds={visibleColumnIds}
              onChangeVisibleColumnIds={setVisibleColumnIds}
            />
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
            onClick={() => setTeamsModalOpen(true)}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition-transform active:scale-97",
              teamsActive
                ? "border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
                : "bg-[var(--gmax-surface)] text-[var(--gmax-text)] hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-300"
            )}
            title="Configurar notificações de novos cards e bugs no Microsoft Teams"
          >
            <MessageSquareShare className="h-4 w-4" />
            <span>Teams</span>
            {teamsActive && (
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            )}
          </button>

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
            <span>Novo Card</span>
          </button>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="space-y-2.5 rounded-2xl border bg-[var(--gmax-surface)] p-3.5 shadow-xs">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:flex xl:items-center">
          <form
            role="search"
            autoComplete="off"
            onSubmit={(e) => e.preventDefault()}
            className="relative flex items-center xl:w-[215px] xl:shrink-0"
          >
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
            <input
              id="board-cards-search"
              name="board-cards-search"
              type="search"
              autoComplete="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar card, #ID, DevOps #, tag, tela ou dev..."
              className="min-h-[36px] w-full rounded-xl border bg-[var(--gmax-bg)] py-1.5 pr-8 pl-9 text-[13px] text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpar busca"
                title="Limpar busca"
                className="absolute right-2 rounded-md p-0.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>

          <div className="min-w-0 xl:flex-1">
            <CustomSelect
              size="sm"
              value={moduleFilter}
              onChange={handleModuleFilterChange}
              options={moduleOptions}
              placeholder="Todos os módulos"
              menuMinWidth={220}
            />
          </div>

          <div className="min-w-0 xl:flex-1">
            <CustomSelect
              searchable
              size="sm"
              value={screenFilter}
              onChange={handleScreenFilterChange}
              options={screenOptions}
              placeholder="Todas as telas"
              menuMinWidth={260}
            />
          </div>

          <div className="min-w-0 xl:flex-1">
            <CustomSelect
              size="sm"
              value={progressionFilter}
              onChange={setProgressionFilter}
              options={progressionFilterOptions}
              placeholder="Status de Progressão"
              menuMinWidth={240}
            />
          </div>

          <div className="min-w-0 xl:flex-1">
            <CustomSelect
              size="sm"
              value={devFilter}
              onChange={setDevFilter}
              options={devOptions}
              placeholder="Todos os Devs"
              menuMinWidth={210}
            />
          </div>

          <div className="flex min-w-0 items-center gap-2 xl:flex-1">
            <CustomSelect
              size="sm"
              value={typeFilter}
              onChange={setTypeFilter}
              options={typeOptions}
              placeholder="Todos os Tipos"
              className="min-w-0 flex-1"
              menuMinWidth={190}
            />
            <button
              type="button"
              onClick={() => void loadBoard(false)}
              aria-label="Atualizar board"
              title="Atualizar board"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </button>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--gmax-border)]/70 pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[var(--gmax-text-muted)]">
                Exibindo {filteredCards.length} de {activeBoardCards.length}{" "}
                card(s):
              </span>

              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 font-semibold text-[var(--gmax-blue)] hover:opacity-85"
                >
                  <span>Busca: &ldquo;{searchQuery.trim()}&rdquo;</span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {moduleFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => handleModuleFilterChange("all")}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 font-semibold text-[var(--gmax-blue)] hover:opacity-85"
                >
                  <span>
                    Módulo:{" "}
                    {moduleFilter === "__none__"
                      ? "Sem tela / Geral"
                      : moduleFilter}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {screenFilter && (
                <button
                  type="button"
                  onClick={() => handleScreenFilterChange("")}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 font-semibold text-[var(--gmax-blue)] hover:opacity-85"
                >
                  <span>
                    Tela:{" "}
                    {screenFilter === "__none__"
                      ? "Sem tela vinculada"
                      : findScreenByKey(screenFilter)?.label ?? screenFilter}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {progressionFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setProgressionFilter("all")}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 font-semibold text-[var(--gmax-blue)] hover:opacity-85"
                >
                  <span>
                    Progressão:{" "}
                    {progressionFilter === "__none__"
                      ? "Sem tela vinculada"
                      : progressionStatuses.find(
                          (s) => s.id === progressionFilter
                        )?.name ?? progressionFilter}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {devFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setDevFilter("all")}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 font-semibold text-[var(--gmax-blue)] hover:opacity-85"
                >
                  <span>
                    Dev:{" "}
                    {devFilter === "none"
                      ? "Sem Dev"
                      : devMap.get(devFilter)?.name ?? devFilter}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {typeFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setTypeFilter("all")}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 font-semibold text-[var(--gmax-blue)] hover:opacity-85"
                >
                  <span>Tipo: {BOARD_TYPE_META[typeFilter as QaBoardWorkItemType]?.label ?? typeFilter}</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold text-[var(--gmax-text-muted)] hover:border-rose-300 hover:text-rose-600"
            >
              <X className="h-3 w-3" />
              <span>Limpar filtros</span>
            </button>
          </div>
        )}
      </div>

      {/* Área Principal: Quadro Kanban de Colunas ou Histórico */}
      {viewMode === "history" ? (
        <BoardHistoryView cards={filteredCards} onOpenCard={openExistingCard} />
      ) : hasActiveFilters && filteredCards.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed bg-[var(--gmax-surface)] px-6 py-16 text-center">
          <Search className="mb-3 h-9 w-9 text-[var(--gmax-text-muted)]/60" />
          <p className="text-base font-bold text-[var(--gmax-text)]">
            Nenhum card encontrado com os filtros aplicados
          </p>
          <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
            Tente outro termo de busca ou limpe os filtros para visualizar todos os cards do board.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Limpar filtros</span>
          </button>
        </div>
      ) : visibleColumns.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed bg-[var(--gmax-surface)] py-16 text-center">
          <Columns3 className="mb-3 h-9 w-9 text-[var(--gmax-blue)]" />
          <p className="text-base font-bold text-[var(--gmax-text)]">
            Nenhuma coluna selecionada no Workspace
          </p>
          <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
            Nenhuma coluna foi removida do DevOps. Selecione pelo menos uma coluna no filtro Workspace acima ou exiba todas novamente.
          </p>
          <button
            type="button"
            onClick={() => setVisibleColumnIds(null)}
            className="mt-4 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)]"
          >
            Mostrar todas as colunas
          </button>
        </div>
      ) : (
        <div className="qa-scroll min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto pb-1 sm:snap-none">
          <div className="grid min-h-full min-w-full grid-flow-col auto-cols-[minmax(min(304px,86vw),1fr)] items-stretch gap-5">
            {visibleColumns.map((col) => {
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
                    "group/col flex min-h-[460px] snap-start flex-col rounded-3xl border border-[var(--gmax-border)] bg-[var(--gmax-surface)]/85 p-4 transition-colors duration-150 sm:p-5 dark:bg-[var(--gmax-surface)]/75",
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
                        childBugs={
                          childBugsByParentId.get(card.id) ?? EMPTY_CHILD_BUGS
                        }
                        parentCard={resolveParentCard(card)}
                        isPostQaOrDone={isPostQaOrDoneCol(col)}
                        todayDateKey={todayDateKey}
                        isDragging={dragCardId === card.id}
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onSelectCard={openExistingCard}
                        onLaunchBug={openLaunchBugModal}
                      />
                    ))}

                    {colCards.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => openNewCard(col.id)}
                        className={cn(
                          "flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-10 text-center text-xs transition-all",
                          isDropTarget
                            ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                            : "border-[var(--gmax-border)]/80 text-[var(--gmax-text-muted)]/75 hover:border-[var(--gmax-blue)]/60 hover:text-[var(--gmax-blue)]"
                        )}
                      >
                        <Plus className="mb-1.5 h-5 w-5" />
                        <span className="font-medium">
                          {isDropTarget ? "Soltar card aqui" : "Nenhum card aqui"}
                        </span>
                        {!isDropTarget && (
                          <span className="mt-0.5 text-[11px] opacity-80">
                            Clique para adicionar
                          </span>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openNewCard(col.id)}
                        className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-[var(--gmax-text-muted)] opacity-100 transition-opacity hover:bg-[var(--gmax-bg)] hover:text-[var(--gmax-blue)] sm:opacity-0 sm:group-hover/col:opacity-100"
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
      {cardDrawerMounted && (
        <BoardCardDrawer
          open={cardModalOpen}
          card={editingCard}
          columns={columns}
          defaultColumnId={defaultColForNew}
          defaultScreenKey={screenFilter}
          parentCardForBug={bugParentCard}
          allCards={cards}
          azureConfig={azureConfig}
          teamsConfig={teamsConfig}
          onClose={handleCloseCardModal}
          onSaved={handleBoardReload}
          onSwitchToCard={openExistingCard}
          onStartLaunchBug={openLaunchBugModal}
          onOpenTeamsDesktopPost={setTeamsPostDraft}
        />
      )}

      {/* Drawer Configuração das Colunas */}
      {columnsDrawerOpen && (
        <BoardColumnsConfigDrawer
          open={columnsDrawerOpen}
          columns={columns}
          cards={cards}
          onClose={handleCloseColumnsDrawer}
          onUpdated={handleBoardReload}
        />
      )}

      {retentionModalOpen && (
        <RetentionConfigModal
          open={retentionModalOpen}
          onClose={() => setRetentionModalOpen(false)}
        />
      )}

      {azureModalOpen && (
        <AzureDevOpsConfigModal
          open={azureModalOpen}
          config={azureConfig}
          pendingLocalCount={pendingLocalForAzureCount}
          onClose={() => setAzureModalOpen(false)}
          onConfigUpdated={setAzureConfig}
          onSynced={handleBoardReload}
        />
      )}

      {teamsModalOpen && (
        <TeamsConfigModal
          open={teamsModalOpen}
          config={teamsConfig}
          onClose={() => setTeamsModalOpen(false)}
          onConfigUpdated={setTeamsConfig}
        />
      )}

      {teamsPostDraft && (
        <TeamsDesktopPostModal
          post={teamsPostDraft}
          channelName={teamsConfig?.channel_name || "Cards"}
          onClose={() => setTeamsPostDraft(null)}
        />
      )}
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
