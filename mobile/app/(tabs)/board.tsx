import React, {
  useCallback,
  useDeferredValue,
  useMemo,
  useState,
} from "react";
import { useFocusEffect, useRouter } from "expo-router";
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  ArrowUpDown,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
  XCircle,
} from "lucide-react-native";
import { BoardCardItem } from "@/components/BoardCardItem";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { LiquidButton } from "@/components/LiquidButton";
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
  const insets = useSafeAreaInsets();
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

  const activeWorkTypeLabel =
    TYPE_OPTIONS.find((t) => t.id === workType)?.label ?? workType;
  const activeSortLabel =
    SORT_OPTIONS.find((s) => s.id === sortMode)?.label ?? sortMode;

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
          <View style={styles.headerTitleWrap}>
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
                  numberOfLines={1}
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
              onPress={() => setFiltersOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Abrir filtros avançados"
              style={[
                styles.filterBtn,
                {
                  backgroundColor:
                    activeFilterCount > 0 ? palette.brandSoft : palette.surface,
                  borderColor:
                    activeFilterCount > 0 ? palette.brand : palette.border,
                },
              ]}
            >
              <SlidersHorizontal
                size={15}
                color={activeFilterCount > 0 ? palette.brand : palette.text}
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

        {/* Faixa compacta SOMENTE quando há filtros avançados ativos */}
        {activeFilterCount > 0 ? (
          <View style={styles.activeChipsWrap}>
            {workType !== "all" ? (
              <TouchableOpacity
                onPress={() => setWorkType("all")}
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: palette.brandSoft,
                    borderColor: palette.brand + "45",
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.activeChipText, { color: palette.brand }]}
                >
                  {activeWorkTypeLabel}
                </Text>
                <X size={12} color={palette.brand} />
              </TouchableOpacity>
            ) : null}

            {onlyOverdue ? (
              <TouchableOpacity
                onPress={() => setOnlyOverdue(false)}
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: palette.dangerSoft,
                    borderColor: palette.danger + "45",
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.activeChipText,
                    { color: palette.dangerText },
                  ]}
                >
                  Atrasados
                </Text>
                <X size={12} color={palette.dangerText} />
              </TouchableOpacity>
            ) : null}

            {onlyHighPriority ? (
              <TouchableOpacity
                onPress={() => setOnlyHighPriority(false)}
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: palette.warningSoft,
                    borderColor: palette.warning + "45",
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.activeChipText,
                    { color: palette.warningText },
                  ]}
                >
                  Crítica/Alta
                </Text>
                <X size={12} color={palette.warningText} />
              </TouchableOpacity>
            ) : null}

            {sortMode !== "recent" ? (
              <TouchableOpacity
                onPress={() => setSortMode("recent")}
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                ]}
              >
                <ArrowUpDown size={11} color={palette.textMuted} />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.activeChipText,
                    { color: palette.textMuted },
                  ]}
                >
                  {activeSortLabel}
                </Text>
                <X size={12} color={palette.textMuted} />
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              onPress={clearAllFilters}
              style={styles.clearInlineBtn}
            >
              <RotateCcw size={12} color={palette.brand} />
              <Text
                style={[styles.clearInlineText, { color: palette.brand }]}
              >
                Limpar
              </Text>
            </TouchableOpacity>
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
                numberOfLines={1}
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
                    numberOfLines={1}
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

        {/* Bottom Sheet Modal de Filtros (100% responsivo com flexWrap) */}
        <Modal
          visible={filtersOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setFiltersOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setFiltersOpen(false)}
            />
            <View
              style={[
                styles.sheet,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  paddingBottom: Math.max(insets.bottom, 18),
                },
              ]}
            >
              <View
                style={[styles.handle, { backgroundColor: palette.border }]}
              />

              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleWrap}>
                  <Text style={[styles.sheetTitle, { color: palette.text }]}>
                    Filtros e Ordenação
                  </Text>
                  <Text
                    style={[styles.sheetSub, { color: palette.textMuted }]}
                  >
                    {filteredCards.length} card(s) correspondente(s)
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setFiltersOpen(false)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Fechar filtros"
                  style={[
                    styles.sheetCloseBtn,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <X size={18} color={palette.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.sheetBody}
              >
                <View style={styles.filterGroup}>
                  <Text
                    style={[styles.filterLabel, { color: palette.textMuted }]}
                  >
                    TIPO DE ITEM
                  </Text>
                  <View style={styles.wrapRow}>
                    {TYPE_OPTIONS.map((opt) => {
                      const active = workType === opt.id;
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          activeOpacity={0.82}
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
                            numberOfLines={1}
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
                  </View>
                </View>

                <View style={styles.filterGroup}>
                  <Text
                    style={[styles.filterLabel, { color: palette.textMuted }]}
                  >
                    FILTROS RÁPIDOS
                  </Text>
                  <View style={styles.wrapRow}>
                    <TouchableOpacity
                      activeOpacity={0.82}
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
                        numberOfLines={1}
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
                      activeOpacity={0.82}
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
                        numberOfLines={1}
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
                </View>

                <View style={styles.filterGroup}>
                  <Text
                    style={[styles.filterLabel, { color: palette.textMuted }]}
                  >
                    ORDENAÇÃO
                  </Text>
                  <View style={styles.wrapRow}>
                    {SORT_OPTIONS.map((opt) => {
                      const active = sortMode === opt.id;
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          activeOpacity={0.82}
                          onPress={() => setSortMode(opt.id)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active
                                ? palette.brandSoft
                                : palette.surfaceMuted,
                              borderColor: active
                                ? palette.brand
                                : palette.border,
                            },
                          ]}
                        >
                          <ArrowUpDown
                            size={12}
                            color={active ? palette.brand : palette.textMuted}
                          />
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.chipText,
                              {
                                color: active ? palette.brand : palette.text,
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
              </ScrollView>

              <View
                style={[styles.sheetFooter, { borderTopColor: palette.border }]}
              >
                <LiquidButton
                  label="Limpar"
                  variant="secondary"
                  size="sm"
                  onPress={clearAllFilters}
                  icon={<RotateCcw size={14} color={palette.text} />}
                  style={styles.sheetClearBtn}
                />
                <LiquidButton
                  label={`Aplicar (${filteredCards.length})`}
                  size="sm"
                  onPress={() => setFiltersOpen(false)}
                  style={styles.sheetApplyBtn}
                />
              </View>
            </View>
          </View>
        </Modal>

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
    gap: 10,
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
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
  activeChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 9,
  },
  activeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  activeChipText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  clearInlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  clearInlineText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  tabsWrapper: {
    paddingVertical: 10,
  },
  tabsRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  colTab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: "78%",
    gap: 14,
  },
  handle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    marginBottom: 2,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  sheetTitleWrap: {
    flex: 1,
    gap: 2,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: "800",
  },
  sheetSub: {
    fontSize: 12,
    fontWeight: "500",
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetBody: {
    gap: 16,
    paddingBottom: 6,
  },
  filterGroup: {
    gap: 8,
  },
  filterLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "700",
  },
  sheetFooter: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sheetClearBtn: {
    flex: 1,
  },
  sheetApplyBtn: {
    flex: 2,
  },
});
