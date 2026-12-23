import React, { memo, useCallback, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import {
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Bell,
  BellOff,
  Bug,
  CheckCheck,
  MessageSquare,
  ShieldCheck,
  Trash2,
} from "lucide-react-native";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useToast } from "@/context/ToastContext";
import type { ThemePalette } from "@/theme";
import type { QaNotification } from "@/types";
import { formatRelativeTime } from "@/utils/text";

type FilterKey = "all" | "bugs" | "unread";

const NotificationRow = memo(function NotificationRow({
  item,
  palette,
  onPressItem,
  onDeleteItem,
}: {
  item: QaNotification;
  palette: ThemePalette;
  onPressItem: (item: QaNotification) => void;
  onDeleteItem: (item: QaNotification) => void;
}) {
  const isBug = item.work_item_type === "bug";
  const isQa = item.reason === "qa_assigned";
  const isChat =
    /chat|coment/i.test(item.reason || "") ||
    /coment[aá]rio|mensagem/i.test(item.title || "");
  const unread = !item.read_at;

  const iconBg = isBug
    ? palette.dangerSoft
    : isQa
      ? palette.skySoft
      : isChat
        ? palette.successSoft
        : palette.brandSoft;

  const iconColor = isBug
    ? palette.dangerText
    : isQa
      ? palette.skyText
      : isChat
        ? palette.successText
        : palette.brand;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={() => onPressItem(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.message}`}
      style={[
        styles.rowOuter,
        {
          backgroundColor: palette.surface,
          borderColor: unread ? palette.brand + "65" : palette.border,
        },
      ]}
    >
      {unread ? (
        <View style={[styles.unreadBar, { backgroundColor: palette.brand }]} />
      ) : null}

      <View style={styles.rowCard}>
        <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
          {isBug ? (
            <Bug size={17} color={iconColor} />
          ) : isQa ? (
            <ShieldCheck size={17} color={iconColor} />
          ) : isChat ? (
            <MessageSquare size={17} color={iconColor} />
          ) : (
            <Bell size={17} color={iconColor} />
          )}
        </View>

        <View style={styles.rowBody}>
          <View style={styles.rowTitleLine}>
            <Text
              numberOfLines={1}
              style={[
                styles.rowTitle,
                {
                  color: palette.text,
                  fontWeight: unread ? "800" : "600",
                },
              ]}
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

        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation();
            onDeleteItem(item);
          }}
          hitSlop={10}
          accessibilityLabel="Remover notificação"
          style={styles.deleteBtn}
        >
          <Trash2 size={15} color={palette.textMuted} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
});

export default function NotificationsScreen() {
  const router = useRouter();
  const { palette } = useAuth();
  const { showToast } = useToast();
  const {
    notifications,
    unreadCount,
    refreshing,
    refreshAll,
    markAlertRead,
    markAllAlertsRead,
    clearReadAlerts,
    deleteAlert,
  } = useData();
  const [filter, setFilter] = useState<FilterKey>("all");

  const counts = useMemo(() => {
    let bugs = 0;
    let read = 0;
    for (const n of notifications) {
      if (n.work_item_type === "bug") bugs += 1;
      if (n.read_at) read += 1;
    }
    return { all: notifications.length, bugs, unread: unreadCount, read };
  }, [notifications, unreadCount]);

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

  const handleDeleteItem = useCallback(
    (item: QaNotification) => {
      void deleteAlert(item.id)
        .then(() => showToast("Alerta removido.", "success"))
        .catch(() => showToast("Não foi possível remover o alerta.", "error"));
    },
    [deleteAlert, showToast]
  );

  const handleMarkAll = async () => {
    await markAllAlertsRead();
    showToast("Todos os alertas marcados como lidos.", "success");
  };

  const handleClearRead = () => {
    Alert.alert(
      "Limpar alertas lidos",
      `Remover ${counts.read} notificação(ões) já lida(s)?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Limpar",
          style: "destructive",
          onPress: async () => {
            try {
              await clearReadAlerts();
              showToast("Alertas lidos removidos.", "success");
            } catch {
              showToast("Não foi possível limpar os alertas.", "error");
            }
          },
        },
      ]
    );
  };

  const keyExtractor = useCallback((item: QaNotification) => item.id, []);

  const renderItem = useCallback(
    ({ item }: { item: QaNotification }) => (
      <NotificationRow
        item={item}
        palette={palette}
        onPressItem={handlePressItem}
        onDeleteItem={handleDeleteItem}
      />
    ),
    [palette, handlePressItem, handleDeleteItem]
  );

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: palette.text }]}>Alertas</Text>
            <Text style={[styles.subtitle, { color: palette.textMuted }]}>
              {unreadCount} não lida(s)
            </Text>
          </View>

          <View style={styles.headerActions}>
            {unreadCount > 0 ? (
              <TouchableOpacity
                onPress={() => void handleMarkAll()}
                style={[
                  styles.headerBtn,
                  {
                    backgroundColor: palette.brandSoft,
                    borderColor: palette.brand + "40",
                  },
                ]}
              >
                <CheckCheck size={14} color={palette.brand} />
                <Text style={[styles.headerBtnText, { color: palette.brand }]}>
                  Ler todas
                </Text>
              </TouchableOpacity>
            ) : null}

            {counts.read > 0 ? (
              <TouchableOpacity
                onPress={handleClearRead}
                accessibilityLabel="Limpar alertas lidos"
                style={[
                  styles.headerBtn,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                ]}
              >
                <Trash2 size={14} color={palette.textMuted} />
                <Text
                  style={[styles.headerBtnText, { color: palette.textMuted }]}
                >
                  Limpar
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View style={styles.filterRow}>
          {(
            [
              { key: "all", label: `Todas (${counts.all})` },
              { key: "bugs", label: `Bugs (${counts.bugs})` },
              { key: "unread", label: `Não lidas (${counts.unread})` },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                activeOpacity={0.82}
                onPress={() => setFilter(item.key)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? palette.brand : palette.surface,
                    borderColor: active ? palette.brand : palette.border,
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
              onRefresh={() => void refreshAll(false)}
              tintColor={palette.brand}
            />
          }
          ListEmptyComponent={
            <GlassSurface radius={14} contentStyle={styles.emptyBox}>
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: palette.surfaceMuted },
                ]}
              >
                <BellOff size={24} color={palette.textMuted} />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                Sem alertas por aqui
              </Text>
              <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                Nenhuma notificação neste filtro no momento.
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
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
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
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
  },
  headerBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  filterRow: {
    flexDirection: "row",
    gap: 7,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  filterPill: {
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  filterText: {
    fontSize: 12,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 9,
  },
  rowOuter: {
    flexDirection: "row",
    borderRadius: 13,
    borderWidth: 1,
    overflow: "hidden",
  },
  unreadBar: {
    width: 3.5,
  },
  rowCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 13,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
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
  },
  rowTime: {
    fontSize: 10.5,
    fontWeight: "600",
  },
  rowMsg: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  deleteBtn: {
    padding: 4,
  },
  emptyBox: {
    padding: 26,
    alignItems: "center",
    gap: 8,
    marginTop: 10,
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
  },
});
