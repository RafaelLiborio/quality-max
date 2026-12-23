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
import { Bell, CheckCircle2 } from "lucide-react-native";
import { BoardCardItem } from "@/components/BoardCardItem";
import { BrandHeaderLogo } from "@/components/BrandHeaderLogo";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import {
  isApprovedColumnTitle,
  isCardLinkedToUser,
  isDevColumnTitle,
  isQaColumnTitle,
  isQaRoleUser,
  isRejectedColumnTitle,
} from "@/utils/text";

type ScopeMode = "auto" | "mine" | "all";

export default function HomeScreen() {
  const router = useRouter();
  const { user, palette } = useAuth();
  const {
    columns,
    cards,
    cardMetaMap,
    developers,
    linkedDeveloperIds,
    unreadCount,
    refreshing,
    error,
    refreshAll,
  } = useData();
  const [scopeMode, setScopeMode] = useState<ScopeMode>("auto");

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

  const myCards = effectiveScope === "mine" ? linkedCards : cards;

  const metrics = useMemo(() => {
    let bugs = 0;
    let inDev = 0;
    let inQa = 0;
    for (const c of myCards) {
      const col = colMap.get(c.column_id);
      if (isApprovedColumnTitle(col?.title) || col?.is_done) continue;
      if (c.work_item_type === "bug" || isRejectedColumnTitle(col?.title)) {
        bugs += 1;
      } else if (isQaColumnTitle(col?.title)) {
        inQa += 1;
      } else {
        inDev += 1;
      }
    }
    return { bugs, inDev, inQa };
  }, [myCards, colMap]);

  const urgentCards = useMemo(() => {
    return myCards
      .filter((c) => {
        const col = colMap.get(c.column_id);
        if (isApprovedColumnTitle(col?.title) || col?.is_done) return false;
        const isRej = isRejectedColumnTitle(col?.title);
        const hasBugs = (c.child_bugs?.length ?? 0) > 0;
        const isHighQa =
          isQaUser &&
          isQaColumnTitle(col?.title) &&
          (Boolean(c.due_date) ||
            c.priority === "critica" ||
            c.priority === "alta");
        return (
          c.work_item_type === "bug" ||
          isRej ||
          hasBugs ||
          Boolean(c.due_date) ||
          isHighQa
        );
      })
      .sort((a, b) => {
        const aRej = isRejectedColumnTitle(colMap.get(a.column_id)?.title)
          ? 0
          : 1;
        const bRej = isRejectedColumnTitle(colMap.get(b.column_id)?.title)
          ? 0
          : 1;
        if (aRej !== bRej) return aRej - bRej;
        return (
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );
      })
      .slice(0, 8);
  }, [myCards, colMap, isQaUser]);

  const activeDemandCards = useMemo(() => {
    const urgentIds = new Set(urgentCards.map((c) => c.id));
    return myCards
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
      .slice(0, 8);
  }, [myCards, urgentCards, colMap, isQaUser]);

  const scopeSubtitle =
    effectiveScope === "all"
      ? "Visão geral do board"
      : isQaUser
        ? "Suas demandas QA & Dev"
        : "Suas demandas vinculadas";

  const firstName = (user?.full_name || "Dev").trim().split(/\s+/)[0];

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshAll}
              tintColor={palette.brand}
            />
          }
        >
          <View style={styles.header}>
            <BrandHeaderLogo compact />
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push("/(tabs)/notifications")}
            >
              <GlassSurface radius={15} contentStyle={styles.bellInner}>
                <Bell size={20} color={palette.text} />
              </GlassSurface>
              {unreadCount > 0 && (
                <View
                  style={[styles.bellBadge, { backgroundColor: palette.danger }]}
                >
                  <Text style={styles.bellBadgeText}>
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.greetingWrap}>
            <Text style={[styles.greeting, { color: palette.text }]}>
              Olá, {firstName}
            </Text>
            <Text style={[styles.roleText, { color: palette.textMuted }]}>
              {user?.job_title || "Desenvolvedor"} • {scopeSubtitle}
            </Text>
            {cards.length > 0 && (
              <View style={styles.scopeRow}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setScopeMode("mine")}
                  style={[
                    styles.scopePill,
                    {
                      backgroundColor:
                        effectiveScope === "mine"
                          ? palette.brand
                          : palette.glassFill,
                      borderColor:
                        effectiveScope === "mine"
                          ? palette.brand
                          : palette.glassBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.scopePillText,
                      {
                        color:
                          effectiveScope === "mine" ? "#ffffff" : palette.text,
                      },
                    ]}
                  >
                    Minhas ({linkedCards.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setScopeMode("all")}
                  style={[
                    styles.scopePill,
                    {
                      backgroundColor:
                        effectiveScope === "all"
                          ? palette.brand
                          : palette.glassFill,
                      borderColor:
                        effectiveScope === "all"
                          ? palette.brand
                          : palette.glassBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.scopePillText,
                      {
                        color:
                          effectiveScope === "all" ? "#ffffff" : palette.text,
                      },
                    ]}
                  >
                    Todas ({cards.length})
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {error ? (
            <GlassSurface
              radius={14}
              tintColor={palette.dangerSoft}
              borderColor={palette.danger + "55"}
              contentStyle={styles.errorBanner}
            >
              <Text style={[styles.errorText, { color: palette.dangerText }]}>
                {error}
              </Text>
            </GlassSurface>
          ) : null}

          <View style={styles.kpiRow}>
            <TouchableOpacity
              style={styles.kpiFlex}
              activeOpacity={0.85}
              onPress={() => router.push("/(tabs)/bugs")}
            >
              <GlassSurface
                radius={18}
                tintColor={palette.dangerSoft}
                borderColor={palette.danger + "55"}
                contentStyle={styles.kpiBody}
              >
                <Text style={[styles.kpiValue, { color: palette.dangerText }]}>
                  {metrics.bugs}
                </Text>
                <Text style={[styles.kpiLabel, { color: palette.dangerText }]}>
                  Bugs / Reprov.
                </Text>
              </GlassSurface>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.kpiFlex}
              activeOpacity={0.85}
              onPress={() => router.push("/(tabs)/board")}
            >
              <GlassSurface
                radius={18}
                tintColor={palette.warningSoft}
                borderColor={palette.warning + "55"}
                contentStyle={styles.kpiBody}
              >
                <Text style={[styles.kpiValue, { color: palette.warningText }]}>
                  {metrics.inDev}
                </Text>
                <Text style={[styles.kpiLabel, { color: palette.warningText }]}>
                  Em Dev
                </Text>
              </GlassSurface>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.kpiFlex}
              activeOpacity={0.85}
              onPress={() => router.push("/(tabs)/board")}
            >
              <GlassSurface
                radius={18}
                tintColor={palette.skySoft}
                borderColor={palette.sky + "55"}
                contentStyle={styles.kpiBody}
              >
                <Text style={[styles.kpiValue, { color: palette.skyText }]}>
                  {metrics.inQa}
                </Text>
                <Text style={[styles.kpiLabel, { color: palette.skyText }]}>
                  Em QA
                </Text>
              </GlassSurface>
            </TouchableOpacity>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Atenção Urgente
            </Text>
            <TouchableOpacity onPress={() => router.push("/(tabs)/board")}>
              <Text style={[styles.sectionAction, { color: palette.brand }]}>
                Ver Board
              </Text>
            </TouchableOpacity>
          </View>

          {urgentCards.length === 0 ? (
            <GlassSurface radius={20} contentStyle={styles.emptyCard}>
              <CheckCircle2 size={28} color={palette.success} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                Tudo em dia por aqui
              </Text>
              <Text style={[styles.emptySubtitle, { color: palette.textMuted }]}>
                {activeDemandCards.length > 0
                  ? "Nenhum bug ou reprovação urgente. Veja suas demandas ativas abaixo."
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
                    card.developer_id ? devMap.get(card.developer_id) : undefined
                  }
                  showColumnPill
                  onPressCard={handleOpenCard}
                />
              ))}
            </View>
          )}

          {activeDemandCards.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Demandas Ativas
                </Text>
                <TouchableOpacity onPress={() => router.push("/(tabs)/board")}>
                  <Text style={[styles.sectionAction, { color: palette.brand }]}>
                    Ver todas
                  </Text>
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
                      card.developer_id ? devMap.get(card.developer_id) : undefined
                    }
                    showColumnPill
                    onPressCard={handleOpenCard}
                  />
                ))}
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </LiquidBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    padding: 16,
    gap: 16,
    paddingBottom: 112,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  bellInner: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: "#ffffff",
  },
  bellBadgeText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "800",
  },
  greetingWrap: {
    gap: 4,
  },
  greeting: {
    fontSize: 25,
    fontWeight: "800",
  },
  roleText: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  scopeRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  scopePill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  scopePillText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  errorBanner: {
    padding: 12,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "600",
  },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
  },
  kpiFlex: {
    flex: 1,
  },
  kpiBody: {
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 2,
  },
  kpiValue: {
    fontSize: 23,
    fontWeight: "800",
  },
  kpiLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    textAlign: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: "800",
  },
  sectionAction: {
    fontSize: 13.5,
    fontWeight: "800",
  },
  list: {
    gap: 11,
  },
  emptyCard: {
    padding: 26,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: "center",
  },
});
