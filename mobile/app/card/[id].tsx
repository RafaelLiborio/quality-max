import React, { useMemo, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Bug,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Download,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Layers,
  MessageSquare,
  Monitor,
  Paperclip,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  ZoomIn,
} from "lucide-react-native";
import { CardChatSection } from "@/components/CardChatSection";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { LiquidButton } from "@/components/LiquidButton";
import { QuickMoveModal } from "@/components/QuickMoveModal";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useToast } from "@/context/ToastContext";
import type { QaBoardCardAttachment } from "@/types";
import {
  formatFileSize,
  formatRelativeTime,
  getChecklistProgress,
  getDeadlineBadgeInfo,
  getPriorityMeta,
  getWorkItemTypeMeta,
  isImageAttachment,
  isQaColumnTitle,
  isRejectedColumnTitle,
  parseDescriptionSegments,
  parseQaMetadataAndBody,
  resolveMediaUrl,
} from "@/utils/text";

type DetailTab = "details" | "chat" | "history";

export default function CardDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { palette } = useAuth();
  const { showToast } = useToast();
  const {
    columns,
    cards,
    developers,
    sendCardToQa,
    addCardComment,
  } = useData();

  const [activeTab, setActiveTab] = useState<DetailTab>("details");
  const [movingToQa, setMovingToQa] = useState(false);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const [chatCount, setChatCount] = useState<number | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  const card = useMemo(
    () => cards.find((c) => c.id === id) ?? null,
    [cards, id]
  );

  const parentCard = useMemo(
    () =>
      card?.parent_card_id
        ? cards.find((c) => c.id === card.parent_card_id) ?? null
        : null,
    [cards, card?.parent_card_id]
  );

  const column = useMemo(
    () => (card ? columns.find((c) => c.id === card.column_id) : undefined),
    [card, columns]
  );

  const developer = useMemo(
    () =>
      card?.developer_id
        ? developers.find((d) => d.id === card.developer_id)
        : undefined,
    [card, developers]
  );

  const parsedMeta = useMemo(
    () => parseQaMetadataAndBody(card?.description),
    [card?.description]
  );

  const checklistProgress = useMemo(
    () => (card ? getChecklistProgress(card) : { checked: 0, total: 0 }),
    [card]
  );

  const checklistEntries = useMemo(() => {
    if (!card) return [] as Array<{ label: string; note?: string }>;
    const fromSnapshots: Array<{ label: string; note?: string }> = [];
    for (const snap of card.card_checklists ?? []) {
      for (const item of snap.items ?? []) {
        if ((item.checked_options ?? []).length > 0 && item.options?.length) {
          for (const idx of item.checked_options) {
            const label = item.options[idx];
            if (label) {
              fromSnapshots.push({
                label: `${item.title}: ${label}`,
                note: item.note?.trim() || undefined,
              });
            }
          }
        }
      }
    }
    if (fromSnapshots.length > 0) return fromSnapshots;
    return parsedMeta.checkedLines.map((line): { label: string; note?: string } => ({
      label: line.replace(/^(\[\s*x\s*\]|x\s)/i, "").trim(),
    }));
  }, [card, parsedMeta.checkedLines]);

  const descriptionSegments = useMemo(
    () => parseDescriptionSegments(card?.description),
    [card?.description]
  );

  const { allImages, imageIndexMap, extraAttachmentImages, fileAttachments } =
    useMemo(() => {
      const imgs: Array<{ url: string; alt?: string }> = [];
      const indexMap = new Map<string, number>();
      const addImg = (url: string, alt?: string): boolean => {
        if (!url || indexMap.has(url)) return false;
        indexMap.set(url, imgs.length);
        imgs.push({ url, alt });
        return true;
      };

      for (const seg of descriptionSegments) {
        if (seg.type === "image") {
          addImg(seg.url, seg.alt);
        }
      }

      const extraImgs: Array<{ url: string; alt?: string }> = [];
      const atts = card?.attachments ?? [];
      for (const att of atts) {
        if (isImageAttachment(att)) {
          const resolved = resolveMediaUrl(att.public_url);
          const label = att.file_name || undefined;
          if (addImg(resolved, label)) {
            extraImgs.push({ url: resolved, alt: label });
          }
        }
      }

      const fileMap = new Map<string, QaBoardCardAttachment>();
      for (const att of atts) {
        if (isImageAttachment(att)) continue;
        const key = (att.file_name || att.id).trim().toLowerCase();
        const prev = fileMap.get(key);
        if (
          !prev ||
          (!prev.public_url.startsWith("http") &&
            att.public_url.startsWith("http"))
        ) {
          fileMap.set(key, att);
        }
      }

      return {
        allImages: imgs,
        imageIndexMap: indexMap,
        extraAttachmentImages: extraImgs,
        fileAttachments: Array.from(fileMap.values()),
      };
    }, [card?.attachments, descriptionSegments]);

  const historyList = useMemo(() => card?.history ?? [], [card?.history]);

  if (!card) {
    return (
      <LiquidBackground>
        <SafeAreaView style={styles.safe}>
          <View
            style={[
              styles.topBar,
              {
                backgroundColor: palette.surface,
                borderBottomColor: palette.border,
              },
            ]}
          >
            <TouchableOpacity
              onPress={() => router.back()}
              accessibilityLabel="Voltar"
              style={[
                styles.iconActionBtn,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                },
              ]}
            >
              <ArrowLeft size={19} color={palette.text} />
            </TouchableOpacity>
            <Text style={[styles.topTitle, { color: palette.text }]}>
              Card não encontrado
            </Text>
          </View>
          <View style={styles.notFoundWrap}>
            <GlassSurface radius={14} contentStyle={styles.notFoundCard}>
              <Text style={[styles.notFoundText, { color: palette.textMuted }]}>
                Este card pode ter sido removido ou ainda não sincronizou.
              </Text>
              <LiquidButton
                label="Voltar"
                variant="secondary"
                onPress={() => router.back()}
              />
            </GlassSurface>
          </View>
        </SafeAreaView>
      </LiquidBackground>
    );
  }

  const isRejected = isRejectedColumnTitle(column?.title);
  const isInQa = isQaColumnTitle(column?.title);
  const typeMeta = getWorkItemTypeMeta(card.work_item_type);
  const priorityMeta = getPriorityMeta(card.priority);
  const deadline = getDeadlineBadgeInfo(card.due_date, card.due_date_owner);
  const activeZoomItem =
    zoomIndex !== null && allImages[zoomIndex] ? allImages[zoomIndex] : null;
  const activeZoomUrl = activeZoomItem?.url ?? null;

  const heroAccent =
    isRejected || card.work_item_type === "bug"
      ? palette.danger
      : typeMeta.tone === "warning"
        ? palette.warning
        : typeMeta.tone === "success"
          ? palette.success
          : palette.brand;

  const renderTypeIcon = (color: string) => {
    switch (card.work_item_type) {
      case "bug":
        return <Bug size={12} color={color} />;
      case "alteracao":
        return <Wrench size={12} color={color} />;
      case "melhoria":
        return <Sparkles size={12} color={color} />;
      default:
        return <Layers size={12} color={color} />;
    }
  };

  const handleOpenExternal = async (rawUrl: string) => {
    const resolved = resolveMediaUrl(rawUrl);
    if (!resolved) return;
    try {
      await Linking.openURL(resolved);
    } catch {
      showToast("Não foi possível abrir o link neste aparelho.", "error");
    }
  };

  const handleShare = async () => {
    const lines = [
      `[${typeMeta.label} #${card.code}] ${card.title}`,
      column ? `Status: ${column.title}` : null,
      card.azure_work_item_id != null
        ? `DevOps: #${card.azure_work_item_id}`
        : null,
      deadline ? deadline.label : null,
      card.azure_work_item_url || null,
    ].filter(Boolean);
    try {
      await Share.share({ message: lines.join("\n") });
    } catch {
      // user cancelled share
    }
  };

  const handleSendToQa = () => {
    Alert.alert(
      "Enviar para QA",
      `Mover o card #${card.code} para a fila de testes do QA?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Enviar para QA",
          onPress: async () => {
            setMovingToQa(true);
            try {
              await sendCardToQa(card.id);
              showToast("Card enviado para validação do QA!", "success");
            } catch (err) {
              showToast(
                err instanceof Error
                  ? err.message
                  : "Não foi possível mover o card.",
                "error"
              );
            } finally {
              setMovingToQa(false);
            }
          },
        },
      ]
    );
  };

  const handleSendComment = async () => {
    const clean = commentDraft.trim();
    if (!clean || sendingComment) return;
    setSendingComment(true);
    try {
      await addCardComment(card.id, clean);
      setCommentDraft("");
      showToast("Comentário registrado no histórico.", "success");
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Não foi possível enviar o comentário.",
        "error"
      );
    } finally {
      setSendingComment(false);
    }
  };

  const checklistRatio =
    checklistProgress.total > 0
      ? Math.min(1, checklistProgress.checked / checklistProgress.total)
      : 0;

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          {/* Clean Anchored Top Bar */}
          <View
            style={[
              styles.topBar,
              {
                backgroundColor: palette.surface,
                borderBottomColor: palette.border,
              },
            ]}
          >
            <TouchableOpacity
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              style={[
                styles.iconActionBtn,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                },
              ]}
            >
              <ArrowLeft size={19} color={palette.text} />
            </TouchableOpacity>

            <View style={styles.topCenter}>
              <Text
                numberOfLines={1}
                style={[styles.codeText, { color: palette.text }]}
              >
                #{card.code}
                {card.azure_work_item_id != null
                  ? ` • DevOps #${card.azure_work_item_id}`
                  : ""}
              </Text>
              {column ? (
                <Text
                  numberOfLines={1}
                  style={[styles.topSub, { color: palette.textMuted }]}
                >
                  {column.title}
                </Text>
              ) : null}
            </View>

            <View style={styles.topActions}>
              <TouchableOpacity
                onPress={() => void handleShare()}
                accessibilityRole="button"
                accessibilityLabel="Compartilhar resumo do card"
                style={[
                  styles.iconActionBtn,
                  {
                    backgroundColor: palette.surfaceMuted,
                    borderColor: palette.border,
                  },
                ]}
              >
                <Share2 size={16} color={palette.text} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setMoveModalOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Mover card de coluna"
                style={[
                  styles.iconActionBtn,
                  {
                    backgroundColor: palette.brandSoft,
                    borderColor: palette.brand + "40",
                  },
                ]}
              >
                <ArrowRightLeft size={16} color={palette.brand} />
              </TouchableOpacity>

              {card.azure_work_item_url ? (
                <TouchableOpacity
                  onPress={() => void handleOpenExternal(card.azure_work_item_url!)}
                  accessibilityRole="button"
                  accessibilityLabel="Abrir no Azure DevOps"
                  style={[
                    styles.iconActionBtn,
                    {
                      backgroundColor: palette.skySoft,
                      borderColor: palette.sky + "40",
                    },
                  ]}
                >
                  <ExternalLink size={16} color={palette.skyText} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Hero Summary Card */}
            <GlassSurface
              radius={14}
              accentTopColor={heroAccent}
              contentStyle={styles.sectionBody}
            >
              <View style={styles.badgeRow}>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        typeMeta.tone === "danger"
                          ? palette.dangerSoft
                          : typeMeta.tone === "warning"
                            ? palette.warningSoft
                            : typeMeta.tone === "success"
                              ? palette.successSoft
                              : palette.skySoft,
                    },
                  ]}
                >
                  {renderTypeIcon(
                    typeMeta.tone === "danger"
                      ? palette.dangerText
                      : typeMeta.tone === "warning"
                        ? palette.warningText
                        : typeMeta.tone === "success"
                          ? palette.successText
                          : palette.skyText
                  )}
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color:
                          typeMeta.tone === "danger"
                            ? palette.dangerText
                            : typeMeta.tone === "warning"
                              ? palette.warningText
                              : typeMeta.tone === "success"
                                ? palette.successText
                                : palette.skyText,
                      },
                    ]}
                  >
                    {typeMeta.label}
                  </Text>
                </View>

                {column ? (
                  <TouchableOpacity
                    onPress={() => setMoveModalOpen(true)}
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: isRejected
                          ? palette.dangerSoft
                          : palette.brandSoft,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.colDot,
                        { backgroundColor: column.color || palette.brand },
                      ]}
                    />
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color: isRejected
                            ? palette.dangerText
                            : palette.brand,
                        },
                      ]}
                    >
                      {column.title}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        priorityMeta.tone === "danger"
                          ? palette.dangerSoft
                          : priorityMeta.tone === "warning"
                            ? palette.warningSoft
                            : palette.surfaceMuted,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color:
                          priorityMeta.tone === "danger"
                            ? palette.dangerText
                            : priorityMeta.tone === "warning"
                              ? palette.warningText
                              : palette.textMuted,
                      },
                    ]}
                  >
                    {priorityMeta.label}
                  </Text>
                </View>

                {!!card.severity ? (
                  <View
                    style={[
                      styles.statusPill,
                      { backgroundColor: palette.warningSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: palette.warningText },
                      ]}
                    >
                      {card.severity}
                    </Text>
                  </View>
                ) : null}

                {deadline ? (
                  <View
                    style={[
                      styles.statusPill,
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
                        styles.statusText,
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

              <Text
                selectable
                style={[styles.cardTitle, { color: palette.text }]}
              >
                {card.title}
              </Text>

              <View style={styles.metaGrid}>
                {!!card.screen_name ? (
                  <View
                    style={[
                      styles.metaChip,
                      { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Monitor size={12} color={palette.textMuted} />
                    <Text style={[styles.metaChipText, { color: palette.text }]}>
                      {card.screen_name}
                    </Text>
                  </View>
                ) : null}
                {!!card.module_name ? (
                  <View
                    style={[
                      styles.metaChip,
                      { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Text style={[styles.metaChipText, { color: palette.text }]}>
                      Módulo: {card.module_name}
                    </Text>
                  </View>
                ) : null}
                {!!developer?.name ? (
                  <View
                    style={[
                      styles.metaChip,
                      { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Code2 size={12} color={palette.textMuted} />
                    <Text style={[styles.metaChipText, { color: palette.text }]}>
                      {developer.name}
                    </Text>
                  </View>
                ) : null}
                {!!card.qa_responsible_name ? (
                  <View
                    style={[
                      styles.metaChip,
                      { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <ShieldCheck size={12} color={palette.textMuted} />
                    <Text style={[styles.metaChipText, { color: palette.text }]}>
                      QA: {card.qa_responsible_name}
                    </Text>
                  </View>
                ) : null}
                {!!parsedMeta.browser ? (
                  <View
                    style={[
                      styles.metaChip,
                      { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Globe size={12} color={palette.textMuted} />
                    <Text style={[styles.metaChipText, { color: palette.text }]}>
                      {parsedMeta.browser}
                    </Text>
                  </View>
                ) : null}
                {!!parsedMeta.testedSystem ? (
                  <View
                    style={[
                      styles.metaChip,
                      { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Text style={[styles.metaChipText, { color: palette.text }]}>
                      Ambiente: {parsedMeta.testedSystem}
                    </Text>
                  </View>
                ) : null}
                {!!parsedMeta.screenTypes ? (
                  <View
                    style={[
                      styles.metaChip,
                      { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Text style={[styles.metaChipText, { color: palette.text }]}>
                      {parsedMeta.screenTypes}
                    </Text>
                  </View>
                ) : null}
              </View>
            </GlassSurface>

            {/* Segmented Tab Bar */}
            <View
              style={[
                styles.segmented,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                },
              ]}
            >
              {(
                [
                  { id: "details", label: "Detalhes" },
                  {
                    id: "chat",
                    label: chatCount !== null ? `Chat (${chatCount})` : "Chat",
                  },
                  { id: "history", label: `Histórico (${historyList.length})` },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <TouchableOpacity
                    key={tab.id}
                    onPress={() => setActiveTab(tab.id)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.segBtn,
                      active && {
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segText,
                        {
                          color: active ? palette.brand : palette.textMuted,
                        },
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* TAB: DETAILS */}
            {activeTab === "details" ? (
              <View style={styles.tabStack}>
                {parentCard ? (
                  <TouchableOpacity
                    activeOpacity={0.82}
                    onPress={() =>
                      router.push(`/card/${encodeURIComponent(parentCard.id)}`)
                    }
                  >
                    <GlassSurface
                      radius={14}
                      contentStyle={styles.parentRow}
                    >
                      <ArrowUpRight size={17} color={palette.brand} />
                      <View style={styles.flex}>
                        <Text
                          style={[
                            styles.parentLabel,
                            { color: palette.textMuted },
                          ]}
                        >
                          Card Pai Vinculado
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.parentTitle, { color: palette.text }]}
                        >
                          #{parentCard.code} {parentCard.title}
                        </Text>
                      </View>
                      <ChevronRight size={17} color={palette.textMuted} />
                    </GlassSurface>
                  </TouchableOpacity>
                ) : null}

                {checklistEntries.length > 0 ? (
                  <GlassSurface
                    radius={14}
                    borderColor={palette.danger + "45"}
                    contentStyle={styles.sectionBody}
                  >
                    <View style={styles.checkHeader}>
                      <View style={styles.checkHeaderLeft}>
                        <CheckSquare size={15} color={palette.dangerText} />
                        <Text
                          style={[styles.sectionTitle, { color: palette.text }]}
                        >
                          Checklist QA
                        </Text>
                      </View>
                      {checklistProgress.total > 0 ? (
                        <Text
                          style={[
                            styles.checkCount,
                            { color: palette.dangerText },
                          ]}
                        >
                          {checklistProgress.checked}/{checklistProgress.total}
                        </Text>
                      ) : null}
                    </View>

                    {checklistProgress.total > 0 ? (
                      <View
                        style={[
                          styles.progressTrack,
                          { backgroundColor: palette.surfaceMuted },
                        ]}
                      >
                        <View
                          style={[
                            styles.progressFill,
                            {
                              backgroundColor: palette.danger,
                              width: `${checklistRatio * 100}%`,
                            },
                          ]}
                        />
                      </View>
                    ) : null}

                    {checklistEntries.map((entry, idx) => (
                      <View key={`${idx}-${entry.label.slice(0, 12)}`}>
                        <View style={styles.checkRow}>
                          <Text
                            style={[
                              styles.checkBold,
                              { color: palette.dangerText },
                            ]}
                          >
                            [x]
                          </Text>
                          <Text
                            style={[styles.checkText, { color: palette.text }]}
                          >
                            {entry.label}
                          </Text>
                        </View>
                        {entry.note ? (
                          <Text
                            style={[
                              styles.checkNote,
                              { color: palette.textMuted },
                            ]}
                          >
                            Obs: {entry.note}
                          </Text>
                        ) : null}
                      </View>
                    ))}
                  </GlassSurface>
                ) : null}

                {descriptionSegments.length > 0 ||
                extraAttachmentImages.length > 0 ? (
                  <GlassSurface radius={14} contentStyle={styles.sectionBody}>
                    <View style={styles.descHeaderRow}>
                      <Text
                        style={[styles.sectionTitle, { color: palette.text }]}
                      >
                        Descrição / Passos
                      </Text>
                      {allImages.length > 0 ? (
                        <View
                          style={[
                            styles.printsCountBadge,
                            { backgroundColor: palette.brandSoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.printsCountText,
                              { color: palette.brand },
                            ]}
                          >
                            {allImages.length}{" "}
                            {allImages.length === 1 ? "print" : "prints"}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.descFlow}>
                      {descriptionSegments.map((seg, idx) => {
                        if (seg.type === "text") {
                          return (
                            <Text
                              key={`txt-${idx}`}
                              selectable
                              style={[
                                styles.descText,
                                { color: palette.textMuted },
                              ]}
                            >
                              {seg.content}
                            </Text>
                          );
                        }
                        const imgIdx = imageIndexMap.get(seg.url) ?? 0;
                        const label = seg.alt || `Print ${imgIdx + 1}`;
                        return (
                          <TouchableOpacity
                            key={`img-${idx}-${imgIdx}`}
                            activeOpacity={0.86}
                            onPress={() => setZoomIndex(imgIdx)}
                            accessibilityRole="button"
                            accessibilityLabel={`Ampliar ${label}`}
                            style={[
                              styles.inlineImgCard,
                              {
                                backgroundColor: palette.surfaceMuted,
                                borderColor: palette.border,
                              },
                            ]}
                          >
                            <Image
                              source={{ uri: seg.url }}
                              style={styles.inlineImg}
                              resizeMode="contain"
                            />
                            <View
                              style={[
                                styles.inlineImgFooter,
                                {
                                  backgroundColor: palette.surface,
                                  borderTopColor: palette.border,
                                },
                              ]}
                            >
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.inlineImgLabel,
                                  { color: palette.text },
                                ]}
                              >
                                {label}
                              </Text>
                              <View style={styles.inlineImgZoomRow}>
                                <ZoomIn size={13} color={palette.brand} />
                                <Text
                                  style={[
                                    styles.inlineImgZoomText,
                                    { color: palette.brand },
                                  ]}
                                >
                                  Ampliar
                                </Text>
                              </View>
                            </View>
                          </TouchableOpacity>
                        );
                      })}

                      {extraAttachmentImages.length > 0 ? (
                        <View style={styles.extraPrintsWrap}>
                          <Text
                            style={[
                              styles.extraPrintsTitle,
                              { color: palette.textMuted },
                            ]}
                          >
                            Prints anexados ({extraAttachmentImages.length})
                          </Text>
                          {extraAttachmentImages.map((img, idx) => {
                            const imgIdx = imageIndexMap.get(img.url) ?? 0;
                            const label = img.alt || `Print ${imgIdx + 1}`;
                            return (
                              <TouchableOpacity
                                key={`extra-${idx}-${imgIdx}`}
                                activeOpacity={0.86}
                                onPress={() => setZoomIndex(imgIdx)}
                                accessibilityRole="button"
                                accessibilityLabel={`Ampliar ${label}`}
                                style={[
                                  styles.inlineImgCard,
                                  {
                                    backgroundColor: palette.surfaceMuted,
                                    borderColor: palette.border,
                                  },
                                ]}
                              >
                                <Image
                                  source={{ uri: img.url }}
                                  style={styles.inlineImg}
                                  resizeMode="contain"
                                />
                                <View
                                  style={[
                                    styles.inlineImgFooter,
                                    {
                                      backgroundColor: palette.surface,
                                      borderTopColor: palette.border,
                                    },
                                  ]}
                                >
                                  <Text
                                    numberOfLines={1}
                                    style={[
                                      styles.inlineImgLabel,
                                      { color: palette.text },
                                    ]}
                                  >
                                    {label}
                                  </Text>
                                  <View style={styles.inlineImgZoomRow}>
                                    <ZoomIn size={13} color={palette.brand} />
                                    <Text
                                      style={[
                                        styles.inlineImgZoomText,
                                        { color: palette.brand },
                                      ]}
                                    >
                                      Ampliar
                                    </Text>
                                  </View>
                                </View>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>
                  </GlassSurface>
                ) : null}

                {fileAttachments.length > 0 ? (
                  <GlassSurface radius={14} contentStyle={styles.sectionBody}>
                    <Text
                      style={[styles.sectionTitle, { color: palette.text }]}
                    >
                      Anexos e Relatórios ({fileAttachments.length})
                    </Text>
                    <View style={styles.fileList}>
                      {fileAttachments.map((att) => {
                        const isPdf =
                          (att.mime_type || "").toLowerCase().includes("pdf") ||
                          /\.pdf$/i.test(att.file_name || "");
                        const isVideo =
                          att.file_type === "video" ||
                          (att.mime_type || "")
                            .toLowerCase()
                            .startsWith("video/") ||
                          /\.(mp4|mov|webm)$/i.test(att.file_name || "");
                        const sizeStr = formatFileSize(att.file_size);

                        return (
                          <TouchableOpacity
                            key={att.id}
                            activeOpacity={0.8}
                            onPress={() =>
                              void handleOpenExternal(att.public_url)
                            }
                            style={[
                              styles.fileRow,
                              {
                                backgroundColor: palette.surfaceMuted,
                                borderColor: palette.border,
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.fileIconBox,
                                {
                                  backgroundColor: isPdf
                                    ? palette.dangerSoft
                                    : isVideo
                                      ? palette.brandSoft
                                      : palette.skySoft,
                                },
                              ]}
                            >
                              {isPdf ? (
                                <FileText
                                  size={17}
                                  color={palette.dangerText}
                                />
                              ) : isVideo ? (
                                <Film size={17} color={palette.brand} />
                              ) : (
                                <Paperclip size={17} color={palette.skyText} />
                              )}
                            </View>
                            <View style={styles.fileMeta}>
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.fileName,
                                  { color: palette.text },
                                ]}
                              >
                                {att.file_name || "Anexo"}
                              </Text>
                              <Text
                                style={[
                                  styles.fileSub,
                                  { color: palette.textMuted },
                                ]}
                              >
                                {isPdf
                                  ? "PDF"
                                  : isVideo
                                    ? "Vídeo"
                                    : "Arquivo"}
                                {sizeStr ? ` • ${sizeStr}` : ""} • Abrir
                              </Text>
                            </View>
                            <Download size={16} color={palette.brand} />
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </GlassSurface>
                ) : null}

                {(card.child_bugs?.length ?? 0) > 0 ? (
                  <GlassSurface
                    radius={14}
                    borderColor={palette.danger + "45"}
                    contentStyle={styles.sectionBody}
                  >
                    <Text
                      style={[styles.sectionTitle, { color: palette.text }]}
                    >
                      Bugs Vinculados ({card.child_bugs!.length})
                    </Text>
                    {card.child_bugs!.map((b) => (
                      <TouchableOpacity
                        key={b.id}
                        onPress={() =>
                          router.push(`/card/${encodeURIComponent(b.id)}`)
                        }
                        style={[
                          styles.childBugRow,
                          {
                            backgroundColor: palette.dangerSoft,
                            borderColor: palette.danger + "35",
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.childBugCode,
                            { color: palette.dangerText },
                          ]}
                        >
                          #{b.azure_work_item_id ?? b.code}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.childBugTitle,
                            { color: palette.text },
                          ]}
                        >
                          {b.title}
                        </Text>
                        <ChevronRight size={15} color={palette.textMuted} />
                      </TouchableOpacity>
                    ))}
                  </GlassSurface>
                ) : null}

                {!parentCard &&
                checklistEntries.length === 0 &&
                descriptionSegments.length === 0 &&
                allImages.length === 0 &&
                fileAttachments.length === 0 &&
                (card.child_bugs?.length ?? 0) === 0 ? (
                  <GlassSurface radius={14} contentStyle={styles.sectionBody}>
                    <Text
                      style={[
                        styles.emptyText,
                        { color: palette.textMuted },
                      ]}
                    >
                      Este card ainda não possui descrição detalhada ou anexos.
                    </Text>
                  </GlassSurface>
                ) : null}
              </View>
            ) : null}

            {/* TAB: CHAT */}
            {activeTab === "chat" ? (
              <CardChatSection
                cardId={card.id}
                onCountChange={setChatCount}
              />
            ) : null}

            {/* TAB: HISTORY */}
            {activeTab === "history" ? (
              <GlassSurface radius={14} contentStyle={styles.sectionBody}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Registrar Comentário no Histórico
                </Text>
                <View style={styles.replyRow}>
                  <TextInput
                    value={commentDraft}
                    onChangeText={setCommentDraft}
                    placeholder="Escreva uma atualização formal..."
                    placeholderTextColor={palette.textMuted}
                    multiline
                    style={[
                      styles.replyInput,
                      {
                        backgroundColor: palette.surfaceMuted,
                        borderColor: palette.border,
                        color: palette.text,
                      },
                    ]}
                  />
                  <TouchableOpacity
                    disabled={sendingComment || !commentDraft.trim()}
                    onPress={() => void handleSendComment()}
                    accessibilityLabel="Salvar comentário no histórico"
                    style={[
                      styles.replySendBtn,
                      {
                        backgroundColor: palette.brand,
                        opacity:
                          sendingComment || !commentDraft.trim() ? 0.45 : 1,
                      },
                    ]}
                  >
                    {sendingComment ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Send size={16} color="#ffffff" />
                    )}
                  </TouchableOpacity>
                </View>

                <View
                  style={[styles.divider, { backgroundColor: palette.border }]}
                />

                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Linha do Tempo ({historyList.length})
                </Text>

                {historyList.length === 0 ? (
                  <Text
                    style={[styles.emptyText, { color: palette.textMuted }]}
                  >
                    Nenhuma movimentação registrada ainda.
                  </Text>
                ) : (
                  <View style={styles.histList}>
                    {historyList.map((h) => {
                      const isComment = h.action === "comentario";
                      return (
                        <View
                          key={h.id}
                          style={[
                            styles.histItem,
                            {
                              backgroundColor: isComment
                                ? palette.brandSoft
                                : palette.surfaceMuted,
                              borderColor: isComment
                                ? palette.brand + "35"
                                : palette.border,
                            },
                          ]}
                        >
                          <View style={styles.histHead}>
                            <View style={styles.histHeadLeft}>
                              {isComment ? (
                                <MessageSquare
                                  size={12}
                                  color={palette.brand}
                                />
                              ) : (
                                <Clock size={12} color={palette.textMuted} />
                              )}
                              <Text
                                style={[
                                  styles.histAuthor,
                                  { color: palette.text },
                                ]}
                              >
                                {h.changed_by || "Sistema"}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.histTime,
                                { color: palette.textMuted },
                              ]}
                            >
                              {formatRelativeTime(h.created_at)}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.histSummary,
                              { color: isComment ? palette.text : palette.textMuted },
                            ]}
                          >
                            {h.summary || h.action}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </GlassSurface>
            ) : null}
          </ScrollView>

          {/* Anchored Bottom Action Bar */}
          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: palette.surface,
                borderTopColor: palette.border,
              },
            ]}
          >
            {isInQa ? (
              <LiquidButton
                label="Mover Coluna / Atualizar Status"
                onPress={() => setMoveModalOpen(true)}
                icon={<ArrowRightLeft size={18} color="#ffffff" />}
              />
            ) : (
              <View style={styles.bottomRow}>
                <LiquidButton
                  label="Mover"
                  variant="secondary"
                  onPress={() => setMoveModalOpen(true)}
                  icon={<ArrowRightLeft size={17} color={palette.text} />}
                  style={styles.moveSmallBtn}
                />
                <LiquidButton
                  label="Enviar para QA"
                  onPress={handleSendToQa}
                  loading={movingToQa}
                  icon={<CheckCheck size={18} color="#ffffff" />}
                  style={styles.flex}
                />
              </View>
            )}
          </View>
        </KeyboardAvoidingView>

        <QuickMoveModal
          visible={moveModalOpen}
          card={card}
          onClose={() => setMoveModalOpen(false)}
        />

        {/* Fullscreen Image Gallery Viewer */}
        <Modal
          visible={Boolean(activeZoomUrl)}
          transparent
          animationType="fade"
          onRequestClose={() => setZoomIndex(null)}
        >
          <View style={styles.zoomOverlay}>
            <View style={styles.zoomTopRow}>
              <Text numberOfLines={1} style={styles.zoomCounter}>
                {activeZoomItem?.alt ? `${activeZoomItem.alt} • ` : ""}
                {(zoomIndex ?? 0) + 1} / {allImages.length}
              </Text>
              <View style={styles.zoomRightActions}>
                {activeZoomUrl && !activeZoomUrl.startsWith("data:") ? (
                  <TouchableOpacity
                    onPress={() => void handleOpenExternal(activeZoomUrl)}
                    style={styles.zoomActionBtn}
                  >
                    <ExternalLink size={19} color="#ffffff" />
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => setZoomIndex(null)}
                  style={styles.zoomActionBtn}
                >
                  <X size={22} color="#ffffff" />
                </TouchableOpacity>
              </View>
            </View>

            {activeZoomUrl ? (
              <Image
                source={{ uri: activeZoomUrl }}
                style={styles.zoomImage}
                resizeMode="contain"
              />
            ) : null}

            {allImages.length > 1 && zoomIndex !== null ? (
              <View style={styles.zoomNavRow}>
                <TouchableOpacity
                  disabled={zoomIndex <= 0}
                  onPress={() => setZoomIndex((i) => Math.max(0, (i ?? 0) - 1))}
                  style={[
                    styles.zoomNavBtn,
                    { opacity: zoomIndex <= 0 ? 0.35 : 1 },
                  ]}
                >
                  <ChevronLeft size={24} color="#ffffff" />
                  <Text style={styles.zoomNavText}>Anterior</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={zoomIndex >= allImages.length - 1}
                  onPress={() =>
                    setZoomIndex((i) =>
                      Math.min(allImages.length - 1, (i ?? 0) + 1)
                    )
                  }
                  style={[
                    styles.zoomNavBtn,
                    { opacity: zoomIndex >= allImages.length - 1 ? 0.35 : 1 },
                  ]}
                >
                  <Text style={styles.zoomNavText}>Próxima</Text>
                  <ChevronRight size={24} color="#ffffff" />
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </Modal>
      </SafeAreaView>
    </LiquidBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  topCenter: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  topTitle: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
    fontWeight: "700",
  },
  codeText: {
    fontSize: 14.5,
    fontWeight: "800",
  },
  topSub: {
    fontSize: 11.5,
    fontWeight: "500",
    marginTop: 1,
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  notFoundWrap: {
    padding: 20,
  },
  notFoundCard: {
    padding: 20,
    gap: 14,
    alignItems: "center",
  },
  notFoundText: {
    fontSize: 14,
    textAlign: "center",
  },
  scroll: {
    padding: 14,
    gap: 12,
    paddingBottom: 24,
  },
  tabStack: {
    gap: 12,
  },
  sectionBody: {
    padding: 14,
    gap: 10,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  colDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  cardTitle: {
    fontSize: 17.5,
    fontWeight: "800",
    lineHeight: 23,
  },
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
  },
  metaChipText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  segmented: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 11,
    borderWidth: 1,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  segText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  parentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
  },
  parentLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  parentTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    marginTop: 1,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  checkHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  checkHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  checkCount: {
    fontSize: 12.5,
    fontWeight: "800",
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  checkBold: {
    fontSize: 13,
    fontWeight: "800",
  },
  checkText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  checkNote: {
    fontSize: 12,
    fontStyle: "italic",
    marginLeft: 24,
    marginTop: 2,
  },
  descHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  printsCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  printsCountText: {
    fontSize: 11,
    fontWeight: "700",
  },
  descFlow: {
    gap: 10,
  },
  descText: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  inlineImgCard: {
    borderRadius: 11,
    borderWidth: 1,
    overflow: "hidden",
  },
  inlineImg: {
    width: "100%",
    height: 210,
  },
  inlineImgFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inlineImgLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  inlineImgZoomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  inlineImgZoomText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  extraPrintsWrap: {
    gap: 10,
    marginTop: 4,
  },
  extraPrintsTitle: {
    fontSize: 12,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 18,
  },
  fileList: {
    gap: 8,
  },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  fileIconBox: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  fileMeta: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    fontSize: 13,
    fontWeight: "700",
  },
  fileSub: {
    fontSize: 11.5,
  },
  childBugRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
  },
  childBugCode: {
    fontSize: 12,
    fontWeight: "800",
  },
  childBugTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  replyRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  replyInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  replySendBtn: {
    width: 42,
    height: 42,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    height: 1,
    marginVertical: 2,
  },
  histList: {
    gap: 8,
  },
  histItem: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  histHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  histHeadLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
  },
  histAuthor: {
    fontSize: 12,
    fontWeight: "700",
  },
  histSummary: {
    fontSize: 13,
    lineHeight: 18,
  },
  histTime: {
    fontSize: 10.5,
    fontWeight: "600",
  },
  bottomBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  moveSmallBtn: {
    minWidth: 104,
  },
  zoomOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  zoomTopRow: {
    position: "absolute",
    top: 46,
    left: 20,
    right: 20,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  zoomCounter: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700",
  },
  zoomRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  zoomActionBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  zoomImage: {
    width: "100%",
    height: "75%",
  },
  zoomNavRow: {
    position: "absolute",
    bottom: 40,
    left: 20,
    right: 20,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  zoomNavBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  zoomNavText: {
    color: "#ffffff",
    fontSize: 13.5,
    fontWeight: "700",
  },
});
