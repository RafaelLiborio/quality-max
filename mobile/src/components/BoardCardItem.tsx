import React, { memo, useMemo } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
  AlertTriangle,
  ArrowRightLeft,
  Bug,
  CheckSquare,
  Clock,
  Layers,
  MessageSquare,
  Paperclip,
  Sparkles,
  Wrench,
} from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import type { QaBoardCard, QaBoardColumn, QaDeveloper } from "@/types";
import {
  buildCardPreviewData,
  getChecklistProgress,
  getDeadlineBadgeInfo,
  getInitials,
  getPriorityMeta,
  getWorkItemTypeMeta,
  isCardOverdue,
  isRejectedColumnTitle,
  type CardPreviewMeta,
} from "@/utils/text";

interface BoardCardItemProps {
  card: QaBoardCard;
  column?: QaBoardColumn;
  developer?: QaDeveloper;
  meta?: CardPreviewMeta;
  onPressCard?: (cardId: string) => void;
  onPress?: () => void;
  onQuickMove?: (card: QaBoardCard) => void;
  showColumnPill?: boolean;
}

export const BoardCardItem = memo(function BoardCardItem({
  card,
  column,
  developer,
  meta,
  onPressCard,
  onPress,
  onQuickMove,
  showColumnPill = false,
}: BoardCardItemProps) {
  const { palette, themeMode } = useAuth();
  const isRejected = isRejectedColumnTitle(column?.title);
  const overdue = isCardOverdue(card);
  const typeMeta = getWorkItemTypeMeta(card.work_item_type);
  const priorityMeta = getPriorityMeta(card.priority);
  const deadline = getDeadlineBadgeInfo(card.due_date, card.due_date_owner);
  const checklist = useMemo(() => getChecklistProgress(card), [card]);
  const childBugs = card.child_bugs ?? [];

  const fallbackMeta = useMemo(
    () => (meta ? null : buildCardPreviewData(card)),
    [meta, card]
  );
  const resolvedMeta = meta ?? fallbackMeta!;
  const {
    previewText,
    previewImageUrl,
    nonImageCount,
    totalAttachmentCount,
    commentCount,
  } = resolvedMeta;

  const toneColors = (tone: "danger" | "warning" | "success" | "sky" | "neutral") => {
    switch (tone) {
      case "danger":
        return { bg: palette.dangerSoft, fg: palette.dangerText, solid: palette.danger };
      case "warning":
        return { bg: palette.warningSoft, fg: palette.warningText, solid: palette.warning };
      case "success":
        return { bg: palette.successSoft, fg: palette.successText, solid: palette.success };
      case "sky":
        return { bg: palette.skySoft, fg: palette.skyText, solid: palette.sky };
      default:
        return { bg: palette.surfaceMuted, fg: palette.textMuted, solid: palette.border };
    }
  };

  const typePalette = toneColors(typeMeta.tone);
  const stripeColor =
    isRejected || overdue || card.work_item_type === "bug"
      ? palette.danger
      : typePalette.solid;

  const renderTypeIcon = () => {
    switch (card.work_item_type) {
      case "bug":
        return <Bug size={11} color={typePalette.fg} />;
      case "alteracao":
        return <Wrench size={11} color={typePalette.fg} />;
      case "melhoria":
        return <Sparkles size={11} color={typePalette.fg} />;
      default:
        return <Layers size={11} color={typePalette.fg} />;
    }
  };

  const handlePress = () => {
    if (onPressCard) {
      onPressCard(card.id);
    } else {
      onPress?.();
    }
  };

  const shortDevName = developer?.name
    ? developer.name.split(/\s+/).slice(0, 2).join(" ")
    : "";

  const shortQaName = card.qa_responsible_name
    ? card.qa_responsible_name.split(/\s+/)[0]
    : "";

  const showPriorityBadge =
    card.priority === "critica" || card.priority === "alta";
  const priorityPalette = toneColors(priorityMeta.tone);

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={handlePress}
      onLongPress={onQuickMove ? () => onQuickMove(card) : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${typeMeta.label} ${card.code}: ${card.title}`}
      style={[
        styles.shell,
        {
          backgroundColor: palette.surface,
          borderColor:
            isRejected || overdue
              ? palette.danger + "55"
              : palette.border,
          shadowColor: palette.glassShadow,
          shadowOpacity: themeMode === "dark" ? 0.22 : 0.05,
        },
      ]}
    >
      <View style={[styles.leftStripe, { backgroundColor: stripeColor }]} />

      <View style={styles.cardBody}>
        {/* Top Row: Type + Code + DevOps + Quick Move */}
        <View style={styles.topRow}>
          <View style={styles.topRowLeft}>
            <View
              style={[
                styles.typeBadge,
                { backgroundColor: typePalette.bg },
              ]}
            >
              {renderTypeIcon()}
              <Text style={[styles.typeBadgeText, { color: typePalette.fg }]}>
                {typeMeta.label} #{card.code}
              </Text>
            </View>

            {card.azure_work_item_id != null ? (
              <View style={[styles.pill, { backgroundColor: palette.skySoft }]}>
                <Text style={[styles.pillText, { color: palette.skyText }]}>
                  DevOps #{card.azure_work_item_id}
                </Text>
              </View>
            ) : null}
          </View>

          {onQuickMove ? (
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                onQuickMove(card);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Mover card ${card.code}`}
              style={[
                styles.quickMoveBtn,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                },
              ]}
            >
              <ArrowRightLeft size={13} color={palette.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Status / Priority / Deadline Badges */}
        {(showColumnPill && column) ||
        showPriorityBadge ||
        card.severity ||
        deadline ? (
          <View style={styles.badgeRow}>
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
                      maxWidth: 140,
                    },
                  ]}
                >
                  {column.title}
                </Text>
              </View>
            ) : null}

            {showPriorityBadge ? (
              <View
                style={[styles.pill, { backgroundColor: priorityPalette.bg }]}
              >
                <Text
                  style={[styles.pillText, { color: priorityPalette.fg }]}
                >
                  {priorityMeta.label}
                </Text>
              </View>
            ) : null}

            {!!card.severity ? (
              <View
                style={[styles.pill, { backgroundColor: palette.warningSoft }]}
              >
                <Text
                  style={[styles.pillText, { color: palette.warningText }]}
                >
                  {card.severity}
                </Text>
              </View>
            ) : null}

            {deadline ? (
              <View
                style={[
                  styles.pill,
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
                <Clock
                  size={10}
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
                    styles.pillText,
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
            ) : null}
          </View>
        ) : null}

        {/* Title */}
        <Text numberOfLines={2} style={[styles.title, { color: palette.text }]}>
          {card.title}
        </Text>

        {!!previewText ? (
          <Text
            numberOfLines={2}
            style={[styles.previewText, { color: palette.textMuted }]}
          >
            {previewText}
          </Text>
        ) : null}

        {previewImageUrl ? (
          <View style={[styles.thumbBox, { borderColor: palette.border }]}>
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.thumbImage}
              resizeMode="cover"
              fadeDuration={0}
            />
          </View>
        ) : null}

        {/* Nested child bugs */}
        {childBugs.length > 0 ? (
          <View
            style={[
              styles.bugBox,
              {
                backgroundColor: palette.dangerSoft,
                borderColor: palette.danger + "40",
              },
            ]}
          >
            <AlertTriangle size={13} color={palette.dangerText} />
            <Text
              numberOfLines={1}
              style={[styles.bugBoxText, { color: palette.dangerText }]}
            >
              {childBugs.length} bug(s):{" "}
              {childBugs
                .slice(0, 2)
                .map((b) => `#${b.azure_work_item_id ?? b.code} ${b.title}`)
                .join(" • ")}
            </Text>
          </View>
        ) : null}

        {/* Footer: Screen/QA/Dev + Checklist/Attachments/Comments */}
        <View
          style={[
            styles.footerRow,
            { borderTopColor: palette.border },
          ]}
        >
          <View style={styles.footerLeft}>
            {developer ? (
              <View style={styles.devChip}>
                <View
                  style={[
                    styles.avatarCircle,
                    { backgroundColor: developer.avatar_color || palette.brand },
                  ]}
                >
                  <Text style={styles.avatarInitials}>
                    {getInitials(developer.name)}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.metaText, { color: palette.text }]}
                >
                  {shortDevName}
                </Text>
              </View>
            ) : null}

            {!!card.screen_name ? (
              <View
                style={[
                  styles.screenChip,
                  { backgroundColor: palette.surfaceMuted },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.screenChipText, { color: palette.textMuted }]}
                >
                  {card.screen_name}
                </Text>
              </View>
            ) : null}

            {!!shortQaName && !developer ? (
              <Text
                numberOfLines={1}
                style={[styles.metaText, { color: palette.textMuted }]}
              >
                QA: {shortQaName}
              </Text>
            ) : null}
          </View>

          <View style={styles.footerRight}>
            {checklist.total > 0 ? (
              <View style={styles.counterItem}>
                <CheckSquare size={12} color={palette.textMuted} />
                <Text style={[styles.counterText, { color: palette.textMuted }]}>
                  {checklist.checked}/{checklist.total}
                </Text>
              </View>
            ) : null}

            {totalAttachmentCount > 0 ? (
              <View style={styles.counterItem}>
                <Paperclip size={12} color={palette.textMuted} />
                <Text style={[styles.counterText, { color: palette.textMuted }]}>
                  {nonImageCount > 0
                    ? `${totalAttachmentCount}`
                    : totalAttachmentCount}
                </Text>
              </View>
            ) : null}

            {commentCount > 0 ? (
              <View style={styles.counterItem}>
                <MessageSquare size={12} color={palette.textMuted} />
                <Text style={[styles.counterText, { color: palette.textMuted }]}>
                  {commentCount}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  shell: {
    flexDirection: "row",
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 1,
  },
  leftStripe: {
    width: 3.5,
  },
  cardBody: {
    flex: 1,
    paddingHorizontal: 13,
    paddingVertical: 12,
    gap: 8,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  topRowLeft: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  quickMoveBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 5,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  title: {
    fontSize: 14.5,
    fontWeight: "700",
    lineHeight: 20,
  },
  previewText: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  thumbBox: {
    height: 112,
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
    marginTop: 1,
  },
  thumbImage: {
    width: "100%",
    height: "100%",
  },
  bugBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  bugBoxText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: "600",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  devChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
  },
  avatarCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    color: "#ffffff",
    fontSize: 8.5,
    fontWeight: "800",
  },
  metaText: {
    fontSize: 11.5,
    fontWeight: "600",
    flexShrink: 1,
  },
  screenChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    maxWidth: 130,
  },
  screenChipText: {
    fontSize: 10.5,
    fontWeight: "600",
  },
  footerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  counterItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  counterText: {
    fontSize: 11,
    fontWeight: "600",
  },
});
