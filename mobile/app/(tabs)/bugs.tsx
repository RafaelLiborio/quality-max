import React, { useCallback, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import {
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Smile } from "lucide-react-native";
import { BoardCardItem } from "@/components/BoardCardItem";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import type { QaBoardCard } from "@/types";
import {
  isApprovedColumnTitle,
  isCardLinkedToUser,
  isQaRoleUser,
  isRejectedColumnTitle,
} from "@/utils/text";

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
    refreshAll,
  } = useData();
  const [onlyMine, setOnlyMine] = useState(false);

  const colMap = useMemo(
    () => new Map(columns.map((c) => [c.id, c])),
    [columns]
  );
  const devMap = useMemo(
    () => new Map(developers.map((d) => [d.id, d])),
    [developers]
  );

  const canFilterMine = linkedDeveloperIds.length > 0 || isQaRoleUser(user);

  const bugCards = useMemo(() => {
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
      />
    ),
    [cardMetaMap, colMap, devMap, handleOpenCard]
  );

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: palette.text }]}>
              Bugs & Reprovações
            </Text>
            <Text style={[styles.subtitle, { color: palette.textMuted }]}>
              {bugCards.length} item(ns) aguardando correção
            </Text>
          </View>
          {canFilterMine && (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setOnlyMine((v) => !v)}
              style={[
                styles.pillBtn,
                {
                  backgroundColor: onlyMine
                    ? palette.danger
                    : palette.glassFill,
                  borderColor: onlyMine ? palette.danger : palette.glassBorder,
                },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: onlyMine ? "#ffffff" : palette.text },
                ]}
              >
                {onlyMine ? "Meus Bugs" : "Todos"}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <FlatList
          data={bugCards}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          initialNumToRender={7}
          maxToRenderPerBatch={6}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          removeClippedSubviews={Platform.OS === "android"}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshAll}
              tintColor={palette.brand}
            />
          }
          ListEmptyComponent={
            <GlassSurface radius={20} contentStyle={styles.emptyBox}>
              <Smile size={28} color={palette.success} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                Nenhum bug pendente
              </Text>
              <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                Todos os bugs vinculados já foram resolvidos ou aprovados.
              </Text>
            </GlassSurface>
          }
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
    paddingTop: 12,
    paddingBottom: 12,
  },
  title: {
    fontSize: 23,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  pillBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 112,
    gap: 11,
  },
  emptyBox: {
    padding: 28,
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 13,
    textAlign: "center",
  },
});
