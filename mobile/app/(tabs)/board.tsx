import React, {
  useCallback,
  useDeferredValue,
  useMemo,
  useState,
} from "react";
import { useFocusEffect, useRouter } from "expo-router";
import {
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ArrowUpDown,
  RotateCcw,
  Search,
  SlidersHorizontal,
  XCircle,
} from "lucide-react-native";
import { BoardCardItem } from "@/components/BoardCardItem";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { QuickMoveModal } from "@/components/QuickMoveModal";
import { SkeletonCardList } from "@/components/SkeletonCard";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import type { QaBoardCard, QaBoardWorkItemType } from "@/types";
import {
  getDueDateDiffDays,
  getPriorityMeta,
  isApprovedColumnTitle,
  isCardLinkedToUser,
  isCardOverdue,
  isDevColumnTitle,
  isQaColumnTitle,
  isQaRoleUser,
  isRejectedColumnTitle,
  normText,
} from "@/utils/text";

const ALL_COLUMNS_ID = "__ALL__";
type WorkTypeFilter = QaBoardWorkItemType | "all";
type SortMode = "recent" | "deadline" | "priority";

const TYPE_OPTIONS: Array<{ id: WorkTypeFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "bug", label: "Bugs" },
  { id: "alteracao", label: "Alterações" },
  { id: "melhoria", label: "Melhorias" },
  { id: "tarefa", label: "Tarefas" },
];

const SORT_OPTIONS: Array<{ id: SortMode; label: string }> = [
  { id: "recent", label: "Recentes" },
  { id: "deadline", label: "Prazo" },
  { id: "priority", label: "Prioridade" },
];

