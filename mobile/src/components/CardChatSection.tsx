import React, { useCallback, useEffect, useRef, useState } from "react";
import { Audio } from "expo-av";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  MessageSquare,
  Mic,
  Pause,
  Play,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react-native";
import {
  deleteCardChatMessage,
  fetchCardChatMessages,
  sendCardChatAudio,
  sendCardChatText,
} from "@/api/client";
import { GlassSurface } from "@/components/GlassSurface";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import type { QaBoardCardMessage } from "@/types";
import { formatRelativeTime, getInitials, resolveMediaUrl } from "@/utils/text";

interface CardChatSectionProps {
  cardId: string;
  onCountChange?: (count: number) => void;
}

const QUICK_REPLIES = [
  "Corrigido, pode validar!",
  "Em análise agora",
  "Preciso de mais detalhes",
  "Validado em homologação",
];

function formatDurationClock(sec?: number | null): string {
  const total = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function CardChatSection({
  cardId,
  onCountChange,
}: CardChatSectionProps) {
  const { token, user, palette } = useAuth();
  const { showToast } = useToast();
  const [messages, setMessages] = useState<QaBoardCardMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // Audio playback state
  const soundRef = useRef<Audio.Sound | null>(null);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [playbackPosMs, setPlaybackPosMs] = useState(0);
  const [playbackDurMs, setPlaybackDurMs] = useState(0);

  // Voice recording state
  const recordingRef = useRef<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recordSecondsRef = useRef(0);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    onCountChange?.(messages.length);
  }, [messages.length, onCountChange]);

  const loadMessages = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetchCardChatMessages(token, cardId);
        if (res.ok && Array.isArray(res.messages)) {
          setMessages(res.messages);
        }
      } catch {
        // ignore transient poll errors
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token, cardId]
  );

  useEffect(() => {
    void loadMessages(false);
    const interval = setInterval(() => {
      void loadMessages(true);
    }, 12000);
    return () => clearInterval(interval);
  }, [loadMessages]);

  const stopSound = useCallback(async () => {
    const s = soundRef.current;
    soundRef.current = null;
    setPlayingMsgId(null);
    setPlaybackPosMs(0);
    setPlaybackDurMs(0);
    if (s) {
      try {
        await s.unloadAsync();
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
        recordingRef.current = null;
      }
      void stopSound();
    };
  }, [stopSound]);

  const handleTogglePlayAudio = async (msg: QaBoardCardMessage) => {
    if (!msg.audio_url) return;
    const resolvedUrl = resolveMediaUrl(msg.audio_url);
    if (!resolvedUrl) return;

    if (playingMsgId === msg.id && soundRef.current) {
      try {
        const status = await soundRef.current.getStatusAsync();
        if (status.isLoaded) {
          if (status.isPlaying) {
            await soundRef.current.pauseAsync();
            setPlayingMsgId(null);
          } else {
            await soundRef.current.playAsync();
            setPlayingMsgId(msg.id);
          }
          return;
        }
      } catch {
        // recreate below
      }
    }

    await stopSound();
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        playThroughEarpieceAndroid: false,
        shouldDuckAndroid: true,
      });
      const { sound } = await Audio.Sound.createAsync(
        { uri: resolvedUrl },
        { shouldPlay: true },
        (status) => {
          if (!status.isLoaded) return;
          setPlaybackPosMs(status.positionMillis ?? 0);
          setPlaybackDurMs(
            status.durationMillis ?? (msg.audio_duration_seconds || 0) * 1000
          );
          if (status.didJustFinish) {
            setPlayingMsgId(null);
            setPlaybackPosMs(0);
          }
        }
      );
      soundRef.current = sound;
      setPlayingMsgId(msg.id);
    } catch {
      showToast("Não foi possível reproduzir este áudio.", "error");
      setPlayingMsgId(null);
    }
  };

  const handleSendText = async (overrideText?: string) => {
    if (!token) return;
    const clean = (overrideText ?? draft).trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      const res = await sendCardChatText(token, cardId, clean);
      setMessages((prev) => [...prev, res.message]);
      if (!overrideText) setDraft("");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Erro ao enviar mensagem.",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  const clearRecordTimer = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  };

  const handleStartRecording = async () => {
    if (!token || isRecording || sending) return;
    try {
      await stopSound();
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          "Permissão necessária",
          "Ative a permissão de microfone para gravar mensagens de áudio."
        );
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        playThroughEarpieceAndroid: false,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      recordingRef.current = recording;
      recordSecondsRef.current = 0;
      setRecordSeconds(0);
      setIsRecording(true);
      clearRecordTimer();
      recordTimerRef.current = setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      clearRecordTimer();
      recordingRef.current = null;
      setIsRecording(false);
      showToast("Não foi possível iniciar a gravação de áudio.", "error");
    }
  };

  const handleCancelRecording = async () => {
    clearRecordTimer();
    const rec = recordingRef.current;
    recordingRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
    if (rec) {
      try {
        await rec.stopAndUnloadAsync();
      } catch {
        // ignore
      }
    }
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    }).catch(() => {});
  };

  const handleSendRecording = async () => {
    if (!token) return;
    clearRecordTimer();
    const rec = recordingRef.current;
    recordingRef.current = null;
    const durationSec = Math.max(1, recordSecondsRef.current);
    setIsRecording(false);
    setRecordSeconds(0);
    if (!rec) return;

    setSending(true);
    try {
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      }).catch(() => {});

      if (!uri) {
        throw new Error("Arquivo de áudio não encontrado após gravação.");
      }

      const res = await sendCardChatAudio(token, cardId, uri, durationSec);
      setMessages((prev) => [...prev, res.message]);
      showToast("Áudio enviado no chat.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Não foi possível enviar o áudio.",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = (msg: QaBoardCardMessage) => {
    if (!token) return;
    Alert.alert("Excluir mensagem", "Deseja remover esta mensagem do chat?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: async () => {
          try {
            if (playingMsgId === msg.id) {
              await stopSound();
            }
            await deleteCardChatMessage(token, cardId, msg.id);
            setMessages((prev) => prev.filter((m) => m.id !== msg.id));
            showToast("Mensagem removida.", "success");
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : "Erro ao excluir mensagem.",
              "error"
            );
          }
        },
      },
    ]);
  };

  return (
    <GlassSurface radius={14} contentStyle={styles.sectionBody}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <MessageSquare size={16} color={palette.brand} />
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Chat do Card ({messages.length})
          </Text>
        </View>
        <View style={[styles.badgeChip, { backgroundColor: palette.brandSoft }]}>
          <Text style={[styles.badgeChipText, { color: palette.brand }]}>
            Texto &amp; Áudio
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={palette.brand} />
          <Text style={[styles.emptyText, { color: palette.textMuted }]}>
            Carregando mensagens...
          </Text>
        </View>
      ) : messages.length === 0 ? (
        <View
          style={[
            styles.emptyWrap,
            {
              backgroundColor: palette.surfaceMuted,
              borderColor: palette.border,
            },
          ]}
        >
          <MessageSquare size={20} color={palette.textMuted} />
          <Text style={[styles.emptyText, { color: palette.textMuted }]}>
            Nenhuma mensagem ainda. Use uma resposta rápida ou grave um áudio
            para alinhar com o time.
          </Text>
        </View>
      ) : (
        <View style={styles.msgList}>
          {messages.map((msg) => {
            const isOwn = Boolean(user?.id) && msg.sender_user_id === user?.id;
            const canDelete = isOwn || Boolean(user?.is_admin);
            const isPlaying = playingMsgId === msg.id;
            const totalSec =
              msg.audio_duration_seconds ||
              Math.round((playbackDurMs || 0) / 1000);
            const progressRatio =
              isPlaying && playbackDurMs > 0
                ? Math.min(1, Math.max(0, playbackPosMs / playbackDurMs))
                : 0;

            return (
              <View
                key={msg.id}
                style={[
                  styles.msgOuter,
                  isOwn ? styles.msgOuterOwn : styles.msgOuterOther,
                ]}
              >
                <View
                  style={[
                    styles.msgBubble,
                    {
                      backgroundColor: isOwn
                        ? palette.brandSoft
                        : palette.surfaceMuted,
                      borderColor: isOwn
                        ? palette.brand + "45"
                        : palette.border,
                    },
                  ]}
                >
                  <View style={styles.msgHead}>
                    <View style={styles.msgSenderRow}>
                      {msg.sender_avatar_url ? (
                        <Image
                          source={{ uri: resolveMediaUrl(msg.sender_avatar_url) }}
                          style={styles.avatarImg}
                        />
                      ) : (
                        <View
                          style={[
                            styles.avatarFallback,
                            { backgroundColor: palette.brand },
                          ]}
                        >
                          <Text style={styles.avatarText}>
                            {getInitials(msg.sender_name)}
                          </Text>
                        </View>
                      )}
                      <Text
                        numberOfLines={1}
                        style={[styles.msgAuthor, { color: palette.text }]}
                      >
                        {isOwn ? "Você" : msg.sender_name || "Equipe"}
                      </Text>
                      {!isOwn && !!msg.sender_job_title ? (
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.roleText,
                            { color: palette.textMuted },
                          ]}
                        >
                          • {msg.sender_job_title}
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.msgMetaRight}>
                      <Text
                        style={[styles.msgTime, { color: palette.textMuted }]}
                      >
                        {formatRelativeTime(msg.created_at)}
                      </Text>
                      {canDelete ? (
                        <TouchableOpacity
                          onPress={() => handleDeleteMessage(msg)}
                          hitSlop={8}
                          accessibilityLabel="Excluir mensagem"
                        >
                          <Trash2 size={13} color={palette.textMuted} />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>

                  {msg.message_type === "audio" && msg.audio_url ? (
                    <View style={styles.audioBoxWrap}>
                      <TouchableOpacity
                        activeOpacity={0.82}
                        onPress={() => void handleTogglePlayAudio(msg)}
                        style={[
                          styles.audioPlayer,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.playBtn,
                            { backgroundColor: palette.brand },
                          ]}
                        >
                          {isPlaying ? (
                            <Pause size={14} color="#ffffff" />
                          ) : (
                            <Play size={14} color="#ffffff" />
                          )}
                        </View>

                        <View style={styles.audioTrackWrap}>
                          <View
                            style={[
                              styles.audioTrackBg,
                              { backgroundColor: palette.surfaceMuted },
                            ]}
                          >
                            <View
                              style={[
                                styles.audioTrackFill,
                                {
                                  backgroundColor: palette.brand,
                                  width: `${progressRatio * 100}%`,
                                },
                              ]}
                            />
                          </View>
                          <View style={styles.audioLabelsRow}>
                            <View style={styles.audioTag}>
                              <Volume2 size={11} color={palette.brand} />
                              <Text
                                style={[
                                  styles.audioTagText,
                                  { color: palette.textMuted },
                                ]}
                              >
                                Áudio
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.audioTimer,
                                { color: palette.textMuted },
                              ]}
                            >
                              {isPlaying
                                ? `${formatDurationClock(playbackPosMs / 1000)} / `
                                : ""}
                              {formatDurationClock(totalSec)}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>

                      {!!msg.body ? (
                        <Text
                          selectable
                          style={[styles.msgBody, { color: palette.text }]}
                        >
                          {msg.body}
                        </Text>
                      ) : null}
                    </View>
                  ) : (
                    <Text
                      selectable
                      style={[styles.msgBody, { color: palette.text }]}
                    >
                      {msg.body}
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Quick Replies */}
      {!isRecording ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickRepliesRow}
        >
          {QUICK_REPLIES.map((reply) => (
            <TouchableOpacity
              key={reply}
              disabled={sending}
              onPress={() => void handleSendText(reply)}
              style={[
                styles.quickReplyChip,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text
                style={[styles.quickReplyText, { color: palette.text }]}
              >
                {reply}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}

      {isRecording ? (
        <View
          style={[
            styles.recordingBar,
            {
              backgroundColor: palette.dangerSoft,
              borderColor: palette.danger + "45",
            },
          ]}
        >
          <View style={styles.recordingLeft}>
            <View
              style={[styles.recordDot, { backgroundColor: palette.danger }]}
            />
            <Text style={[styles.recordLabel, { color: palette.dangerText }]}>
              Gravando • {formatDurationClock(recordSeconds)}
            </Text>
          </View>

          <View style={styles.recordingActions}>
            <TouchableOpacity
              onPress={() => void handleCancelRecording()}
              accessibilityLabel="Cancelar gravação"
              style={[
                styles.recordCancelBtn,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <X size={16} color={palette.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void handleSendRecording()}
              accessibilityLabel="Enviar áudio"
              style={[styles.recordSendBtn, { backgroundColor: palette.brand }]}
            >
              <Square size={12} color="#ffffff" fill="#ffffff" />
              <Text style={styles.recordSendText}>Enviar</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.composerRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Escreva uma mensagem..."
            placeholderTextColor={palette.textMuted}
            multiline
            style={[
              styles.composerInput,
              {
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.border,
                color: palette.text,
              },
            ]}
          />
          <TouchableOpacity
            disabled={sending}
            onPress={() => void handleStartRecording()}
            accessibilityLabel="Gravar áudio"
            style={[
              styles.micBtn,
              {
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.border,
                opacity: sending ? 0.5 : 1,
              },
            ]}
          >
            <Mic size={18} color={palette.brand} />
          </TouchableOpacity>
          <TouchableOpacity
            disabled={sending || !draft.trim()}
            onPress={() => void handleSendText()}
            accessibilityLabel="Enviar mensagem"
            style={[
              styles.sendBtn,
              {
                backgroundColor: palette.brand,
                opacity: sending || !draft.trim() ? 0.45 : 1,
              },
            ]}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Send size={16} color="#ffffff" />
            )}
          </TouchableOpacity>
        </View>
      )}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  sectionBody: { padding: 14, gap: 10 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  sectionTitle: { fontSize: 14.5, fontWeight: "700" },
  badgeChip: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  loadingWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
  },
  emptyWrap: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
    gap: 6,
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
  msgList: {
    gap: 8,
  },
  msgOuter: {
    flexDirection: "row",
  },
  msgOuterOwn: {
    justifyContent: "flex-end",
  },
  msgOuterOther: {
    justifyContent: "flex-start",
  },
  msgBubble: {
    width: "92%",
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  msgHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  msgSenderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  avatarImg: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  avatarFallback: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#ffffff",
    fontSize: 8.5,
    fontWeight: "800",
  },
  msgAuthor: {
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
  },
  roleText: {
    fontSize: 10.5,
    fontWeight: "500",
    flexShrink: 1,
  },
  msgMetaRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  msgTime: {
    fontSize: 10.5,
    fontWeight: "600",
  },
  msgBody: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  audioBoxWrap: {
    gap: 6,
  },
  audioPlayer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  playBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  audioTrackWrap: {
    flex: 1,
    gap: 4,
  },
  audioTrackBg: {
    height: 5,
    borderRadius: 999,
    overflow: "hidden",
  },
  audioTrackFill: {
    height: "100%",
    borderRadius: 999,
  },
  audioLabelsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  audioTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  audioTagText: {
    fontSize: 10.5,
    fontWeight: "600",
  },
  audioTimer: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  quickRepliesRow: {
    gap: 6,
    paddingTop: 2,
  },
  quickReplyChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  quickReplyText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  recordingBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  recordingLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  recordDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  recordLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  recordingActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  recordCancelBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  recordSendBtn: {
    height: 34,
    borderRadius: 9,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  recordSendText: {
    color: "#ffffff",
    fontSize: 12.5,
    fontWeight: "700",
  },
  composerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 7,
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  micBtn: {
    width: 42,
    height: 42,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
});
