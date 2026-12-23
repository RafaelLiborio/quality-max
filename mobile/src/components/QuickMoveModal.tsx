import React, { memo, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, CheckCheck, X } from "lucide-react-native";
import { LiquidButton } from "@/components/LiquidButton";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useToast } from "@/context/ToastContext";
import type { QaBoardCard } from "@/types";
import { isQaColumnTitle } from "@/utils/text";

interface QuickMoveModalProps {
  visible: boolean;
  card: QaBoardCard | null;
  onClose: () => void;
}

export const QuickMoveModal = memo(function QuickMoveModal({
  visible,
  card,
  onClose,
}: QuickMoveModalProps) {
  const { palette } = useAuth();
  const { columns, cards, sendCardToQa, moveCardToColumn } = useData();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const [busyColId, setBusyColId] = useState<string | null>(null);
  const [busyQa, setBusyQa] = useState(false);

  const countByCol = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cards) {
      map.set(c.column_id, (map.get(c.column_id) ?? 0) + 1);
    }
    return map;
  }, [cards]);

  const currentColumn = useMemo(
    () => (card ? columns.find((c) => c.id === card.column_id) : undefined),
    [card, columns]
  );

  const isAlreadyInQa = isQaColumnTitle(currentColumn?.title);
  const busy = busyQa || busyColId !== null;

  const handleSendToQa = async () => {
    if (!card || busy) return;
    setBusyQa(true);
    try {
      await sendCardToQa(card.id);
      showToast(`Card #${card.code} enviado para validação do QA.`, "success");
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Não foi possível enviar o card para QA.",
        "error"
      );
    } finally {
      setBusyQa(false);
    }
  };

  const handleMove = async (targetColId: string, targetTitle: string) => {
    if (!card || busy) return;
    if (targetColId === card.column_id) {
      onClose();
      return;
    }
    setBusyColId(targetColId);
    try {
      await moveCardToColumn(card.id, targetColId);
      showToast(`Card #${card.code} movido para "${targetTitle}".`, "success");
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Não foi possível mover o card.",
        "error"
      );
    } finally {
      setBusyColId(null);
    }
  };

  return (
    <Modal
      visible={visible && Boolean(card)}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        {card ? (
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                paddingBottom: Math.max(insets.bottom, 16),
              },
            ]}
          >
            <View
              style={[styles.handle, { backgroundColor: palette.border }]}
            />

            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text
                  style={[styles.eyebrow, { color: palette.textMuted }]}
                >
                  MOVER CARD #{card.code}
                </Text>
                <Text
                  numberOfLines={2}
                  style={[styles.title, { color: palette.text }]}
                >
                  {card.title}
                </Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Fechar"
                style={[
                  styles.closeBtn,
                  {
                    backgroundColor: palette.surfaceMuted,
                    borderColor: palette.border,
                  },
                ]}
              >
                <X size={18} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            {!isAlreadyInQa ? (
              <LiquidButton
                label="Corrigido • Enviar para QA"
                onPress={() => void handleSendToQa()}
                loading={busyQa}
                disabled={busy && !busyQa}
                icon={<CheckCheck size={18} color="#ffffff" />}
              />
            ) : null}

            <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>
              ESCOLHA A COLUNA DE DESTINO
            </Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.list}
            >
              {columns.map((col) => {
                const isCurrent = col.id === card.column_id;
                const isBusy = busyColId === col.id;
                const count = countByCol.get(col.id) ?? 0;

                return (
                  <TouchableOpacity
                    key={col.id}
                    disabled={busy}
                    onPress={() => void handleMove(col.id, col.title)}
                    activeOpacity={0.78}
                    accessibilityRole="button"
                    accessibilityLabel={`Mover para ${col.title}`}
                    style={[
                      styles.colRow,
                      {
                        backgroundColor: isCurrent
                          ? palette.brandSoft
                          : palette.surfaceMuted,
                        borderColor: isCurrent
                          ? palette.brand
                          : palette.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: col.color || palette.brand },
                      ]}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.colTitle,
                        { color: isCurrent ? palette.brand : palette.text },
                      ]}
                    >
                      {col.title}
                    </Text>
                    <View
                      style={[
                        styles.countBadge,
                        { backgroundColor: palette.surface },
                      ]}
                    >
                      <Text
                        style={[
                          styles.countText,
                          { color: palette.textMuted },
                        ]}
                      >
                        {count}
                      </Text>
                    </View>
                    {isBusy ? (
                      <ActivityIndicator size="small" color={palette.brand} />
                    ) : isCurrent ? (
                      <Check size={16} color={palette.brand} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: "80%",
    gap: 12,
  },
  handle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    marginBottom: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 21,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
    marginTop: 2,
  },
  list: {
    gap: 7,
    paddingBottom: 8,
  },
  colRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  colTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
  },
  countBadge: {
    minWidth: 24,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: {
    fontSize: 11,
    fontWeight: "700",
  },
});
