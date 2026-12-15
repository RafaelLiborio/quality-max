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
import {
  ArrowLeft,
  ArrowRightLeft,
  CheckCheck,
  ChevronRight,
  Code2,
  Download,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Monitor,
  Paperclip,
  Send,
  ShieldCheck,
  X,
  ZoomIn,
} from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import type { QaBoardCardAttachment } from "@/types";
import {
  extractInlineImageUrls,
  formatFileSize,
  formatRelativeTime,
  getDeadlineBadgeInfo,
  isImageAttachment,
  isRejectedColumnTitle,
  parseQaMetadataAndBody,
  resolveMediaUrl,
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
    moveCardToColumn,
    addCommentToCard,
  } = useData();

  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const [movingToQa, setMovingToQa] = useState(false);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);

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

  const parsedMeta = useMemo(
    () => parseQaMetadataAndBody(card?.description),
    [card?.description]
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
    return parsedMeta.checkedLines;
  }, [card, parsedMeta.checkedLines]);

  const { allImages, fileAttachments } = useMemo(() => {
    const imgs: string[] = [];
    const imgSet = new Set<string>();
    const addImg = (u: string) => {
      if (u && !imgSet.has(u)) {
        imgSet.add(u);
        imgs.push(u);
      }
    };

    const atts = card?.attachments ?? [];
    for (const att of atts) {
      if (isImageAttachment(att)) {
        addImg(resolveMediaUrl(att.public_url));
      }
    }
    for (const inlineUrl of extractInlineImageUrls(card?.description)) {
      addImg(inlineUrl);
    }

    // Dedup non-image attachments by file_name, preferring direct https Supabase URL over proxy
    const fileMap = new Map<string, QaBoardCardAttachment>();
    for (const att of atts) {
      if (isImageAttachment(att)) continue;
      const key = (att.file_name || att.id).trim().toLowerCase();
      const prev = fileMap.get(key);
      if (
        !prev ||
        (!prev.public_url.startsWith("http") && att.public_url.startsWith("http"))
      ) {
        fileMap.set(key, att);
      }
    }

    return {
      allImages: imgs,
      fileAttachments: Array.from(fileMap.values()),
    };
  }, [card?.attachments, card?.description]);

  const comments = useMemo(
    () => (card?.history ?? []).filter((h) => h.action === "comentario"),
    [card?.history]
  );

  const movements = useMemo(
    () => (card?.history ?? []).filter((h) => h.action !== "comentario").slice(0, 6),
    [card?.history]
  );

  if (!card) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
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
              {
                backgroundColor: palette.bg,
                borderColor: palette.border,
              },
            ]}
          >
            <ArrowLeft size={20} color={palette.text} />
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
  const activeZoomUrl =
    zoomIndex !== null && allImages[zoomIndex] ? allImages[zoomIndex] : null;

  const handleOpenExternal = async (rawUrl: string) => {
    const resolved = resolveMediaUrl(rawUrl);
    if (!resolved) return;
    try {
      await Linking.openURL(resolved);
    } catch {
      Alert.alert("Aviso", "Não foi possível abrir o arquivo neste aparelho.");
    }
  };

  const handleMoveToColumn = async (targetColId: string) => {
    setMoveModalOpen(false);
    if (targetColId === card.column_id) return;
    setMovingToQa(true);
    try {
      await moveCardToColumn(card.id, targetColId);
      Alert.alert("Sucesso", "Card movido para a coluna selecionada!");
    } catch (err) {
      Alert.alert(
        "Erro",
        err instanceof Error ? err.message : "Não foi possível mover o card."
      );
    } finally {
      setMovingToQa(false);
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
            <ArrowLeft size={20} color={palette.text} />
          </TouchableOpacity>

          <View style={styles.topCenter}>
            <Text numberOfLines={1} style={[styles.codeText, { color: palette.text }]}>
              #{card.code}
              {card.azure_work_item_id != null
                ? ` • DevOps #${card.azure_work_item_id}`
                : ""}
            </Text>
          </View>

          <View style={styles.topActions}>
            <TouchableOpacity
              onPress={() => setMoveModalOpen(true)}
              style={[
                styles.iconActionBtn,
                { backgroundColor: palette.brandSoft },
              ]}
            >
              <ArrowRightLeft size={17} color={palette.brand} />
            </TouchableOpacity>

            {card.azure_work_item_url ? (
              <TouchableOpacity
                onPress={() => void Linking.openURL(card.azure_work_item_url!)}
                style={[
                  styles.iconActionBtn,
                  { backgroundColor: palette.skySoft },
                ]}
              >
                <ExternalLink size={17} color={palette.skyText} />
              </TouchableOpacity>
            ) : null}
          </View>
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
                </TouchableOpacity>
              )}

              {!!card.severity && (
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: palette.warningSoft },
                  ]}
                >
                  <Text
                    style={[styles.statusText, { color: palette.warningText }]}
                  >
                    {card.severity}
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
                  <Monitor size={13} color={palette.textMuted} />
                  <Text style={[styles.metaChipText, { color: palette.text }]}>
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
                  <ShieldCheck size={13} color={palette.textMuted} />
                  <Text style={[styles.metaChipText, { color: palette.text }]}>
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
                  <Code2 size={13} color={palette.textMuted} />
                  <Text style={[styles.metaChipText, { color: palette.text }]}>
                    Dev: {developer.name}
                  </Text>
                </View>
              )}
              {!!parsedMeta.browser && (
                <View
                  style={[
                    styles.metaChip,
                    { backgroundColor: palette.surfaceMuted },
                  ]}
                >
                  <Globe size={13} color={palette.textMuted} />
                  <Text style={[styles.metaChipText, { color: palette.text }]}>
                    {parsedMeta.browser}
                  </Text>
                </View>
              )}
              {!!parsedMeta.testedSystem && (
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
              )}
              {!!parsedMeta.screenTypes && (
                <View
                  style={[
                    styles.metaChip,
                    { backgroundColor: palette.surfaceMuted },
                  ]}
                >
                  <Text style={[styles.metaChipText, { color: palette.text }]}>
                    Dispositivo: {parsedMeta.screenTypes}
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
                <View
                  key={`${idx}-${line.slice(0, 12)}`}
                  style={styles.checkRow}
                >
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
          {!!parsedMeta.bodyText && (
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
                {parsedMeta.bodyText}
              </Text>
            </View>
          )}

          {/* Imagens e Prints (Attachments + Inline <img>) */}
          {allImages.length > 0 && (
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
                Prints e Imagens ({allImages.length})
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.galleryRow}
              >
                {allImages.map((imgUrl, idx) => (
                  <TouchableOpacity
                    key={`${idx}-${imgUrl.slice(0, 40)}`}
                    activeOpacity={0.85}
                    onPress={() => setZoomIndex(idx)}
                    style={[styles.thumbWrap, { borderColor: palette.border }]}
                  >
                    <Image
                      source={{ uri: imgUrl }}
                      style={styles.thumbImg}
                      resizeMode="cover"
                    />
                    <View style={styles.zoomBadge}>
                      <ZoomIn size={13} color="#ffffff" />
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Anexos (PDFs, Videos e Outros Arquivos) */}
          {fileAttachments.length > 0 && (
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
                Anexos e Relatórios ({fileAttachments.length})
              </Text>
              <View style={styles.fileList}>
                {fileAttachments.map((att) => {
                  const isPdf =
                    (att.mime_type || "").toLowerCase().includes("pdf") ||
                    /\.pdf$/i.test(att.file_name || "");
                  const isVideo =
                    att.file_type === "video" ||
                    (att.mime_type || "").toLowerCase().startsWith("video/") ||
                    /\.(mp4|mov|webm)$/i.test(att.file_name || "");
                  const sizeStr = formatFileSize(att.file_size);

                  return (
                    <TouchableOpacity
                      key={att.id}
                      activeOpacity={0.8}
                      onPress={() => void handleOpenExternal(att.public_url)}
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
                          <FileText size={18} color={palette.dangerText} />
                        ) : isVideo ? (
                          <Film size={18} color={palette.brand} />
                        ) : (
                          <Paperclip size={18} color={palette.skyText} />
                        )}
                      </View>
                      <View style={styles.fileMeta}>
                        <Text
                          numberOfLines={1}
                          style={[styles.fileName, { color: palette.text }]}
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
                            ? "Documento PDF"
                            : isVideo
                            ? "Vídeo"
                            : "Arquivo"}
                          {sizeStr ? ` • ${sizeStr}` : ""} • Toque para abrir
                        </Text>
                      </View>
                      <Download size={17} color={palette.brand} />
                    </TouchableOpacity>
                  );
                })}
              </View>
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
                  <ChevronRight size={16} color={palette.textMuted} />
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
              <Text
                style={[styles.emptyComments, { color: palette.textMuted }]}
              >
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
                    <Text style={[styles.commentBody, { color: palette.text }]}>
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
                  <Send size={17} color="#ffffff" />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Historico resumido */}
          {movements.length > 0 && (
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
                Histórico Recente
              </Text>
              {movements.map((h) => (
                <View key={h.id} style={styles.histRow}>
                  <Text
                    style={[styles.histSummary, { color: palette.textMuted }]}
                  >
                    • {h.summary || h.action}{" "}
                    {h.changed_by ? `(${h.changed_by})` : ""}
                  </Text>
                  <Text style={[styles.histTime, { color: palette.textMuted }]}>
                    {formatRelativeTime(h.created_at)}
                  </Text>
                </View>
              ))}
            </View>
          )}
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
                <CheckCheck size={20} color="#ffffff" />
                <Text style={styles.ctaText}>Corrigido • Enviar para QA</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Modal Mover Coluna */}
      <Modal
        visible={moveModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMoveModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Mover para coluna
              </Text>
              <TouchableOpacity onPress={() => setMoveModalOpen(false)}>
                <X size={22} color={palette.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalList}>
              {columns.map((col) => {
                const isCurrent = col.id === card.column_id;
                return (
                  <TouchableOpacity
                    key={col.id}
                    onPress={() => void handleMoveToColumn(col.id)}
                    style={[
                      styles.modalColRow,
                      {
                        backgroundColor: isCurrent
                          ? palette.brandSoft
                          : palette.surfaceMuted,
                        borderColor: isCurrent ? palette.brand : palette.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.modalDot,
                        { backgroundColor: col.color || palette.brand },
                      ]}
                    />
                    <Text
                      style={[
                        styles.modalColTitle,
                        { color: isCurrent ? palette.brand : palette.text },
                      ]}
                    >
                      {col.title}
                    </Text>
                    {isCurrent && (
                      <Text
                        style={[styles.currentTag, { color: palette.brand }]}
                      >
                        Atual
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal Zoom da Imagem */}
      <Modal
        visible={Boolean(activeZoomUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomIndex(null)}
      >
        <View style={styles.zoomOverlay}>
          <View style={styles.zoomTopRow}>
            <Text style={styles.zoomCounter}>
              {(zoomIndex ?? 0) + 1} / {allImages.length}
            </Text>
            <View style={styles.zoomRightActions}>
              {activeZoomUrl && !activeZoomUrl.startsWith("data:") && (
                <TouchableOpacity
                  onPress={() => void handleOpenExternal(activeZoomUrl)}
                  style={styles.zoomActionBtn}
                >
                  <ExternalLink size={20} color="#ffffff" />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => setZoomIndex(null)}
                style={styles.zoomActionBtn}
              >
                <X size={24} color="#ffffff" />
              </TouchableOpacity>
            </View>
          </View>
          {activeZoomUrl && (
            <Image
              source={{ uri: activeZoomUrl }}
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
    gap: 8,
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
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconActionBtn: {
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
    width: 164,
    height: 112,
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
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(0,0,0,0.68)",
    alignItems: "center",
    justifyContent: "center",
  },
  fileList: {
    gap: 8,
  },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  fileIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  fileMeta: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    fontSize: 13.5,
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
  histRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  histSummary: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  histTime: {
    fontSize: 11,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    padding: 18,
    maxHeight: "70%",
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
  },
  modalList: {
    gap: 8,
    paddingBottom: 18,
  },
  modalColRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  modalDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  modalColTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: "700",
  },
  currentTag: {
    fontSize: 12,
    fontWeight: "800",
  },
  zoomOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.94)",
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
    gap: 12,
  },
  zoomActionBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  zoomImage: {
    width: "100%",
    height: "80%",
  },
});
