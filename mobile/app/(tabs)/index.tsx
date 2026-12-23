import React, { useCallback, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AlertCircle,
  Bell,
  Bug,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from "lucide-react-native";
import { BoardCardItem } from "@/components/BoardCardItem";
import { BrandHeaderLogo } from "@/components/BrandHeaderLogo";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { QuickMoveModal } from "@/components/QuickMoveModal";
import { SkeletonCardList, SkeletonKpiGrid } from "@/components/SkeletonCard";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import type { QaBoardCard } from "@/types";
import {
  formatSyncTimestamp,
  isApprovedColumnTitle,
  isCardLinkedToUser,
  isCardOverdue,
  isDevColumnTitle,
  isQaColumnTitle,
  isQaRoleUser,
  isRejectedColumnTitle,
} from "@/utils/text";

type ScopeMode = "auto" | "mine" | "all";

export default function HomeScreen() {
  const router = useRouter();
  const { user, palette, themeMode, setThemeMode } = useAuth();
  const {
    columns,
    cards,
    cardMetaMap,
    developers,
    linkedDeveloperIds,
    unreadCount,
    refreshing,
    initialLoaded,
    syncError,
    lastSyncedAt,
    setPendingBoardFilter,
    refreshAll,
  } = useData();
  const [scopeMode, setScopeMode] = useState<ScopeMode>("auto");
  const [quickMoveCard, setQuickMoveCard] = useState<QaBoardCard | null>(null);

  const handleOpenCard = useCallback(
    (cardId: string) => {
      router.push(`/card/${encodeURIComponent(cardId)}`);
    },
    [router]
  );

  const colMap = useMemo(
    () => new Map(columns.map((c) => [c.id, c])),
    [columns]
  );
  const devMap = useMemo(
    () => new Map(developers.map((d) => [d.id, d])),
    [developers]
  );

  const isQaUser = isQaRoleUser(user);

  const linkedCards = useMemo(() => {
    return cards.filter((c) =>
      isCardLinkedToUser({
        card: c,
        user,
        linkedDeveloperIds,
        columnTitle: colMap.get(c.column_id)?.title,
      })
    );
  }, [cards, user, linkedDeveloperIds, colMap]);

  const effectiveScope: "mine" | "all" =
    scopeMode === "all"
      ? "all"
      : scopeMode === "mine"
        ? "mine"
        : linkedCards.length > 0
          ? "mine"
          : "all";

  const scopedCards = effectiveScope === "mine" ? linkedCards : cards;

  const metrics = useMemo(() => {
    let bugs = 0;
    let inDev = 0;
    let inQa = 0;
    let done = 0;
    let overdue = 0;
    for (const c of scopedCards) {
      const col = colMap.get(c.column_id);
      if (isApprovedColumnTitle(col?.title) || col?.is_done) {
        done += 1;
        continue;
      }
      if (isCardOverdue(c)) overdue += 1;
      if (c.work_item_type === "bug" || isRejectedColumnTitle(col?.title)) {
        bugs += 1;
      } else if (isQaColumnTitle(col?.title)) {
        inQa += 1;
      } else {
        inDev += 1;
      }
    }
    const total = Math.max(scopedCards.length, 0);
    return { bugs, inDev, inQa, done, overdue, total };
  }, [scopedCards, colMap]);

  const urgentCards = useMemo(() => {
    return scopedCards
      .filter((c) => {
        const col = colMap.get(c.column_id);
        if (isApprovedColumnTitle(col?.title) || col?.is_done) return false;
        const isRej = isRejectedColumnTitle(col?.title);
        const hasBugs = (c.child_bugs?.length ?? 0) > 0;
        const overdue = isCardOverdue(c);
        const isHighQa =
          isQaUser &&
          isQaColumnTitle(col?.title) &&
          (c.priority === "critica" || c.priority === "alta");
        return (
          c.work_item_type === "bug" ||
          isRej ||
          overdue ||
          hasBugs ||
          isHighQa
        );
      })
      .sort((a, b) => {
        const aRej = isRejectedColumnTitle(colMap.get(a.column_id)?.title)
          ? 0
          : isCardOverdue(a)
            ? 1
            : 2;
        const bRej = isRejectedColumnTitle(colMap.get(b.column_id)?.title)
          ? 0
          : isCardOverdue(b)
            ? 1
            : 2;
        if (aRej !== bRej) return aRej - bRej;
        return (
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );
      })
      .slice(0, 6);
  }, [scopedCards, colMap, isQaUser]);

  const activeDemandCards = useMemo(() => {
    const urgentIds = new Set(urgentCards.map((c) => c.id));
    return scopedCards
      .filter((c) => {
        if (urgentIds.has(c.id)) return false;
        const col = colMap.get(c.column_id);
        return !isApprovedColumnTitle(col?.title) && !col?.is_done;
      })
      .sort((a, b) => {
        const aTitle = colMap.get(a.column_id)?.title;
        const bTitle = colMap.get(b.column_id)?.title;
        const aRank = isQaUser
          ? isQaColumnTitle(aTitle)
            ? 0
            : isDevColumnTitle(aTitle)
              ? 1
              : 2
          : isDevColumnTitle(aTitle)
            ? 0
            : isQaColumnTitle(aTitle)
              ? 1
              : 2;
        const bRank = isQaUser
          ? isQaColumnTitle(bTitle)
            ? 0
            : isDevColumnTitle(bTitle)
              ? 1
              : 2
          : isDevColumnTitle(bTitle)
            ? 0
            : isQaColumnTitle(bTitle)
              ? 1
              : 2;
        if (aRank !== bRank) return aRank - bRank;
        return (
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );
      })
      .slice(0, 6);
  }, [scopedCards, urgentCards, colMap, isQaUser]);

  const firstName = (user?.full_name || "Dev").trim().split(/\s+/)[0];
  const isInitialLoading = !initialLoaded && cards.length === 0;
  const distTotal = Math.max(
    1,
    metrics.bugs + metrics.inDev + metrics.inQa + metrics.done
  );

  const navigateBoardWithFilter = (filter: {
    columnPreset?: "dev" | "qa" | "rejected" | "approved" | null;
    onlyOverdue?: boolean;
  }) => {
    setPendingBoardFilter({
      ...filter,
      onlyMine: effectiveScope === "mine",
      workType: "all",
      onlyHighPriority: false,
      search: "",
    });
    router.push("/(tabs)/board");
  };

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refreshAll(false)}
              tintColor={palette.brand}
            />
          }
        >
          {/* Compact ERP-style Header */}
          <View style={styles.header}>
            <BrandHeaderLogo compact />

            <View style={styles.headerActions}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() =>
                  void setThemeMode(themeMode === "dark" ? "light" : "dark")
                }
                accessibilityRole="button"
                accessibilityLabel="Alternar tema"
                style={[
                  styles.iconBtn,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                ]}
              >
                {themeMode === "dark" ? (
                  <Sun size={18} color={palette.warning} />
                ) : (
                  <Moon size={18} color={palette.textMuted} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => router.push("/(tabs)/notifications")}
                accessibilityRole="button"
                accessibilityLabel={`Alertas${unreadCount > 0 ? `, ${unreadCount} não lidos` : ""}`}
                style={[
                  styles.iconBtn,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                ]}
              >
                <Bell size={18} color={palette.text} />
                {unreadCount > 0 ? (
                  <View
                    style={[
                      styles.bellBadge,
                      {
                        backgroundColor: palette.danger,
                        borderColor: palette.surface,
                      },
                    ]}
                  >
                    <Text style={styles.bellBadgeText}>
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            </View>
          </View>

          {/* Greeting + Segmented Scope */}
          <View style={styles.greetingCard}>
            <View style={styles.greetingTop}>
              <View style={styles.greetingText}>
                <Text style={[styles.greeting, { color: palette.text }]}>
                  Olá, {firstName}
                </Text>
                <Text style={[styles.roleText, { color: palette.textMuted }]}>
                  {user?.job_title || "Desenvolvedor"}
                  {lastSyncedAt
                    ? ` • Sync ${formatSyncTimestamp(lastSyncedAt).toLowerCase()}`
                    : ""}
                </Text>
              </View>
            </View>

            {cards.length > 0 ? (
              <View
                style={[
                  styles.segmented,
                  {
                    backgroundColor: palette.surfaceMuted,
                    borderColor: palette.border,
                  },
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setScopeMode("mine")}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: effectiveScope === "mine" }}
                  style={[
                    styles.segBtn,
                    effectiveScope === "mine" && {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segText,
                      {
                        color:
                          effectiveScope === "mine"
                            ? palette.brand
                            : palette.textMuted,
                      },
                    ]}
                  >
                    Minhas ({linkedCards.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setScopeMode("all")}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: effectiveScope === "all" }}
                  style={[
                    styles.segBtn,
                    effectiveScope === "all" && {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segText,
                      {
                        color:
                          effectiveScope === "all"
                            ? palette.brand
                            : palette.textMuted,
                      },
                    ]}
                  >
                    Todas ({cards.length})
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>

          {/* Sync Error Banner */}
          {syncError ? (
            <GlassSurface
              radius={12}
              tintColor={palette.dangerSoft}
              borderColor={palette.danger + "45"}
              contentStyle={styles.errorBanner}
            >
              <AlertCircle size={17} color={palette.dangerText} />
              <Text style={[styles.errorText, { color: palette.dangerText }]}>
                {syncError}
              </Text>
              <TouchableOpacity
                onPress={() => void refreshAll(false)}
                style={[
                  styles.retryBtn,
                  { backgroundColor: palette.surface },
                ]}
              >
                <RefreshCw size={13} color={palette.dangerText} />
                <Text
                  style={[styles.retryText, { color: palette.dangerText }]}
                >
                  Tentar
                </Text>
              </TouchableOpacity>
            </GlassSurface>
          ) : null}

          {isInitialLoading ? (
            <>
              <SkeletonKpiGrid />
              <SkeletonCardList count={3} />
            </>
          ) : (
            <>
              {/* 2x2 Interactive KPI Grid (Quality Max Web signature style) */}
              <View style={styles.kpiGrid}>
                <TouchableOpacity
                  style={styles.kpiCell}
                  activeOpacity={0.82}
                  onPress={() => router.push("/(tabs)/bugs")}
                  accessibilityRole="button"
                  accessibilityLabel={`${metrics.bugs} bugs ou reprovações`}
                >
                  <GlassSurface
                    radius={14}
                    accentTopColor={palette.danger}
                    contentStyle={styles.kpiBody}
                  >
                    <View style={styles.kpiTop}>
                      <Text
                        style={[styles.kpiLabel, { color: palette.textMuted }]}
                      >
                        Bugs / Reprov.
                      </Text>
                      <View
                        style={[
                          styles.kpiIconBox,
                          { backgroundColor: palette.dangerSoft },
                        ]}
                      >
                        <Bug size={14} color={palette.dangerText} />
                      </View>
                    </View>
                    <Text style={[styles.kpiValue, { color: palette.text }]}>
                      {metrics.bugs}
                    </Text>
                    <Text
                      style={[styles.kpiHint, { color: palette.dangerText }]}
                    >
                      Ver fila →
                    </Text>
                  </GlassSurface>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.kpiCell}
                  activeOpacity={0.82}
                  onPress={() =>
                    navigateBoardWithFilter({ columnPreset: "dev" })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${metrics.inDev} cards em desenvolvimento`}
                >
                  <GlassSurface
                    radius={14}
                    accentTopColor={palette.warning}
                    contentStyle={styles.kpiBody}
                  >
                    <View style={styles.kpiTop}>
                      <Text
                        style={[styles.kpiLabel, { color: palette.textMuted }]}
                      >
                        Em Dev
                      </Text>
                      <View
                        style={[
                          styles.kpiIconBox,
                          { backgroundColor: palette.warningSoft },
                        ]}
                      >
                        <Code2 size={14} color={palette.warningText} />
                      </View>
                    </View>
                    <Text style={[styles.kpiValue, { color: palette.text }]}>
                      {metrics.inDev}
                    </Text>
                    <Text
                      style={[styles.kpiHint, { color: palette.warningText }]}
                    >
                      Filtrar board →
                    </Text>
                  </GlassSurface>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.kpiCell}
                  activeOpacity={0.82}
                  onPress={() =>
                    navigateBoardWithFilter({ columnPreset: "qa" })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${metrics.inQa} cards em QA`}
                >
                  <GlassSurface
                    radius={14}
                    accentTopColor={palette.sky}
                    contentStyle={styles.kpiBody}
                  >
                    <View style={styles.kpiTop}>
                      <Text
                        style={[styles.kpiLabel, { color: palette.textMuted }]}
                      >
                        Em QA
                      </Text>
                      <View
                        style={[
                          styles.kpiIconBox,
                          { backgroundColor: palette.skySoft },
                        ]}
                      >
                        <ShieldCheck size={14} color={palette.skyText} />
                      </View>
                    </View>
                    <Text style={[styles.kpiValue, { color: palette.text }]}>
                      {metrics.inQa}
                    </Text>
                    <Text style={[styles.kpiHint, { color: palette.skyText }]}>
                      Ver validação →
                    </Text>
                  </GlassSurface>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.kpiCell}
                  activeOpacity={0.82}
                  onPress={() =>
                    metrics.overdue > 0
                      ? navigateBoardWithFilter({ onlyOverdue: true })
                      : navigateBoardWithFilter({ columnPreset: "approved" })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={
                    metrics.overdue > 0
                      ? `${metrics.overdue} cards atrasados`
                      : `${metrics.done} cards concluídos`
                  }
                >
                  <GlassSurface
                    radius={14}
                    accentTopColor={
                      metrics.overdue > 0 ? palette.danger : palette.success
                    }
                    contentStyle={styles.kpiBody}
                  >
                    <View style={styles.kpiTop}>
                      <Text
                        style={[styles.kpiLabel, { color: palette.textMuted }]}
                      >
                        {metrics.overdue > 0 ? "Atrasados" : "Concluídos"}
                      </Text>
                      <View
                        style={[
                          styles.kpiIconBox,
                          {
                            backgroundColor:
                              metrics.overdue > 0
                                ? palette.dangerSoft
                                : palette.successSoft,
                          },
                        ]}
                      >
                        {metrics.overdue > 0 ? (
                          <Clock size={14} color={palette.dangerText} />
                        ) : (
                          <CheckCircle2 size={14} color={palette.successText} />
                        )}
                      </View>
                    </View>
                    <Text style={[styles.kpiValue, { color: palette.text }]}>
                      {metrics.overdue > 0 ? metrics.overdue : metrics.done}
                    </Text>
                    <Text
                      style={[
                        styles.kpiHint,
                        {
                          color:
                            metrics.overdue > 0
                              ? palette.dangerText
                              : palette.successText,
                        },
                      ]}
                    >
                      {metrics.overdue > 0 ? "Priorizar →" : "Aprovados →"}
                    </Text>
                  </GlassSurface>
                </TouchableOpacity>
              </View>

              {/* Flow Distribution Bar */}
              {metrics.total > 0 ? (
                <GlassSurface radius={14} contentStyle={styles.distCard}>
                  <View style={styles.distHeader}>
                    <Text style={[styles.distTitle, { color: palette.text }]}>
                      Distribuição do Fluxo
                    </Text>
                    <Text
                      style={[styles.distTotal, { color: palette.textMuted }]}
                    >
                      {metrics.total} demanda(s)
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.distBarTrack,
                      { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    {metrics.bugs > 0 ? (
                      <View
                        style={{
                          flex: metrics.bugs / distTotal,
                          backgroundColor: palette.danger,
                        }}
                      />
                    ) : null}
                    {metrics.inDev > 0 ? (
                      <View
                        style={{
                          flex: metrics.inDev / distTotal,
                          backgroundColor: palette.warning,
                        }}
                      />
                    ) : null}
                    {metrics.inQa > 0 ? (
                      <View
                        style={{
                          flex: metrics.inQa / distTotal,
                          backgroundColor: palette.sky,
                        }}
                      />
                    ) : null}
                    {metrics.done > 0 ? (
                      <View
                        style={{
                          flex: metrics.done / distTotal,
                          backgroundColor: palette.success,
                        }}
                      />
                    ) : null}
                  </View>

                  <View style={styles.distLegend}>
                    {[
                      { label: "Bugs", count: metrics.bugs, color: palette.danger },
                      { label: "Dev", count: metrics.inDev, color: palette.warning },
                      { label: "QA", count: metrics.inQa, color: palette.sky },
                      { label: "Concl.", count: metrics.done, color: palette.success },
                    ].map((item) => (
                      <View key={item.label} style={styles.legendItem}>
                        <View
                          style={[
                            styles.legendDot,
                            { backgroundColor: item.color },
                          ]}
                        />
                        <Text
                          style={[
                            styles.legendText,
                            { color: palette.textMuted },
                          ]}
                        >
                          {item.label}
                        </Text>
                        <Text
                          style={[styles.legendCount, { color: palette.text }]}
                        >
                          {item.count}
                        </Text>
                      </View>
                    ))}
                  </View>
                </GlassSurface>
              ) : null}

              {/* Urgent Section */}
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Atenção Urgente
                </Text>
                <TouchableOpacity
                  onPress={() => router.push("/(tabs)/board")}
                  style={styles.sectionLink}
                >
                  <Text
                    style={[styles.sectionAction, { color: palette.brand }]}
                  >
                    Ver Board
                  </Text>
                  <ChevronRight size={15} color={palette.brand} />
                </TouchableOpacity>
              </View>

              {urgentCards.length === 0 ? (
                <GlassSurface radius={14} contentStyle={styles.emptyCard}>
                  <View
                    style={[
                      styles.emptyIconCircle,
                      { backgroundColor: palette.successSoft },
                    ]}
                  >
                    <CheckCircle2 size={24} color={palette.success} />
                  </View>
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    Tudo em dia por aqui
                  </Text>
                  <Text
                    style={[styles.emptySubtitle, { color: palette.textMuted }]}
                  >
                    {activeDemandCards.length > 0
                      ? "Nenhum bug ou atraso urgente. Confira suas demandas ativas abaixo."
                      : "Nenhum bug aberto ou reprovação pendente no momento."}
                  </Text>
                </GlassSurface>
              ) : (
                <View style={styles.list}>
                  {urgentCards.map((card) => (
                    <BoardCardItem
                      key={card.id}
                      card={card}
                      meta={cardMetaMap.get(card.id)}
                      column={colMap.get(card.column_id)}
                      developer={
                        card.developer_id
                          ? devMap.get(card.developer_id)
                          : undefined
                      }
                      showColumnPill
                      onPressCard={handleOpenCard}
                      onQuickMove={setQuickMoveCard}
                    />
                  ))}
                </View>
              )}

              {/* Active Demands Section */}
              {activeDemandCards.length > 0 ? (
                <>
                  <View style={styles.sectionHeader}>
                    <Text
                      style={[styles.sectionTitle, { color: palette.text }]}
                    >
                      Demandas Ativas
                    </Text>
                    <TouchableOpacity
                      onPress={() => router.push("/(tabs)/board")}
                      style={styles.sectionLink}
                    >
                      <Text
                        style={[styles.sectionAction, { color: palette.brand }]}
                      >
                        Ver todas
                      </Text>
                      <ChevronRight size={15} color={palette.brand} />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.list}>
                    {activeDemandCards.map((card) => (
                      <BoardCardItem
                        key={card.id}
                        card={card}
                        meta={cardMetaMap.get(card.id)}
                        column={colMap.get(card.column_id)}
                        developer={
                          card.developer_id
                            ? devMap.get(card.developer_id)
                            : undefined
                        }
                        showColumnPill
                        onPressCard={handleOpenCard}
                        onQuickMove={setQuickMoveCard}
                      />
                    ))}
                  </View>
                </>
              ) : null}
            </>
          )}
        </ScrollView>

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
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
  },
  bellBadgeText: {
    color: "#ffffff",
    fontSize: 9.5,
    fontWeight: "800",
  },
  greetingCard: {
    gap: 10,
  },
  greetingTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  greetingText: {
    gap: 2,
  },
  greeting: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  roleText: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  segmented: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 11,
    borderWidth: 1,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  segText: {
    fontSize: 13,
    fontWeight: "700",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryText: {
    fontSize: 12,
    fontWeight: "700",
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  kpiCell: {
    flexBasis: "48%",
    flexGrow: 1,
  },
  kpiBody: {
    paddingHorizontal: 13,
    paddingVertical: 12,
    gap: 6,
  },
  kpiTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: "600",
    flexShrink: 1,
  },
  kpiIconBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  kpiValue: {
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  kpiHint: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  distCard: {
    padding: 14,
    gap: 10,
  },
  distHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  distTitle: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  distTotal: {
    fontSize: 12,
    fontWeight: "600",
  },
  distBarTrack: {
    height: 9,
    borderRadius: 5,
    overflow: "hidden",
    flexDirection: "row",
    gap: 1.5,
  },
  distLegend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  legendCount: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: "800",
  },
  sectionLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: "700",
  },
  list: {
    gap: 10,
  },
  emptyCard: {
    padding: 24,
    alignItems: "center",
    gap: 8,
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
  emptySubtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
});
