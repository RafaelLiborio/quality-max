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
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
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

  const [selectedColumnId, setSelectedColumnId] =
    useState<string>(ALL_COLUMNS_ID);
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
      if (
        selectedColumnId !== ALL_COLUMNS_ID &&
        c.column_id !== selectedColumnId
      ) {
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
    <LiquidBackground>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: palette.text }]}>
              Board Dev
            </Text>
            <Text style={[styles.subCount, { color: palette.textMuted }]}>
              {filteredCards.length} card(s) exibido(s)
            </Text>
          </View>
          {linkedDeveloperIds.length > 0 && (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setOnlyMine((v) => !v)}
            >
              <GlassSurface
                radius={999}
                tintColor={onlyMine ? palette.brand : palette.glassFill}
                borderColor={onlyMine ? palette.brand : palette.glassBorder}
                contentStyle={styles.filterPillBody}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: onlyMine ? "#ffffff" : palette.text },
                  ]}
                >
                  {onlyMine ? "Meus Cards" : "Todos"}
                </Text>
              </GlassSurface>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.searchWrap}>
          <GlassSurface radius={16} contentStyle={styles.searchBox}>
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
          </GlassSurface>
        </View>

        <View style={styles.tabsWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsRow}
          >
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setSelectedColumnId(ALL_COLUMNS_ID)}
            >
              <GlassSurface
                radius={14}
                tintColor={
                  selectedColumnId === ALL_COLUMNS_ID
                    ? palette.brandSoft
                    : palette.glassFill
                }
                borderColor={
                  selectedColumnId === ALL_COLUMNS_ID
                    ? palette.brand
                    : palette.glassBorder
                }
                contentStyle={styles.colTabBody}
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
              </GlassSurface>
            </TouchableOpacity>

            {columns.map((col) => {
              const active = col.id === selectedColumnId;
              const count = countByCol.get(col.id) ?? 0;
              return (
                <TouchableOpacity
                  key={col.id}
                  activeOpacity={0.85}
                  onPress={() => setSelectedColumnId(col.id)}
                >
                  <GlassSurface
                    radius={14}
                    tintColor={active ? palette.brandSoft : palette.glassFill}
                    borderColor={active ? palette.brand : palette.glassBorder}
                    contentStyle={styles.colTabBody}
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
                  </GlassSurface>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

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
            <GlassSurface radius={18} contentStyle={styles.emptyBox}>
              <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                Nenhum card encontrado com os filtros atuais.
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
    paddingBottom: 10,
  },
  title: {
    fontSize: 23,
    fontWeight: "800",
  },
  subCount: {
    fontSize: 12.5,
    marginTop: 2,
    fontWeight: "500",
  },
  filterPillBody: {
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  searchWrap: {
    paddingHorizontal: 16,
  },
  searchBox: {
    paddingHorizontal: 13,
    minHeight: 44,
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
  colTabBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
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
    paddingBottom: 112,
    gap: 11,
  },
  emptyBox: {
    padding: 24,
    alignItems: "center",
    marginTop: 12,
  },
  emptyText: {
    fontSize: 13.5,
    textAlign: "center",
  },
});