export default function BoardScreen() {
  const router = useRouter();
  const { palette, user } = useAuth();
  const {
    columns,
    cards,
    cardMetaMap,
    developers,
    linkedDeveloperIds,
    refreshing,
    initialLoaded,
    consumePendingBoardFilter,
    refreshAll,
  } = useData();

  const [selectedColumnId, setSelectedColumnId] =
    useState<string>(ALL_COLUMNS_ID);
  const [onlyMine, setOnlyMine] = useState<boolean>(false);
  const [workType, setWorkType] = useState<WorkTypeFilter>("all");
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [onlyHighPriority, setOnlyHighPriority] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [quickMoveCard, setQuickMoveCard] = useState<QaBoardCard | null>(null);

  const devMap = useMemo(
    () => new Map(developers.map((d) => [d.id, d])),
    [developers]
  );

  const colMap = useMemo(
    () => new Map(columns.map((c) => [c.id, c])),
    [columns]
  );

  const canFilterMine = linkedDeveloperIds.length > 0 || isQaRoleUser(user);

  // Consome filtros vindos dos KPIs da Home
  useFocusEffect(
    useCallback(() => {
      const pending = consumePendingBoardFilter();
      if (!pending) return;

      if (pending.onlyMine !== undefined) {
        setOnlyMine(pending.onlyMine && canFilterMine);
      }
      if (pending.workType !== undefined) {
        setWorkType(pending.workType);
      }
      if (pending.onlyOverdue !== undefined) {
        setOnlyOverdue(pending.onlyOverdue);
        if (pending.onlyOverdue) setFiltersOpen(true);
      }
      if (pending.onlyHighPriority !== undefined) {
        setOnlyHighPriority(pending.onlyHighPriority);
      }
      if (pending.search !== undefined) {
        setSearch(pending.search);
      }

      if (pending.columnId) {
        setSelectedColumnId(pending.columnId);
      } else if (pending.columnPreset) {
        const matched = columns.find((col) => {
          if (pending.columnPreset === "dev") return isDevColumnTitle(col.title);
          if (pending.columnPreset === "qa") return isQaColumnTitle(col.title);
          if (pending.columnPreset === "rejected")
            return isRejectedColumnTitle(col.title);
          if (pending.columnPreset === "approved")
            return isApprovedColumnTitle(col.title) || col.is_done;
          return false;
        });
        setSelectedColumnId(matched ? matched.id : ALL_COLUMNS_ID);
      } else {
        setSelectedColumnId(ALL_COLUMNS_ID);
      }
    }, [consumePendingBoardFilter, columns, canFilterMine])
  );

  const activeFilterCount =
    (workType !== "all" ? 1 : 0) +
    (onlyOverdue ? 1 : 0) +
    (onlyHighPriority ? 1 : 0) +
    (sortMode !== "recent" ? 1 : 0);

  const baseFilteredCards = useMemo(() => {
    const q = normText(deferredSearch);
    return cards.filter((c) => {
      if (onlyMine && canFilterMine) {
        if (
          !isCardLinkedToUser({
            card: c,
            user,
            linkedDeveloperIds,
            columnTitle: colMap.get(c.column_id)?.title,
          })
        ) {
          return false;
        }
      }
      if (workType !== "all" && c.work_item_type !== workType) return false;
      if (onlyOverdue && !isCardOverdue(c)) return false;
      if (
        onlyHighPriority &&
        c.priority !== "critica" &&
        c.priority !== "alta"
      ) {
        return false;
      }
      if (!q) return true;
      const meta = cardMetaMap.get(c.id);
      if (meta) return meta.searchText.includes(q);
      return (
        normText(c.title).includes(q) ||
        normText(c.screen_name).includes(q) ||
        String(c.code).includes(q) ||
        String(c.azure_work_item_id || "").includes(q)
      );
    });
  }, [
    cards,
    onlyMine,
    canFilterMine,
    user,
    linkedDeveloperIds,
    colMap,
    workType,
    onlyOverdue,
    onlyHighPriority,
    deferredSearch,
    cardMetaMap,
  ]);

  const countByCol = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of baseFilteredCards) {
      map.set(c.column_id, (map.get(c.column_id) ?? 0) + 1);
    }
    return map;
  }, [baseFilteredCards]);

  const filteredCards = useMemo(() => {
    const list =
      selectedColumnId === ALL_COLUMNS_ID
        ? baseFilteredCards
        : baseFilteredCards.filter((c) => c.column_id === selectedColumnId);

    const sorted = [...list];
    if (sortMode === "deadline") {
      sorted.sort((a, b) => {
        const da = getDueDateDiffDays(a.due_date);
        const db = getDueDateDiffDays(b.due_date);
        if (da === null && db === null) return 0;
        if (da === null) return 1;
        if (db === null) return -1;
        return da - db;
      });
    } else if (sortMode === "priority") {
      sorted.sort(
        (a, b) =>
          getPriorityMeta(b.priority).weight -
          getPriorityMeta(a.priority).weight
      );
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
    }
    return sorted;
  }, [baseFilteredCards, selectedColumnId, sortMode]);

  const clearAllFilters = () => {
    setSelectedColumnId(ALL_COLUMNS_ID);
    setWorkType("all");
    setOnlyOverdue(false);
    setOnlyHighPriority(false);
    setSortMode("recent");
    setSearch("");
    setOnlyMine(false);
  };

  const hasAnyFilter =
    selectedColumnId !== ALL_COLUMNS_ID ||
    activeFilterCount > 0 ||
    search.trim().length > 0 ||
    onlyMine;

  const handleOpenCard = useCallback(
    (cardId: string) => {
      router.push(`/card/${encodeURIComponent(cardId)}`);
    },
    [router]
  );

  const keyExtractor = useCallback((item: QaBoardCard) => item.id, []);
  const showColPill = selectedColumnId === ALL_COLUMNS_ID;

  const renderItem = useCallback(
    ({ item }: { item: QaBoardCard }) => (
      <BoardCardItem
        card={item}
        meta={cardMetaMap.get(item.id)}
        column={colMap.get(item.column_id)}
        developer={
          item.developer_id ? devMap.get(item.developer_id) : undefined
        }
        showColumnPill={showColPill}
        onPressCard={handleOpenCard}
        onQuickMove={setQuickMoveCard}
      />
    ),
    [cardMetaMap, colMap, devMap, showColPill, handleOpenCard]
  );

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: palette.text }]}>Board</Text>
            <Text style={[styles.subCount, { color: palette.textMuted }]}>
              {filteredCards.length} card(s) exibido(s)
            </Text>
          </View>

          <View style={styles.headerActions}>
            {canFilterMine ? (
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => setOnlyMine((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ selected: onlyMine }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: onlyMine ? palette.brand : palette.surface,
                    borderColor: onlyMine ? palette.brand : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: onlyMine ? "#ffffff" : palette.text },
                  ]}
                >
                  {onlyMine ? "Meus" : "Todos"}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => setFiltersOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel="Abrir filtros avançados"
              style={[
                styles.filterBtn,
                {
                  backgroundColor:
                    filtersOpen || activeFilterCount > 0
                      ? palette.brandSoft
                      : palette.surface,
                  borderColor:
                    filtersOpen || activeFilterCount > 0
                      ? palette.brand
                      : palette.border,
                },
              ]}
            >
              <SlidersHorizontal
                size={15}
                color={
                  filtersOpen || activeFilterCount > 0
                    ? palette.brand
                    : palette.text
                }
              />
              {activeFilterCount > 0 ? (
                <View
                  style={[
                    styles.filterCountDot,
                    { backgroundColor: palette.brand },
                  ]}
                >
                  <Text style={styles.filterCountText}>
                    {activeFilterCount}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchWrap}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Search size={17} color={palette.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar por #code, #DevOps, título ou tela..."
              placeholderTextColor={palette.textMuted}
              returnKeyType="search"
              style={[styles.searchInput, { color: palette.text }]}
            />
            {search.length > 0 ? (
              <TouchableOpacity
                onPress={() => setSearch("")}
                hitSlop={8}
                accessibilityLabel="Limpar busca"
              >
                <XCircle size={17} color={palette.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Expandable Advanced Filter Panel */}
        {filtersOpen ? (
          <View style={styles.filterPanelWrap}>
            <GlassSurface radius={14} contentStyle={styles.filterPanel}>
              <View style={styles.filterGroup}>
                <Text
                  style={[styles.filterLabel, { color: palette.textMuted }]}
                >
                  TIPO DE ITEM
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  {TYPE_OPTIONS.map((opt) => {
                    const active = workType === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        onPress={() => setWorkType(opt.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? palette.brand
                              : palette.surfaceMuted,
                            borderColor: active
                              ? palette.brand
                              : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? "#ffffff" : palette.text },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={styles.filterGroup}>
                <Text
                  style={[styles.filterLabel, { color: palette.textMuted }]}
                >
                  FILTROS RÁPIDOS & ORDENAÇÃO
                </Text>
                <View style={styles.quickRow}>
                  <TouchableOpacity
                    onPress={() => setOnlyOverdue((v) => !v)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: onlyOverdue
                          ? palette.dangerSoft
                          : palette.surfaceMuted,
                        borderColor: onlyOverdue
                          ? palette.danger
                          : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: onlyOverdue
                            ? palette.dangerText
                            : palette.text,
                        },
                      ]}
                    >
                      Só atrasados
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setOnlyHighPriority((v) => !v)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: onlyHighPriority
                          ? palette.warningSoft
                          : palette.surfaceMuted,
                        borderColor: onlyHighPriority
                          ? palette.warning
                          : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: onlyHighPriority
                            ? palette.warningText
                            : palette.text,
                        },
                      ]}
                    >
                      Crítica / Alta
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.sortRow}>
                  <ArrowUpDown size={13} color={palette.textMuted} />
                  {SORT_OPTIONS.map((opt) => {
                    const active = sortMode === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        onPress={() => setSortMode(opt.id)}
                        style={[
                          styles.sortChip,
                          {
                            backgroundColor: active
                              ? palette.brandSoft
                              : "transparent",
                            borderColor: active
                              ? palette.brand
                              : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sortChipText,
                            {
                              color: active
                                ? palette.brand
                                : palette.textMuted,
                            },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {hasAnyFilter ? (
                <TouchableOpacity
                  onPress={clearAllFilters}
                  style={styles.clearBtn}
                >
                  <RotateCcw size={13} color={palette.brand} />
                  <Text
                    style={[styles.clearBtnText, { color: palette.brand }]}
                  >
                    Limpar todos os filtros
                  </Text>
                </TouchableOpacity>
              ) : null}
            </GlassSurface>
          </View>
        ) : null}

        {/* Column Tabs */}
        <View style={styles.tabsWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsRow}
          >
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => setSelectedColumnId(ALL_COLUMNS_ID)}
              style={[
                styles.colTab,
                {
                  backgroundColor:
                    selectedColumnId === ALL_COLUMNS_ID
                      ? palette.brandSoft
                      : palette.surface,
                  borderColor:
                    selectedColumnId === ALL_COLUMNS_ID
                      ? palette.brand
                      : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.colTitle,
                  {
                    color:
                      selectedColumnId === ALL_COLUMNS_ID
                        ? palette.brand
                        : palette.text,
                  },
                ]}
              >
                Todas ({baseFilteredCards.length})
              </Text>
            </TouchableOpacity>

            {columns.map((col) => {
              const active = col.id === selectedColumnId;
              const count = countByCol.get(col.id) ?? 0;
              return (
                <TouchableOpacity
                  key={col.id}
                  activeOpacity={0.82}
                  onPress={() => setSelectedColumnId(col.id)}
                  style={[
                    styles.colTab,
                    {
                      backgroundColor: active
                        ? palette.brandSoft
                        : palette.surface,
                      borderColor: active ? palette.brand : palette.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.colDot,
                      { backgroundColor: col.color || palette.brand },
                    ]}
                  />
                  <Text
                    style={[
                      styles.colTitle,
                      { color: active ? palette.brand : palette.text },
                    ]}
                  >
                    {col.title} ({count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {!initialLoaded && cards.length === 0 ? (
          <View style={styles.listContent}>
            <SkeletonCardList count={4} />
          </View>
        ) : (
          <FlatList
            data={filteredCards}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
            initialNumToRender={8}
            maxToRenderPerBatch={6}
            windowSize={5}
            updateCellsBatchingPeriod={40}
            removeClippedSubviews={Platform.OS === "android"}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void refreshAll(false)}
                tintColor={palette.brand}
              />
            }
            ListEmptyComponent={
              <GlassSurface radius={14} contentStyle={styles.emptyBox}>
                <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                  Nenhum card encontrado com os filtros atuais.
                </Text>
                {hasAnyFilter ? (
                  <TouchableOpacity
                    onPress={clearAllFilters}
                    style={[
                      styles.emptyResetBtn,
                      { backgroundColor: palette.brandSoft },
                    ]}
                  >
                    <Text
                      style={[styles.emptyResetText, { color: palette.brand }]}
                    >
                      Limpar filtros
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </GlassSurface>
            }
          />
        )}

        <QuickMoveModal
          visible={Boolean(quickMoveCard)}
          card={quickMoveCard}
          onClose={() => setQuickMoveCard(null)}
        />
      </SafeAreaView>
    </LiquidBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  subCount: {
    fontSize: 12,
    marginTop: 1,
    fontWeight: "500",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  filterPill: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  filterBtn: {
    height: 36,
    minWidth: 36,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  filterCountDot: {
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  filterCountText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "800",
  },
  searchWrap: {
    paddingHorizontal: 16,
  },
  searchBox: {
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 8,
  },
  filterPanelWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  filterPanel: {
    padding: 12,
    gap: 10,
  },
  filterGroup: {
    gap: 6,
  },
  filterLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  chipRow: {
    gap: 6,
  },
  quickRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  sortChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  sortChipText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingTop: 2,
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  tabsWrapper: {
    paddingVertical: 10,
  },
  tabsRow: {
    paddingHorizontal: 16,
    gap: 7,
  },
  colTab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  colDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  colTitle: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 10,
  },
  emptyBox: {
    padding: 24,
    alignItems: "center",
    gap: 10,
    marginTop: 8,
  },
  emptyText: {
    fontSize: 13.5,
    textAlign: "center",
  },
  emptyResetBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  emptyResetText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
});
