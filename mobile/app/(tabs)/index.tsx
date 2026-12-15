import React, { useMemo } from "react";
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
import { Ionicons } from "@expo/vector-icons";
import { BoardCardItem } from "@/components/BoardCardItem";
import { BrandHeaderLogo } from "@/components/BrandHeaderLogo";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import {
  isApprovedColumnTitle,
  isDevColumnTitle,
  isQaColumnTitle,
  isRejectedColumnTitle,
} from "@/utils/text";

export default function HomeScreen() {
  const router = useRouter();
  const { user, palette } = useAuth();
  const {
    columns,
    cards,
    developers,
    linkedDeveloperIds,
    unreadCount,
    refreshing,
    error,
    refreshAll,
  } = useData();

  const colMap = useMemo(
    () => new Map(columns.map((c) => [c.id, c])),
    [columns]
  );
  const devMap = useMemo(
    () => new Map(developers.map((d) => [d.id, d])),
    [developers]
  );

  const myCards = useMemo(() => {
    if (linkedDeveloperIds.length === 0) return cards;
    return cards.filter(
      (c) => c.developer_id && linkedDeveloperIds.includes(c.developer_id)
    );
  }, [cards, linkedDeveloperIds]);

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
      } else if (isDevColumnTitle(col?.title)) {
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
        return c.work_item_type === "bug" || isRej || hasBugs || Boolean(c.due_date);
      })
      .sort((a, b) => {
        const aRej = isRejectedColumnTitle(colMap.get(a.column_id)?.title) ? 0 : 1;
        const bRej = isRejectedColumnTitle(colMap.get(b.column_id)?.title) ? 0 : 1;
        if (aRej !== bRej) return aRej - bRej;
        return (
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );
      })
      .slice(0, 8);
  }, [myCards, colMap]);

  const firstName = (user?.full_name || "Dev").trim().split(/\s+/)[0];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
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
        {/* Topbar oficial com logo Quality Max */}
        <View style={styles.header}>
          <BrandHeaderLogo compact />
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/notifications")}
            style={[
              styles.bellButton,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Ionicons
              name="notifications-outline"
              size={20}
              color={palette.text}
            />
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

        {/* Saudacao */}
        <View style={styles.greetingWrap}>
          <Text style={[styles.greeting, { color: palette.text }]}>
            Olá, {firstName}
          </Text>
          <Text style={[styles.roleText, { color: palette.textMuted }]}>
            {user?.job_title || "Desenvolvedor"}
            {linkedDeveloperIds.length === 0
              ? " • Exibindo todos os cards (vincule seu usuário em Desenvolvedores para filtrar os seus)"
              : " • Suas demandas vinculadas"}
          </Text>
        </View>

        {error ? (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: palette.dangerSoft,
                borderColor: palette.danger + "55",
              },
            ]}
          >
            <Text style={[styles.errorText, { color: palette.dangerText }]}>
              {error}
            </Text>
          </View>
        ) : null}

        {/* 3 KPIs rapidos */}
        <View style={styles.kpiRow}>
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/bugs")}
            style={[
              styles.kpiCard,
              {
                backgroundColor: palette.dangerSoft,
                borderColor: palette.danger + "44",
              },
            ]}
          >
            <Text style={[styles.kpiValue, { color: palette.dangerText }]}>
              {metrics.bugs}
            </Text>
            <Text style={[styles.kpiLabel, { color: palette.dangerText }]}>
              Bugs / Reprov.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push("/(tabs)/board")}
            style={[
              styles.kpiCard,
              {
                backgroundColor: palette.warningSoft,
                borderColor: palette.warning + "44",
              },
            ]}
          >
            <Text style={[styles.kpiValue, { color: palette.warningText }]}>
              {metrics.inDev}
            </Text>
            <Text style={[styles.kpiLabel, { color: palette.warningText }]}>
              Em Dev
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push("/(tabs)/board")}
            style={[
              styles.kpiCard,
              {
                backgroundColor: palette.skySoft,
                borderColor: palette.sky + "44",
              },
            ]}
          >
            <Text style={[styles.kpiValue, { color: palette.skyText }]}>
              {metrics.inQa}
            </Text>
            <Text style={[styles.kpiLabel, { color: palette.skyText }]}>
              Em QA
            </Text>
          </TouchableOpacity>
        </View>

        {/* Secao Atencao Urgente */}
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
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Ionicons
              name="checkmark-circle-outline"
              size={28}
              color={palette.success}
            />
            <Text style={[styles.emptyTitle, { color: palette.text }]}>
              Tudo em dia por aqui
            </Text>
            <Text style={[styles.emptySubtitle, { color: palette.textMuted }]}>
              Nenhum bug aberto ou reprovação pendente no momento.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {urgentCards.map((card) => (
              <BoardCardItem
                key={card.id}
                card={card}
                column={colMap.get(card.column_id)}
                developer={
                  card.developer_id ? devMap.get(card.developer_id) : undefined
                }
                showColumnPill
                onPress={() =>
                  router.push(`/card/${encodeURIComponent(card.id)}`)
                }
              />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    padding: 16,
    gap: 16,
    paddingBottom: 28,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  bellButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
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
    fontSize: 24,
    fontWeight: "800",
  },
  roleText: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  errorBanner: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "600",
  },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 2,
  },
  kpiValue: {
    fontSize: 22,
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
    fontSize: 16,
    fontWeight: "800",
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: "700",
  },
  list: {
    gap: 10,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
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
