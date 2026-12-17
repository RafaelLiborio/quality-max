import React, { useCallback, useEffect, useRef, useState } from "react";
import { Audio } from "expo-av";
import {
  ActivityIndicator,
  Alert,
  Image,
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
import type { QaBoardCardMessage } from "@/types";
import { formatRelativeTime, getInitials, resolveMediaUrl } from "@/utils/text";

interface CardChatSectionProps {
  cardId: string;
}

function formatDurationClock(sec?: number | null): string {
  const total = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function CardChatSection({ cardId }: CardChatSectionProps) {
  const { token, user, palette } = useAuth();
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
      Alert.alert("Aviso", "Não foi possível reproduzir este áudio.");
      setPlayingMsgId(null);
    }
  };

  const handleSendText = async () => {
    if (!token) return;
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      const res = await sendCardChatText(token, cardId, clean);
      setMessages((prev) => [...prev, res.message]);
      setDraft("");
    } catch (err) {
      Alert.alert(
        "Erro",
        err instanceof Error ? err.message : "Erro ao enviar mensagem."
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
      Alert.alert("Erro", "Não foi possível iniciar a gravação de áudio.");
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
    } catch (err) {
      Alert.alert(
        "Erro",
        err instanceof Error ? err.message : "Não foi possível enviar o áudio."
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
          } catch (err) {
            Alert.alert(
              "Erro",
              err instanceof Error ? err.message : "Erro ao excluir mensagem."
            );
          }
        },
      },
    ]);
  };

  return (
    <GlassSurface radius={20} contentStyle={styles.sectionBody}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <MessageSquare size={17} color={palette.brand} />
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
            Carregando chat...
          </Text>
        </View>
      ) : messages.length === 0 ? (
        <Text style={[styles.emptyText, { color: palette.textMuted }]}>
          Nenhuma mensagem no chat ainda. Envie um texto ou grave um áudio.
        </Text>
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
                  styles.msgBubble,
                  {
                    backgroundColor: isOwn
                      ? palette.brandSoft
                      : palette.surfaceMuted,
                    borderColor: isOwn
                      ? palette.brand + "55"
                      : palette.glassBorder,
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
                      {msg.sender_name || "Equipe"}
                    </Text>
                    {!!msg.sender_job_title && (
                      <View
                        style={[
                          styles.roleChip,
                          { backgroundColor: palette.glassFillStrong },
                        ]}
                      >
                        <Text
                          style={[
                            styles.roleChipText,
                            { color: palette.textMuted },
                          ]}
                        >
                          {msg.sender_job_title}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.msgMetaRight}>
                    <Text
                      style={[styles.msgTime, { color: palette.textMuted }]}
                    >
                      {formatRelativeTime(msg.created_at)}
                    </Text>
                    {canDelete && (
                      <TouchableOpacity
                        onPress={() => handleDeleteMessage(msg)}
                        hitSlop={8}
                      >
                        <Trash2 size={14} color={palette.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {msg.message_type === "audio" && msg.audio_url ? (
                  <View style={styles.audioBoxWrap}>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => void handleTogglePlayAudio(msg)}
                      style={[
                        styles.audioPlayer,
                        {
                          backgroundColor: palette.glassFillStrong,
                          borderColor: palette.glassBorder,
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
                          <Pause size={15} color="#ffffff" />
                        ) : (
                          <Play size={15} color="#ffffff" />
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
                            <Volume2 size={12} color={palette.brand} />
                            <Text
                              style={[
                                styles.audioTagText,
                                { color: palette.textMuted },
                              ]}
                            >
                              Mensagem de voz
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

                    {!!msg.body && (
                      <Text style={[styles.msgBody, { color: palette.text }]}>
                        {msg.body}
                      </Text>
                    )}
                  </View>
                ) : (
                  <Text style={[styles.msgBody, { color: palette.text }]}>
                    {msg.body}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      )}

      {isRecording ? (
        <View
          style={[
            styles.recordingBar,
            {
              backgroundColor: palette.dangerSoft,
              borderColor: palette.danger + "55",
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
              style={[
                styles.recordCancelBtn,
                {
                  backgroundColor: palette.glassFillStrong,
                  borderColor: palette.glassBorder,
                },
              ]}
            >
              <X size={16} color={palette.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void handleSendRecording()}
              style={[styles.recordSendBtn, { backgroundColor: palette.brand }]}
            >
              <Square size={13} color="#ffffff" fill="#ffffff" />
              <Text style={styles.recordSendText}>Enviar</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.composerRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Escreva uma mensagem sobre este card..."
            placeholderTextColor={palette.textMuted}
            multiline
            style={[
              styles.composerInput,
              {
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.glassBorder,
                color: palette.text,
              },
            ]}
          />
          <TouchableOpacity
            disabled={sending}
            onPress={() => void handleStartRecording()}
            style={[
              styles.micBtn,
              {
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.glassBorder,
                opacity: sending ? 0.5 : 1,
              },
            ]}
          >
            <Mic size={18} color={palette.brand} />
          </TouchableOpacity>
          <TouchableOpacity
            disabled={sending || !draft.trim()}
            onPress={() => void handleSendText()}
            style={[
              styles.sendBtn,
              {
                backgroundColor: palette.brand,
                opacity: sending || !draft.trim() ? 0.5 : 1,
              },
            ]}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Send size={17} color="#ffffff" />
            )}
          </TouchableOpacity>
        </View>
      )}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  sectionBody: { padding: 15, gap: 10 },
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
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  badgeChip: {
    borderRadius: 999,
    paddingHorizontal: 9,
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
    paddingVertical: 8,
  },
  emptyText: {
    fontSize: 13,
    fontStyle: "italic",
    lineHeight: 18,
  },
  msgList: {
    gap: 8,
  },
  msgBubble: {
    borderWidth: 1,
    borderRadius: 14,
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
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  avatarFallback: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#ffffff",
    fontSize: 9.5,
    fontWeight: "800",
  },
  msgAuthor: {
    fontSize: 12.5,
    fontWeight: "800",
    flexShrink: 1,
  },
  roleChip: {
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  roleChipText: {
    fontSize: 10,
    fontWeight: "700",
  },
  msgMetaRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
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
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  playBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  audioTrackWrap: {
    flex: 1,
    gap: 5,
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
  recordingBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  recordingLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  recordDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  recordLabel: {
    fontSize: 13,
    fontWeight: "800",
  },
  recordingActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  recordCancelBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  recordSendBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 34,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  recordSendText: {
    color: "#ffffff",
    fontSize: 12.5,
    fontWeight: "800",
  },
  composerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 7,
    marginTop: 2,
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  micBtn: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
});
