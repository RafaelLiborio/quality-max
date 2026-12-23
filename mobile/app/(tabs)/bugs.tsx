import React, {
  useCallback,
  useDeferredValue,
  useMemo,
  useState,
} from "react";
import { useRouter } from "expo-router";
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
  AlertTriangle,
  Bug,
  Clock,
  Search,
  Smile,
  XCircle,
} from "lucide-react-native";
import { BoardCardItem } from "@/components/BoardCardItem";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { QuickMoveModal } from "@/components/QuickMoveModal";
import { SkeletonCardList } from "@/components/SkeletonCard";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import type { QaBoardCard } from "@/types";
import {
  isApprovedColumnTitle,
  isCardLinkedToUser,
  isCardOverdue,
  isQaRoleUser,
  isRejectedColumnTitle,
  normText,
} from "@/utils/text";

type BugSubFilter = "all" | "rejected" | "bugs" | "with_children" | "overdue";

const SUB_FILTERS: Array<{ id: BugSubFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "rejected", label: "Reprovados" },
  { id: "bugs", label: "Bugs" },
  { id: "with_children", label: "Com Bugs Filhos" },
  { id: "overdue", label: "Atrasados" },
];

export default function BugsScreen() {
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
    refreshAll,
  } = useData();
  const [onlyMine, setOnlyMine] = useState(false);
  const [subFilter, setSubFilter] = useState<BugSubFilter>("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [quickMoveCard, setQuickMoveCard] = useState<QaBoardCard | null>(null);

  const colMap = useMemo(
    () => new Map(columns.map((c) => [c.id, c])),
    [columns]
  );
  const devMap = useMemo(
    () => new Map(developers.map((d) => [d.id, d])),
    [developers]
  );

  const canFilterMine = linkedDeveloperIds.length > 0 || isQaRoleUser(user);

  const baseBugCards = useMemo(() => {
    return cards.filter((c) => {
      const col = colMap.get(c.column_id);
      if (onlyMine && canFilterMine) {
        if (
          !isCardLinkedToUser({
            card: c,
            user,
            linkedDeveloperIds,
            columnTitle: col?.title,
          })
        ) {
          return false;
        }
      }
      if (isApprovedColumnTitle(col?.title) || col?.is_done) return false;
      return (
        c.work_item_type === "bug" ||
        isRejectedColumnTitle(col?.title) ||
        (c.child_bugs?.length ?? 0) > 0
      );
    });
  }, [cards, onlyMine, canFilterMine, user, linkedDeveloperIds, colMap]);

  const stats = useMemo(() => {
    let rejected = 0;
    let pureBugs = 0;
    let overdue = 0;
    for (const c of baseBugCards) {
      if (isRejectedColumnTitle(colMap.get(c.column_id)?.title)) rejected += 1;
      if (c.work_item_type === "bug") pureBugs += 1;
      if (isCardOverdue(c)) overdue += 1;
    }
    return { rejected, pureBugs, overdue };
  }, [baseBugCards, colMap]);

  const visibleCards = useMemo(() => {
    const q = normText(deferredSearch);
    return baseBugCards.filter((c) => {
      if (
        subFilter === "rejected" &&
        !isRejectedColumnTitle(colMap.get(c.column_id)?.title)
      ) {
        return false;
      }
      if (subFilter === "bugs" && c.work_item_type !== "bug") return false;
      if (
        subFilter === "with_children" &&
        (c.child_bugs?.length ?? 0) === 0
      ) {
        return false;
      }
      if (subFilter === "overdue" && !isCardOverdue(c)) return false;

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
  }, [baseBugCards, subFilter, colMap, deferredSearch, cardMetaMap]);

  const handleOpenCard = useCallback(
    (cardId: string) => {
      router.push(`/card/${encodeURIComponent(cardId)}`);
    },
    [router]
  );

  const keyExtractor = useCallback((item: QaBoardCard) => item.id, []);

  const renderItem = useCallback(
    ({ item }: { item: QaBoardCard }) => (
      <BoardCardItem
        card={item}
        meta={cardMetaMap.get(item.id)}
        column={colMap.get(item.column_id)}
        developer={
          item.developer_id ? devMap.get(item.developer_id) : undefined
        }
        showColumnPill
        onPressCard={handleOpenCard}
        onQuickMove={setQuickMoveCard}
      />
    ),
    [cardMetaMap, colMap, devMap, handleOpenCard]
  );

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: palette.text }]}>
              Bugs & Reprovações
            </Text>
            <Text style={[styles.subtitle, { color: palette.textMuted }]}>
              {visibleCards.length} item(ns) aguardando ação
            </Text>
          </View>
          {canFilterMine ? (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => setOnlyMine((v) => !v)}
              style={[
                styles.pillBtn,
                {
                  backgroundColor: onlyMine ? palette.danger : palette.surface,
                  borderColor: onlyMine ? palette.danger : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: onlyMine ? "#ffffff" : palette.text },
                ]}
              >
                {onlyMine ? "Meus" : "Todos"}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Summary pills */}
        <View style={styles.summaryRow}>
          <TouchableOpacity
            onPress={() =>
              setSubFilter((f) => (f === "rejected" ? "all" : "rejected"))
            }
            style={[
              styles.summaryPill,
              {
                backgroundColor: palette.dangerSoft,
                borderColor:
                  subFilter === "rejected"
                    ? palette.danger
                    : palette.danger + "30",
              },
            ]}
          >
            <AlertTriangle size={13} color={palette.dangerText} />
            <Text
              numberOfLines={1}
              style={[styles.summaryText, { color: palette.dangerText }]}
            >
              {stats.rejected} Reprov.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              setSubFilter((f) => (f === "bugs" ? "all" : "bugs"))
            }
            style={[
              styles.summaryPill,
              {
                backgroundColor: palette.warningSoft,
                borderColor:
                  subFilter === "bugs"
                    ? palette.warning
                    : palette.warning + "30",
              },
            ]}
          >
            <Bug size={13} color={palette.warningText} />
            <Text
              numberOfLines={1}
              style={[styles.summaryText, { color: palette.warningText }]}
            >
              {stats.pureBugs} Bugs
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              setSubFilter((f) => (f === "overdue" ? "all" : "overdue"))
            }
            style={[
              styles.summaryPill,
              {
                backgroundColor: palette.surface,
                borderColor:
                  subFilter === "overdue" ? palette.danger : palette.border,
              },
            ]}
          >
            <Clock
              size={13}
              color={
                stats.overdue > 0 ? palette.dangerText : palette.textMuted
              }
            />
            <Text
              numberOfLines={1}
              style={[
                styles.summaryText,
                {
                  color:
                    stats.overdue > 0 ? palette.dangerText : palette.textMuted,
                },
              ]}
            >
              {stats.overdue} Atras.
            </Text>
          </TouchableOpacity>
        </View>

        {/* Search */}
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
            <Search size={16} color={palette.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar bug por #code, título ou tela..."
              placeholderTextColor={palette.textMuted}
              returnKeyType="search"
              style={[styles.searchInput, { color: palette.text }]}
            />
            {search.length > 0 ? (
              <TouchableOpacity onPress={() => setSearch("")} hitSlop={8}>
                <XCircle size={16} color={palette.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Sub-filters */}
        <View style={styles.tabsWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsRow}
          >
            {SUB_FILTERS.map((f) => {
              const active = subFilter === f.id;
              return (
                <TouchableOpacity
                  key={f.id}
                  onPress={() => setSubFilter(f.id)}
                  style={[
                    styles.subTab,
                    {
                      backgroundColor: active
                        ? palette.brandSoft
                        : palette.surface,
                      borderColor: active ? palette.brand : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.subTabText,
                      { color: active ? palette.brand : palette.text },
                    ]}
                  >
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {!initialLoaded && cards.length === 0 ? (
          <View style={styles.listContent}>
            <SkeletonCardList count={3} />
          </View>
        ) : (
          <FlatList
            data={visibleCards}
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
                <View
                  style={[
                    styles.emptyIconCircle,
                    { backgroundColor: palette.successSoft },
                  ]}
                >
                  <Smile size={24} color={palette.success} />
                </View>
                <Text style={[styles.emptyTitle, { color: palette.text }]}>
                  Nenhum bug encontrado
                </Text>
                <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                  {subFilter !== "all" || search.trim()
                    ? "Tente limpar a busca ou o filtro selecionado."
                    : "Todos os bugs vinculados já foram resolvidos ou aprovados."}
                </Text>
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
    paddingBottom: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
    fontWeight: "500",
  },
  pillBtn: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  summaryRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  summaryPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  summaryText: {
    fontSize: 11.5,
    fontWeight: "700",
    flexShrink: 1,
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
  tabsWrapper: {
    paddingVertical: 10,
  },
  tabsRow: {
    paddingHorizontal: 16,
    gap: 7,
  },
  subTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  subTabText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 10,
  },
  emptyBox: {
    padding: 26,
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
});
