import React, { useMemo } from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
  AlertTriangle,
  Bug,
  Clock,
  FileText,
  MessageSquare,
  Paperclip,
} from "lucide-react-native";
import { GlassSurface } from "@/components/GlassSurface";
import { useAuth } from "@/context/AuthContext";
import type { QaBoardCard, QaBoardColumn, QaDeveloper } from "@/types";
import {
  extractInlineImageUrls,
  getDeadlineBadgeInfo,
  isImageAttachment,
  isRejectedColumnTitle,
  parseQaMetadataAndBody,
  resolveMediaUrl,
} from "@/utils/text";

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
  const childBugs = card.child_bugs ?? [];

  const { previewText, previewImageUrl, nonImageCount, totalAttachmentCount } =
    useMemo(() => {
      const parsed = parseQaMetadataAndBody(card.description);
      const inlineImgs = extractInlineImageUrls(card.description);
      const atts = card.attachments ?? [];
      const attImages = atts
        .filter((a) => isImageAttachment(a))
        .map((a) => resolveMediaUrl(a.public_url))
        .filter(Boolean);
      const firstImg = attImages[0] || inlineImgs[0] || null;
      const fileAtts = atts.filter((a) => !isImageAttachment(a));
      return {
        previewText: parsed.bodyText,
        previewImageUrl: firstImg,
        nonImageCount: fileAtts.length,
        totalAttachmentCount: atts.length + inlineImgs.length,
      };
    }, [card.description, card.attachments]);

  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
      <GlassSurface
        radius={20}
        borderColor={
          isRejected || isBug ? palette.danger + "55" : palette.glassBorder
        }
        contentStyle={styles.cardBody}
      >
        <View style={styles.topRow}>
          <View
            style={[
              styles.pill,
              {
                backgroundColor: isBug ? palette.dangerSoft : palette.brandSoft,
              },
            ]}
          >
            {isBug ? (
              <Bug size={12} color={palette.dangerText} />
            ) : (
              <FileText size={12} color={palette.brand} />
            )}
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
              style={[styles.pill, { backgroundColor: palette.surfaceMuted }]}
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

        <Text numberOfLines={2} style={[styles.title, { color: palette.text }]}>
          {card.title}
        </Text>

        {!!previewText && (
          <Text
            numberOfLines={2}
            style={[styles.previewText, { color: palette.textMuted }]}
          >
            {previewText}
          </Text>
        )}

        {previewImageUrl ? (
          <View
            style={[styles.thumbBox, { borderColor: palette.glassBorder }]}
          >
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.thumbImage}
              resizeMode="cover"
            />
          </View>
        ) : null}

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
            <AlertTriangle size={14} color={palette.dangerText} />
            <Text
              numberOfLines={1}
              style={[styles.bugBoxText, { color: palette.dangerText }]}
            >
              {childBugs.length} bug(s):{" "}
              {childBugs
                .slice(0, 2)
                .map(
                  (b) => `#${b.azure_work_item_id ?? b.code} ${b.title}`
                )
                .join(" • ")}
            </Text>
          </View>
        )}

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
                <Clock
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

            {totalAttachmentCount > 0 && (
              <View style={styles.counterItem}>
                <Paperclip size={13} color={palette.textMuted} />
                <Text style={[styles.counterText, { color: palette.textMuted }]}>
                  {nonImageCount > 0
                    ? `${totalAttachmentCount} arq.`
                    : totalAttachmentCount}
                </Text>
              </View>
            )}

            {commentCount > 0 && (
              <View style={styles.counterItem}>
                <MessageSquare size={12} color={palette.textMuted} />
                <Text style={[styles.counterText, { color: palette.textMuted }]}>
                  {commentCount}
                </Text>
              </View>
            )}
          </View>
        </View>
      </GlassSurface>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  cardBody: {
    padding: 15,
    gap: 8,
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
    borderRadius: 9,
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
    fontWeight: "800",
    lineHeight: 20,
  },
  previewText: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  thumbBox: {
    height: 114,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
    marginTop: 2,
  },
  thumbImage: {
    width: "100%",
    height: "100%",
  },
  bugBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 11,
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
