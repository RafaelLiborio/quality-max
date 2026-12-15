import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import type { QaBoardCard, QaBoardColumn, QaDeveloper } from "@/types";
import { getDeadlineBadgeInfo, isRejectedColumnTitle } from "@/utils/text";

interface BoardCardItemProps {
  card: QaBoardCard;
  column?: QaBoardColumn;
  developer?: QaDeveloper;
  onPress: () => void;
  showColumnPill?: boolean;
}

export function BoardCardItem({
  card,
  column,
  developer,
  onPress,
  showColumnPill = false,
}: BoardCardItemProps) {
  const { palette } = useAuth();
  const isBug = card.work_item_type === "bug";
  const isRejected = isRejectedColumnTitle(column?.title);
  const deadline = getDeadlineBadgeInfo(card.due_date, card.due_date_owner);
  const commentCount = (card.history ?? []).filter(
    (h) => h.action === "comentario"
  ).length;
  const attachmentCount = (card.attachments ?? []).length;
  const childBugs = card.child_bugs ?? [];

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor: isRejected || isBug ? palette.danger + "55" : palette.border,
        },
      ]}
    >
      {/* Linha superior: Tipo + Azure + Tela */}
      <View style={styles.topRow}>
        <View
          style={[
            styles.pill,
            {
              backgroundColor: isBug ? palette.dangerSoft : palette.brandSoft,
            },
          ]}
        >
          <Ionicons
            name={isBug ? "bug-outline" : "document-text-outline"}
            size={12}
            color={isBug ? palette.dangerText : palette.brand}
          />
          <Text
            style={[
              styles.pillText,
              { color: isBug ? palette.dangerText : palette.brand },
            ]}
          >
            {isBug ? "Bug" : "Card"} #{card.code}
          </Text>
        </View>

        {card.azure_work_item_id != null && (
          <View style={[styles.pill, { backgroundColor: palette.skySoft }]}>
            <Text style={[styles.pillText, { color: palette.skyText }]}>
              DevOps #{card.azure_work_item_id}
            </Text>
          </View>
        )}

        {showColumnPill && column ? (
          <View
            style={[
              styles.pill,
              {
                backgroundColor: isRejected
                  ? palette.dangerSoft
                  : palette.surfaceMuted,
              },
            ]}
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: column.color || palette.brand },
              ]}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.pillText,
                {
                  color: isRejected ? palette.dangerText : palette.textMuted,
                  maxWidth: 130,
                },
              ]}
            >
              {column.title}
            </Text>
          </View>
        ) : null}

        {!!card.screen_name && (
          <View
            style={[
              styles.pill,
              { backgroundColor: palette.surfaceMuted },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.pillText,
                { color: palette.textMuted, maxWidth: 140 },
              ]}
            >
              {card.screen_name}
            </Text>
          </View>
        )}
      </View>

      {/* Titulo */}
      <Text
        numberOfLines={2}
        style={[styles.title, { color: palette.text }]}
      >
        {card.title}
      </Text>

      {/* Bugs filhos vinculados */}
      {childBugs.length > 0 && (
        <View
          style={[
            styles.bugBox,
            {
              backgroundColor: palette.dangerSoft,
              borderColor: palette.danger + "44",
            },
          ]}
        >
          <Ionicons name="warning-outline" size={14} color={palette.dangerText} />
          <Text
            numberOfLines={1}
            style={[styles.bugBoxText, { color: palette.dangerText }]}
          >
            {childBugs.length} bug(s):{" "}
            {childBugs
              .slice(0, 2)
              .map(
                (b) =>
                  `#${b.azure_work_item_id ?? b.code} ${b.title}`
              )
              .join(" • ")}
          </Text>
        </View>
      )}

      {/* Rodape: QA, Dev, Prazo, Contadores */}
      <View style={styles.footerRow}>
        <View style={styles.footerLeft}>
          {!!card.qa_responsible_name && (
            <Text
              numberOfLines={1}
              style={[styles.metaText, { color: palette.textMuted }]}
            >
              QA: {card.qa_responsible_name}
            </Text>
          )}
          {!!developer?.name && (
            <Text
              numberOfLines={1}
              style={[styles.metaText, { color: palette.textMuted }]}
            >
              • Dev: {developer.name}
            </Text>
          )}
        </View>

        <View style={styles.footerRight}>
          {deadline && (
            <View
              style={[
                styles.deadlineChip,
                {
                  backgroundColor:
                    deadline.tone === "danger"
                      ? palette.dangerSoft
                      : deadline.tone === "warning"
                      ? palette.warningSoft
                      : palette.surfaceMuted,
                },
              ]}
            >
              <Ionicons
                name="time-outline"
                size={11}
                color={
                  deadline.tone === "danger"
                    ? palette.dangerText
                    : deadline.tone === "warning"
                    ? palette.warningText
                    : palette.textMuted
                }
              />
              <Text
                style={[
                  styles.deadlineText,
                  {
                    color:
                      deadline.tone === "danger"
                        ? palette.dangerText
                        : deadline.tone === "warning"
                        ? palette.warningText
                        : palette.textMuted,
                  },
                ]}
              >
                {deadline.label}
              </Text>
            </View>
          )}

          {attachmentCount > 0 && (
            <View style={styles.counterItem}>
              <Ionicons
                name="attach-outline"
                size={13}
                color={palette.textMuted}
              />
              <Text style={[styles.counterText, { color: palette.textMuted }]}>
                {attachmentCount}
              </Text>
            </View>
          )}

          {commentCount > 0 && (
            <View style={styles.counterItem}>
              <Ionicons
                name="chatbubble-outline"
                size={12}
                color={palette.textMuted}
              />
              <Text style={[styles.counterText, { color: palette.textMuted }]}>
                {commentCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 21,
  },
  bugBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  bugBoxText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  footerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 4,
  },
  footerLeft: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    flexShrink: 1,
  },
  metaText: {
    fontSize: 12,
    fontWeight: "500",
  },
  footerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  deadlineChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  deadlineText: {
    fontSize: 11,
    fontWeight: "700",
  },
  counterItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  counterText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
