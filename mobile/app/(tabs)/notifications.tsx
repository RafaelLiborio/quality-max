import React, { memo, useCallback, useMemo, useState } from "react";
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
import { Bell, BellOff, Bug } from "lucide-react-native";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import type { ThemePalette } from "@/theme";
import type { QaNotification } from "@/types";
import { formatRelativeTime } from "@/utils/text";

type FilterKey = "all" | "bugs" | "unread";

const NotificationRow = memo(function NotificationRow({
  item,
  palette,
  onPressItem,
}: {
  item: QaNotification;
  palette: ThemePalette;
  onPressItem: (item: QaNotification) => void;
}) {
  const isBug = item.work_item_type === "bug";
  const unread = !item.read_at;

  return (
    <TouchableOpacity
      activeOpacity={0.84}
      onPress={() => onPressItem(item)}
    >
      <GlassSurface
        radius={18}
        borderColor={unread ? palette.brand + "88" : palette.glassBorder}
        contentStyle={styles.rowCard}
      >
        <View
          style={[
            styles.iconCircle,
            {
              backgroundColor: isBug
                ? palette.dangerSoft
                : palette.brandSoft,
            },
          ]}
        >
          {isBug ? (
            <Bug size={18} color={palette.dangerText} />
          ) : (
            <Bell size={18} color={palette.brand} />
          )}
        </View>

        <View style={styles.rowBody}>
          <View style={styles.rowTitleLine}>
            <Text
              numberOfLines={1}
              style={[styles.rowTitle, { color: palette.text }]}
            >
              {item.title}
            </Text>
            <Text style={[styles.rowTime, { color: palette.textMuted }]}>
              {formatRelativeTime(item.created_at)}
            </Text>
          </View>
          <Text
            numberOfLines={2}
            style={[styles.rowMsg, { color: palette.textMuted }]}
          >
            {item.message}
          </Text>
        </View>

        {unread && (
          <View
            style={[styles.unreadDot, { backgroundColor: palette.brand }]}
          />
        )}
      </GlassSurface>
    </TouchableOpacity>
  );
});

export default function NotificationsScreen() {
  const router = useRouter();
  const { palette } = useAuth();
  const {
    notifications,
    unreadCount,
    refreshing,
    refreshNotificationsOnly,
    markAlertRead,
    markAllAlertsRead,
  } = useData();
  const [filter, setFilter] = useState<FilterKey>("all");

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === "bugs") return n.work_item_type === "bug";
      if (filter === "unread") return !n.read_at;
      return true;
    });
  }, [notifications, filter]);

  const handlePressItem = useCallback(
    async (item: QaNotification) => {
      if (!item.read_at) {
        await markAlertRead(item.id);
      }
      if (item.card_id) {
        router.push(`/card/${encodeURIComponent(item.card_id)}`);
      }
    },
    [markAlertRead, router]
  );

  const keyExtractor = useCallback((item: QaNotification) => item.id, []);

  const renderItem = useCallback(
    ({ item }: { item: QaNotification }) => (
      <NotificationRow
        item={item}
        palette={palette}
        onPressItem={handlePressItem}
      />
    ),
    [palette, handlePressItem]
  );

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: palette.text }]}>
              Notificações
            </Text>
            <Text style={[styles.subtitle, { color: palette.textMuted }]}>
              {unreadCount} não lida(s)
            </Text>
          </View>
          {unreadCount > 0 && (
            <TouchableOpacity onPress={markAllAlertsRead}>
              <Text style={[styles.markAllText, { color: palette.brand }]}>
                Marcar lidas
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.filterRow}>
          {(
            [
              { key: "all", label: "Todas" },
              { key: "bugs", label: "Bugs" },
              { key: "unread", label: "Não lidas" },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                activeOpacity={0.85}
                onPress={() => setFilter(item.key)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active
                      ? palette.brand
                      : palette.glassFill,
                    borderColor: active ? palette.brand : palette.glassBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? "#ffffff" : palette.text },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <FlatList
          data={filtered}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          removeClippedSubviews={Platform.OS === "android"}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshNotificationsOnly}
              tintColor={palette.brand}
            />
          }
          ListEmptyComponent={
            <GlassSurface radius={20} contentStyle={styles.emptyBox}>
              <BellOff size={28} color={palette.textMuted} />
              <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                Nenhuma notificação neste filtro.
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
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  markAllText: {
    fontSize: 13,
    fontWeight: "700",
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  filterPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 112,
    gap: 10,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  rowTitleLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rowTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "700",
  },
  rowTime: {
    fontSize: 11,
    fontWeight: "600",
  },
  rowMsg: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  emptyBox: {
    padding: 28,
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  emptyText: {
    fontSize: 13.5,
    textAlign: "center",
  },
});
