"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Loader2,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { useQa } from "@/context/QaContext";
import type { QaBoardCardMessage } from "@/lib/types";
import { cn, formatDateTimeBr } from "@/lib/utils";

interface CardChatSectionProps {
  cardId: string;
  cardCode: number;
}

function formatDurationClock(sec?: number | null): string {
  const total = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getInitials(name?: string | null): string {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "QM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function InlineAudioPlayer({
  src,
  durationHint,
}: {
  src: string;
  durationHint?: number | null;
}) {
  const { notify } = useQa();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(durationHint || 0);

  useEffect(() => {
    const el = audioRef.current;
    return () => {
      el?.pause();
    };
  }, []);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      return;
    }
    try {
      await el.play();
    } catch {
      notify("Não foi possível reproduzir este áudio no navegador.", "error");
    }
  };

  const pct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className="flex min-w-[210px] max-w-sm items-center gap-2.5 rounded-xl border bg-[var(--gmax-bg)]/80 px-3 py-2">
      <audio
        ref={audioRef}
        preload="metadata"
        src={src}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
      />

      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={playing ? "Pausar áudio" : "Reproduzir áudio"}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--gmax-blue)] text-white shadow-2xs transition-transform hover:bg-[var(--gmax-blue-hover)] active:scale-95"
      >
        {playing ? (
          <Pause className="h-3.5 w-3.5" />
        ) : (
          <Play className="ml-0.5 h-3.5 w-3.5" />
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div
          role="slider"
          aria-label="Progresso do áudio"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onClick={(e) => {
            const el = audioRef.current;
            if (!el || !duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(
              1,
              Math.max(0, (e.clientX - rect.left) / rect.width)
            );
            el.currentTime = ratio * duration;
            setCurrentTime(el.currentTime);
          }}
          className="relative h-2 w-full cursor-pointer overflow-hidden rounded-full bg-[var(--gmax-surface-muted)]"
        >
          <div
            className="h-full rounded-full bg-[var(--gmax-blue)] transition-[width] duration-75"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10.5px] font-semibold text-[var(--gmax-text-muted)]">
          <span className="inline-flex items-center gap-1">
            <Volume2 className="h-3 w-3 text-[var(--gmax-blue)]" />
            <span>Áudio</span>
          </span>
          <span className="font-mono">
            {playing || currentTime > 0
              ? `${formatDurationClock(currentTime)} / `
              : ""}
            {formatDurationClock(duration || durationHint || 0)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function CardChatSection({ cardId, cardCode }: CardChatSectionProps) {
  const { currentUser, notify } = useQa();
  const [open, setOpen] = useState(true);
  const [messages, setMessages] = useState<QaBoardCardMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const discardAudioRef = useRef(false);
  const recordDurationRef = useRef(0);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch(
          `/api/boards/cards/${encodeURIComponent(cardId)}/chat`,
          { cache: "no-store" }
        );
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          messages?: QaBoardCardMessage[];
        };
        if (res.ok && data.ok && Array.isArray(data.messages)) {
          setMessages(data.messages);
        }
      } catch {
        // ignore transient network errors during poll
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [cardId]
  );

  useEffect(() => {
    void loadMessages(false);
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void loadMessages(true);
      }
    }, 12000);
    return () => clearInterval(interval);
  }, [loadMessages]);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const stopRecordingStreams = useCallback(() => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      discardAudioRef.current = true;
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopRecordingStreams();
    };
  }, [stopRecordingStreams]);

  const handleSendText = async () => {
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      const res = await fetch(
        `/api/boards/cards/${encodeURIComponent(cardId)}/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: clean }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: QaBoardCardMessage;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.message) {
        throw new Error(data.error || "Erro ao enviar mensagem.");
      }
      setMessages((prev) => [...prev, data.message!]);
      setDraft("");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao enviar mensagem.",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  const uploadRecordedAudio = async (
    blob: Blob,
    mimeType: string,
    durationSec: number
  ) => {
    setSending(true);
    try {
      const ext = mimeType.includes("mp4")
        ? "m4a"
        : mimeType.includes("ogg")
          ? "ogg"
          : "webm";
      const file = new File([blob], `audio-card-${cardCode}.${ext}`, {
        type: mimeType || "audio/webm",
      });
      const fd = new FormData();
      fd.append("audio", file);
      fd.append("duration_seconds", String(Math.max(1, durationSec)));

      const res = await fetch(
        `/api/boards/cards/${encodeURIComponent(cardId)}/chat`,
        {
          method: "POST",
          body: fd,
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: QaBoardCardMessage;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.message) {
        throw new Error(data.error || "Erro ao enviar áudio.");
      }
      setMessages((prev) => [...prev, data.message!]);
      notify("Áudio enviado no chat do card!");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao enviar áudio.",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  const handleStartRecording = async () => {
    if (recording || sending) return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      notify(
        "Seu navegador não suporta gravação de áudio neste ambiente.",
        "error"
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeCandidates = [
        "audio/mp4",
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
      ];
      const chosenMime =
        mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      discardAudioRef.current = false;
      recordDurationRef.current = 0;
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const shouldDiscard = discardAudioRef.current;
        const durationFinal = Math.max(1, recordDurationRef.current);
        const recMime = recorder.mimeType || chosenMime || "audio/webm";
        const chunks = [...audioChunksRef.current];
        stopRecordingStreams();
        setRecording(false);
        setRecordSeconds(0);

        if (shouldDiscard || chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recMime });
        if (blob.size > 0) {
          void uploadRecordedAudio(blob, recMime, durationFinal);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      recordTimerRef.current = setInterval(() => {
        recordDurationRef.current += 1;
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      stopRecordingStreams();
      setRecording(false);
      notify(
        "Permissão de microfone negada ou dispositivo de áudio indisponível.",
        "error"
      );
    }
  };

  const handleCancelRecording = () => {
    discardAudioRef.current = true;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingStreams();
      setRecording(false);
      setRecordSeconds(0);
    }
  };

  const handleFinishRecording = () => {
    discardAudioRef.current = false;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    setDeletingId(messageId);
    try {
      const res = await fetch(
        `/api/boards/cards/${encodeURIComponent(cardId)}/chat?messageId=${encodeURIComponent(
          messageId
        )}`,
        { method: "DELETE" }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Erro ao excluir mensagem.");
      }
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao excluir mensagem.",
        "error"
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mt-6 rounded-2xl border bg-[var(--gmax-bg)]/45 p-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4.5 w-4.5 text-[var(--gmax-blue)]" />
          <h3 className="text-sm font-bold text-[var(--gmax-text)]">
            Chat do Card ({messages.length})
          </h3>
          <span className="hidden rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-blue)] sm:inline">
            Texto e Áudio
          </span>
        </div>
        <ChevronDown
          className={cn(
            "h-4.5 w-4.5 text-[var(--gmax-text-muted)] transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      <AnimatedCollapse open={open}>
        <div className="mt-3 space-y-3">
          {/* Lista de mensagens */}
          <div
            ref={listRef}
            className="qa-scroll max-h-72 space-y-2.5 overflow-y-auto pr-1"
          >
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--gmax-text-muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--gmax-blue)]" />
                <span>Carregando mensagens do card...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-[var(--gmax-surface)]/70 px-4 py-5 text-center text-xs text-[var(--gmax-text-muted)]">
                Nenhuma mensagem no chat deste card ainda. Envie um recado ou grave um áudio rápido para a equipe.
              </div>
            ) : (
              messages.map((msg) => {
                const isOwn =
                  Boolean(currentUser?.id) &&
                  msg.sender_user_id === currentUser?.id;
                const canDelete = isOwn || Boolean(currentUser?.is_admin);
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "group rounded-2xl border px-3.5 py-2.5 text-xs transition-colors",
                      isOwn
                        ? "border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)]/50"
                        : "bg-[var(--gmax-surface)]"
                    )}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {msg.sender_avatar_url ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={msg.sender_avatar_url}
                            alt={msg.sender_name}
                            className="h-6 w-6 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--gmax-blue)] text-[10px] font-bold text-white">
                            {getInitials(msg.sender_name)}
                          </span>
                        )}
                        <span className="truncate font-bold text-[var(--gmax-text)]">
                          {msg.sender_name || "Usuário"}
                        </span>
                        {msg.sender_job_title && (
                          <span className="shrink-0 rounded-full bg-[var(--gmax-surface-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--gmax-text-muted)]">
                            {msg.sender_job_title}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="text-[10.5px] text-[var(--gmax-text-muted)]">
                          {formatDateTimeBr(msg.created_at)}
                        </span>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === msg.id}
                            onClick={() => void handleDeleteMessage(msg.id)}
                            aria-label="Excluir mensagem"
                            title="Excluir mensagem"
                            className="rounded-md p-1 text-[var(--gmax-text-muted)] opacity-100 transition-opacity hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100 dark:hover:bg-rose-950/60"
                          >
                            {deletingId === msg.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {msg.message_type === "audio" && msg.audio_url ? (
                      <div className="space-y-1.5 pl-8">
                        <InlineAudioPlayer
                          src={msg.audio_url}
                          durationHint={msg.audio_duration_seconds}
                        />
                        {msg.body ? (
                          <p className="whitespace-pre-wrap break-words text-xs text-[var(--gmax-text)]">
                            {msg.body}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <p className="pl-8 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--gmax-text)]">
                        {msg.body}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Barra de envio (Texto ou Áudio) */}
          {recording ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50/80 px-3.5 py-2 dark:border-rose-800 dark:bg-rose-950/45">
              <div className="flex items-center gap-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
                <span>Gravando áudio...</span>
                <span className="font-mono text-sm">
                  {formatDurationClock(recordSeconds)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancelRecording}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2.5 text-xs font-semibold text-[var(--gmax-text-muted)] hover:text-rose-600"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="button"
                  onClick={handleFinishRecording}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--gmax-blue)] px-3 text-xs font-bold text-white hover:bg-[var(--gmax-blue-hover)]"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Enviar áudio</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-2 sm:flex-nowrap">
              <textarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendText();
                  }
                }}
                placeholder="Escreva uma mensagem sobre este card..."
                className="qa-scroll min-h-[40px] max-h-28 min-w-0 flex-1 resize-none rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
              />

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleStartRecording()}
                  aria-label="Gravar áudio"
                  title="Gravar mensagem de áudio"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border bg-[var(--gmax-surface)] text-[var(--gmax-text)] transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)] hover:text-[var(--gmax-blue)] disabled:opacity-50"
                >
                  <Mic className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={sending || !draft.trim()}
                  onClick={() => void handleSendText()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)] disabled:opacity-50"
                >
                  {sending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>Enviar</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </AnimatedCollapse>
    </div>
  );
}
