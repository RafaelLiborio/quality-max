import React, { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { BoardCardItem } from "@/components/BoardCardItem";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { isApprovedColumnTitle, isRejectedColumnTitle } from "@/utils/text";

export default function BugsScreen() {
  const router = useRouter();
  const { palette } = useAuth();
  const {
    columns,
    cards,
    developers,
    linkedDeveloperIds,
    refreshing,
    refreshAll,
  } = useData();
  const [onlyMine, setOnlyMine] = useState(linkedDeveloperIds.length > 0);

  const colMap = useMemo(
    () => new Map(columns.map((c) => [c.id, c])),
    [columns]
  );
  const devMap = useMemo(
    () => new Map(developers.map((d) => [d.id, d])),
    [developers]
  );

  const bugCards = useMemo(() => {
    return cards.filter((c) => {
      if (onlyMine && linkedDeveloperIds.length > 0) {
        if (!c.developer_id || !linkedDeveloperIds.includes(c.developer_id)) {
          return false;
        }
      }
      const col = colMap.get(c.column_id);
      if (isApprovedColumnTitle(col?.title) || col?.is_done) return false;
      return (
        c.work_item_type === "bug" ||
        isRejectedColumnTitle(col?.title) ||
        (c.child_bugs?.length ?? 0) > 0
      );
    });
  }, [cards, onlyMine, linkedDeveloperIds, colMap]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: palette.text }]}>
            Bugs & Reprovações
          </Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            {bugCards.length} item(ns) aguardando correção
          </Text>
        </View>
        {linkedDeveloperIds.length > 0 && (
          <TouchableOpacity
            onPress={() => setOnlyMine((v) => !v)}
            style={[
              styles.pill,
              {
                backgroundColor: onlyMine ? palette.danger : palette.surface,
                borderColor: onlyMine ? palette.danger : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.pillText,
                { color: onlyMine ? "#ffffff" : palette.textMuted },
              ]}
            >
              {onlyMine ? "Meus Bugs" : "Todos"}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={bugCards}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshAll}
            tintColor={palette.brand}
          />
        }
        renderItem={({ item }) => (
          <BoardCardItem
            card={item}
            column={colMap.get(item.column_id)}
            developer={
              item.developer_id ? devMap.get(item.developer_id) : undefined
            }
            showColumnPill
            onPress={() =>
              router.push(`/card/${encodeURIComponent(item.id)}`)
            }
          />
        )}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyBox,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Ionicons
              name="happy-outline"
              size={28}
              color={palette.success}
            />
            <Text style={[styles.emptyTitle, { color: palette.text }]}>
              Nenhum bug pendente
            </Text>
            <Text style={[styles.emptyText, { color: palette.textMuted }]}>
              Todos os bugs vinculados já foram resolvidos ou aprovados.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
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
    fontSize: 22,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 10,
  },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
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
