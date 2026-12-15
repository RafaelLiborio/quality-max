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
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import {
  extractCheckedChecklistLines,
  formatRelativeTime,
  getDeadlineBadgeInfo,
  isRejectedColumnTitle,
  stripHtmlToText,
} from "@/utils/text";

export default function CardDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { palette } = useAuth();
  const {
    columns,
    cards,
    developers,
    sendCardToQa,
    addCommentToCard,
  } = useData();

  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const [movingToQa, setMovingToQa] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  const card = useMemo(
    () => cards.find((c) => c.id === id) ?? null,
    [cards, id]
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

  const checkedItems = useMemo(() => {
    if (!card) return [];
    const fromSnapshots: string[] = [];
    for (const snap of card.card_checklists ?? []) {
      for (const item of snap.items ?? []) {
        if ((item.checked_options ?? []).length > 0 && item.options?.length) {
          for (const idx of item.checked_options) {
            const label = item.options[idx];
            if (label) fromSnapshots.push(`[x] ${item.title}: ${label}`);
          }
        }
      }
    }
    if (fromSnapshots.length > 0) return fromSnapshots;
    const plain = stripHtmlToText(card.description);
    return extractCheckedChecklistLines(plain);
  }, [card]);

  const plainDescription = useMemo(
    () => stripHtmlToText(card?.description),
    [card?.description]
  );

  const comments = useMemo(
    () => (card?.history ?? []).filter((h) => h.action === "comentario"),
    [card?.history]
  );

  const imageAttachments = useMemo(
    () => (card?.attachments ?? []).filter((a) => a.file_type === "image"),
    [card?.attachments]
  );

  if (!card) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[
              styles.backBtn,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Ionicons name="arrow-back" size={20} color={palette.text} />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: palette.text }]}>
            Card não encontrado
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const isRejected = isRejectedColumnTitle(column?.title);
  const deadline = getDeadlineBadgeInfo(card.due_date, card.due_date_owner);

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
              Alert.alert("Sucesso", "Card enviado para validação do QA!");
            } catch (err) {
              Alert.alert(
                "Erro",
                err instanceof Error
                  ? err.message
                  : "Não foi possível mover o card."
              );
            } finally {
              setMovingToQa(false);
            }
          },
        },
      ]
    );
  };

  const handleSubmitComment = async () => {
    const clean = commentText.trim();
    if (!clean) return;
    setSendingComment(true);
    try {
      await addCommentToCard(card.id, clean);
      setCommentText("");
    } catch (err) {
      Alert.alert(
        "Erro",
        err instanceof Error ? err.message : "Erro ao enviar comentário."
      );
    } finally {
      setSendingComment(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Top Header */}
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
            style={[
              styles.backBtn,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <Ionicons name="arrow-back" size={20} color={palette.text} />
          </TouchableOpacity>

          <View style={styles.topCenter}>
            <Text style={[styles.codeText, { color: palette.text }]}>
              #{card.code}
              {card.azure_work_item_id != null
                ? ` • DevOps #${card.azure_work_item_id}`
                : ""}
            </Text>
          </View>

          {card.azure_work_item_url ? (
            <TouchableOpacity
              onPress={() => void Linking.openURL(card.azure_work_item_url!)}
              style={[styles.devopsBtn, { backgroundColor: palette.skySoft }]}
            >
              <Ionicons
                name="open-outline"
                size={15}
                color={palette.skyText}
              />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 38 }} />
          )}
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          {/* Status + Titulo + Metadata */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.badgeRow}>
              {column && (
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: isRejected
                        ? palette.dangerSoft
                        : palette.brandSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color: isRejected ? palette.dangerText : palette.brand,
                      },
                    ]}
                  >
                    {column.title}
                  </Text>
                </View>
              )}

              {deadline && (
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        deadline.tone === "danger"
                          ? palette.dangerSoft
                          : palette.warningSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color:
                          deadline.tone === "danger"
                            ? palette.dangerText
                            : palette.warningText,
                      },
                    ]}
                  >
                    {deadline.label}
                  </Text>
                </View>
              )}
            </View>

            <Text style={[styles.cardTitle, { color: palette.text }]}>
              {card.title}
            </Text>

            <View style={styles.metaGrid}>
              {!!card.screen_name && (
                <View
                  style={[
                    styles.metaChip,
                    { backgroundColor: palette.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="desktop-outline"
                    size={13}
                    color={palette.textMuted}
                  />
                  <Text
                    style={[styles.metaChipText, { color: palette.text }]}
                  >
                    Tela: {card.screen_name}
                  </Text>
                </View>
              )}
              {!!card.qa_responsible_name && (
                <View
                  style={[
                    styles.metaChip,
                    { backgroundColor: palette.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={13}
                    color={palette.textMuted}
                  />
                  <Text
                    style={[styles.metaChipText, { color: palette.text }]}
                  >
                    QA: {card.qa_responsible_name}
                  </Text>
                </View>
              )}
              {!!developer?.name && (
                <View
                  style={[
                    styles.metaChip,
                    { backgroundColor: palette.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="code-slash-outline"
                    size={13}
                    color={palette.textMuted}
                  />
                  <Text
                    style={[styles.metaChipText, { color: palette.text }]}
                  >
                    Dev: {developer.name}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Checklist QA (Itens marcados com [x]) */}
          {checkedItems.length > 0 && (
            <View
              style={[
                styles.sectionCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.danger + "44",
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Checklist QA ({checkedItems.length})
              </Text>
              {checkedItems.map((line, idx) => (
                <View key={`${idx}-${line.slice(0, 12)}`} style={styles.checkRow}>
                  <Text
                    style={[styles.checkBold, { color: palette.dangerText }]}
                  >
                    [x]
                  </Text>
                  <Text style={[styles.checkText, { color: palette.text }]}>
                    {line.replace(/^(\[\s*x\s*\]|x\s)/i, "").trim()}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Descricao */}
          {!!plainDescription && (
            <View
              style={[
                styles.sectionCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Descrição / Passos
              </Text>
              <Text style={[styles.descText, { color: palette.textMuted }]}>
                {plainDescription}
              </Text>
            </View>
          )}

          {/* Prints do QA */}
          {imageAttachments.length > 0 && (
            <View
              style={[
                styles.sectionCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Prints do QA ({imageAttachments.length})
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.galleryRow}
              >
                {imageAttachments.map((att) => (
                  <TouchableOpacity
                    key={att.id}
                    activeOpacity={0.85}
                    onPress={() => setZoomImageUrl(att.public_url)}
                    style={[
                      styles.thumbWrap,
                      { borderColor: palette.border },
                    ]}
                  >
                    <Image
                      source={{ uri: att.public_url }}
                      style={styles.thumbImg}
                      resizeMode="cover"
                    />
                    <View style={styles.zoomBadge}>
                      <Ionicons name="search" size={12} color="#ffffff" />
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Bugs vinculados */}
          {(card.child_bugs?.length ?? 0) > 0 && (
            <View
              style={[
                styles.sectionCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.danger + "44",
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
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
                      borderColor: palette.danger + "44",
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
                    style={[styles.childBugTitle, { color: palette.text }]}
                  >
                    {b.title}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={palette.textMuted}
                  />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Comentarios */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Comentários ({comments.length})
            </Text>

            {comments.length === 0 ? (
              <Text style={[styles.emptyComments, { color: palette.textMuted }]}>
                Nenhum comentário registrado ainda.
              </Text>
            ) : (
              <View style={styles.commentList}>
                {comments.map((h) => (
                  <View
                    key={h.id}
                    style={[
                      styles.commentBubble,
                      {
                        backgroundColor: palette.surfaceMuted,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <View style={styles.commentHead}>
                      <Text
                        style={[styles.commentAuthor, { color: palette.text }]}
                      >
                        {h.changed_by || "Equipe"}
                      </Text>
                      <Text
                        style={[
                          styles.commentTime,
                          { color: palette.textMuted },
                        ]}
                      >
                        {formatRelativeTime(h.created_at)}
                      </Text>
                    </View>
                    <Text
                      style={[styles.commentBody, { color: palette.text }]}
                    >
                      {h.summary}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.replyRow}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Responder ao QA..."
                placeholderTextColor={palette.textMuted}
                multiline
                style={[
                  styles.replyInput,
                  {
                    backgroundColor: palette.bg,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
              <TouchableOpacity
                disabled={sendingComment || !commentText.trim()}
                onPress={handleSubmitComment}
                style={[
                  styles.replySendBtn,
                  {
                    backgroundColor: palette.brand,
                    opacity: sendingComment || !commentText.trim() ? 0.5 : 1,
                  },
                ]}
              >
                {sendingComment ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons name="send" size={16} color="#ffffff" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>

        {/* Barra inferior fixa */}
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: palette.surface,
              borderTopColor: palette.border,
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={movingToQa}
            onPress={handleSendToQa}
            style={[
              styles.ctaBtn,
              {
                backgroundColor: palette.brand,
                opacity: movingToQa ? 0.7 : 1,
              },
            ]}
          >
            {movingToQa ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <>
                <Ionicons
                  name="checkmark-done-outline"
                  size={20}
                  color="#ffffff"
                />
                <Text style={styles.ctaText}>Corrigido • Enviar para QA</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Modal Zoom da Imagem */}
      <Modal
        visible={Boolean(zoomImageUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomImageUrl(null)}
      >
        <View style={styles.zoomOverlay}>
          <TouchableOpacity
            onPress={() => setZoomImageUrl(null)}
            style={styles.zoomCloseBtn}
          >
            <Ionicons name="close" size={26} color="#ffffff" />
          </TouchableOpacity>
          {zoomImageUrl && (
            <Image
              source={{ uri: zoomImageUrl }}
              style={styles.zoomImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </SafeAreaView>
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
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  topCenter: {
    flex: 1,
    alignItems: "center",
  },
  topTitle: {
    flex: 1,
    marginLeft: 12,
    fontSize: 16,
    fontWeight: "700",
  },
  codeText: {
    fontSize: 14.5,
    fontWeight: "800",
  },
  devopsBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    padding: 16,
    gap: 12,
    paddingBottom: 24,
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "700",
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 24,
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
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  metaChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: "800",
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  checkBold: {
    fontSize: 13.5,
    fontWeight: "800",
  },
  checkText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
  },
  descText: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  galleryRow: {
    gap: 10,
  },
  thumbWrap: {
    width: 150,
    height: 100,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  thumbImg: {
    width: "100%",
    height: "100%",
  },
  zoomBadge: {
    position: "absolute",
    bottom: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  childBugRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  childBugCode: {
    fontSize: 12.5,
    fontWeight: "800",
  },
  childBugTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  emptyComments: {
    fontSize: 13,
  },
  commentList: {
    gap: 8,
  },
  commentBubble: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  commentHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  commentAuthor: {
    fontSize: 12.5,
    fontWeight: "800",
  },
  commentTime: {
    fontSize: 11,
  },
  commentBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  replyRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    marginTop: 4,
  },
  replyInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  replySendBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  ctaBtn: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ctaText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
  },
  zoomOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  zoomCloseBtn: {
    position: "absolute",
    top: 48,
    right: 20,
    zIndex: 10,
    padding: 8,
  },
  zoomImage: {
    width: "100%",
    height: "80%",
  },
});
