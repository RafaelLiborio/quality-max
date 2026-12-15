import React, { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Search, XCircle } from "lucide-react-native";
import { BoardCardItem } from "@/components/BoardCardItem";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { normText } from "@/utils/text";

const ALL_COLUMNS_ID = "__ALL__";

export default function BoardScreen() {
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

  const [selectedColumnId, setSelectedColumnId] = useState<string>(ALL_COLUMNS_ID);
  const [onlyMine, setOnlyMine] = useState<boolean>(false);
  const [search, setSearch] = useState("");

  const devMap = useMemo(
    () => new Map(developers.map((d) => [d.id, d])),
    [developers]
  );

  const colMap = useMemo(
    () => new Map(columns.map((c) => [c.id, c])),
    [columns]
  );

  const scopeCards = useMemo(() => {
    if (!onlyMine || linkedDeveloperIds.length === 0) return cards;
    return cards.filter(
      (c) => c.developer_id && linkedDeveloperIds.includes(c.developer_id)
    );
  }, [cards, onlyMine, linkedDeveloperIds]);

  const countByCol = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of scopeCards) {
      map.set(c.column_id, (map.get(c.column_id) ?? 0) + 1);
    }
    return map;
  }, [scopeCards]);

  const filteredCards = useMemo(() => {
    const q = normText(search);
    return scopeCards.filter((c) => {
      if (selectedColumnId !== ALL_COLUMNS_ID && c.column_id !== selectedColumnId) {
        return false;
      }
      if (!q) return true;
      return (
        normText(c.title).includes(q) ||
        normText(c.screen_name).includes(q) ||
        normText(c.description).includes(q) ||
        String(c.code).includes(q) ||
        String(c.azure_work_item_id || "").includes(q)
      );
    });
  }, [scopeCards, selectedColumnId, search]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: palette.text }]}>Board Dev</Text>
          <Text style={[styles.subCount, { color: palette.textMuted }]}>
            {filteredCards.length} card(s) exibido(s)
          </Text>
        </View>
        {linkedDeveloperIds.length > 0 && (
          <TouchableOpacity
            onPress={() => setOnlyMine((v) => !v)}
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
                { color: onlyMine ? "#ffffff" : palette.textMuted },
              ]}
            >
              {onlyMine ? "Meus Cards" : "Todos"}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Busca */}
      <View
        style={[
          styles.searchBox,
          {
            backgroundColor: palette.surface,
            borderColor: palette.border,
          },
        ]}
      >
        <Search size={18} color={palette.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Buscar por título, tela, conteúdo ou #DevOps..."
          placeholderTextColor={palette.textMuted}
          style={[styles.searchInput, { color: palette.text }]}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch("")}>
            <XCircle size={18} color={palette.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Abas de colunas */}
      <View style={styles.tabsWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          <TouchableOpacity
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
              Todas ({scopeCards.length})
            </Text>
          </TouchableOpacity>

          {columns.map((col) => {
            const active = col.id === selectedColumnId;
            const count = countByCol.get(col.id) ?? 0;
            return (
              <TouchableOpacity
                key={col.id}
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

      {/* Lista de cards */}
      <FlatList
        data={filteredCards}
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
            showColumnPill={selectedColumnId === ALL_COLUMNS_ID}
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
            <Text style={[styles.emptyText, { color: palette.textMuted }]}>
              Nenhum card encontrado com os filtros atuais.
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
    paddingBottom: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
  },
  subCount: {
    fontSize: 12.5,
    marginTop: 2,
    fontWeight: "500",
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  searchBox: {
    marginHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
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
    borderRadius: 12,
    borderWidth: 1,
  },
  colDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  colTitle: {
    fontSize: 13,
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
    padding: 24,
    alignItems: "center",
    marginTop: 12,
  },
  emptyText: {
    fontSize: 13.5,
    textAlign: "center",
  },
});
