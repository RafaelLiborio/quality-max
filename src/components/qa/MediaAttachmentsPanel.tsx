"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ClipboardPaste,
  Film,
  ImageIcon,
  Maximize2,
  Paperclip,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import {
  deleteAttachment,
  updateAttachmentCaption,
  uploadAttachment,
} from "@/lib/qa-api";
import type { QaAttachment, QaChecklistRun } from "@/lib/types";
import { cn, formatBytes, formatShortDateBr } from "@/lib/utils";

interface MediaAttachmentsPanelProps {
  screenKey: string;
  runs: QaChecklistRun[];
}

export function MediaAttachmentsPanel({
  screenKey,
  runs,
}: MediaAttachmentsPanelProps) {
  const { attachments, refreshAll, notify } = useQa();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [selectedRunId, setSelectedRunId] = useState<string>("");
  const [lightboxItem, setLightboxItem] = useState<QaAttachment | null>(null);
  const [editingCaptionId, setEditingCaptionId] = useState<string | null>(null);
  const [captionDraft, setCaptionDraft] = useState("");
  const [justPasted, setJustPasted] = useState(false);

  const screenAttachments = useMemo(
    () => attachments.filter((a) => a.screen_key === screenKey),
    [attachments, screenKey]
  );

  const runTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of runs) map.set(r.id, r.title);
    return map;
  }, [runs]);

  const handleFiles = useCallback(
    async (files: File[]) => {
      const valid = files.filter(
        (f) => f.type.startsWith("image/") || f.type.startsWith("video/")
      );
      if (valid.length === 0) {
        notify("Envie apenas imagens (PNG/JPG/WEBP/GIF) ou vídeos (MP4/WEBM).", "error");
        return;
      }

      setUploadingCount((c) => c + valid.length);
      try {
        for (const file of valid) {
          await uploadAttachment({
            file,
            screen_key: screenKey,
            run_id: selectedRunId || null,
          });
        }
        await refreshAll();
        notify(
          valid.length === 1
            ? "Anexo salvo no Supabase!"
            : `${valid.length} anexos salvos no Supabase!`
        );
      } catch (err) {
        notify(
          err instanceof Error ? err.message : "Erro ao enviar anexo.",
          "error"
        );
      } finally {
        setUploadingCount((c) => Math.max(0, c - valid.length));
      }
    },
    [screenKey, selectedRunId, refreshAll, notify]
  );

  // Listener global para Ctrl+V direto de imagens e vídeos (sem interferir em Ctrl+V de texto)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items || items.length === 0) return;

      const mediaFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (
          item.kind === "file" &&
          (item.type.startsWith("image/") || item.type.startsWith("video/"))
        ) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
            const fileName =
              blob.name && blob.name !== "image.png"
                ? blob.name
                : `print-ctrl-v-${Date.now()}.${ext}`;
            mediaFiles.push(new File([blob], fileName, { type: blob.type }));
          }
        }
      }

      if (mediaFiles.length > 0) {
        e.preventDefault();
        setJustPasted(true);
        setTimeout(() => setJustPasted(false), 1200);
        void handleFiles(mediaFiles);
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleFiles]);

  const handleDelete = async (att: QaAttachment) => {
    try {
      await deleteAttachment(att);
      await refreshAll();
      notify("Anexo removido.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover anexo.",
        "error"
      );
    }
  };

  const handleSaveCaption = async (id: string) => {
    try {
      await updateAttachmentCaption(id, captionDraft);
      setEditingCaptionId(null);
      await refreshAll();
      notify("Legenda atualizada.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar legenda.",
        "error"
      );
    }
  };

  return (
    <section className="rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <Paperclip className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--gmax-text)]">
              Evidências & Anexos (Fotos e Vídeos)
            </h3>
            <p className="text-xs text-[var(--gmax-text-muted)]">
              Cole prints ou vídeos direto com <kbd className="rounded border bg-[var(--gmax-bg)] px-1.5 py-0.5 text-[10.5px] font-bold">Ctrl+V</kbd>, arraste arquivos ou selecione do computador.
            </p>
          </div>
        </div>

        {runs.length > 0 && (
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-medium text-[var(--gmax-text-muted)]">
              Vincular ao checklist:
            </label>
            <select
              value={selectedRunId}
              onChange={(e) => setSelectedRunId(e.target.value)}
              className="rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1.5 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            >
              <option value="">Tela inteira (geral)</option>
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Dropzone estilo 21st.dev File Upload Card */}
      <motion.div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const dropped = Array.from(e.dataTransfer.files);
          if (dropped.length > 0) void handleFiles(dropped);
        }}
        animate={{
          scale: dragging || justPasted ? 1.005 : 1,
        }}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          "mt-4 cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all",
          dragging || justPasted
            ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)]"
            : "border-[var(--gmax-border)] bg-[var(--gmax-bg)]/60 hover:border-[var(--gmax-blue)]/60 hover:bg-[var(--gmax-surface-muted)]/60"
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/mp4,video/webm,video/quicktime"
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            if (list.length > 0) void handleFiles(list);
            e.target.value = "";
          }}
        />

        <div className="mx-auto flex max-w-md flex-col items-center">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--gmax-surface)] shadow-sm ring-1 ring-[var(--gmax-border)]">
              <UploadCloud className="h-5 w-5 text-[var(--gmax-blue)]" />
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--gmax-blue)] text-white shadow-sm">
              <ClipboardPaste className="h-5 w-5" />
            </div>
          </div>

          <p className="text-xs font-semibold text-[var(--gmax-text)]">
            {uploadingCount > 0
              ? `Enviando ${uploadingCount} arquivo(s) para o Supabase...`
              : justPasted
              ? "Imagem/vídeo colado do Ctrl+V!"
              : "Pressione Ctrl+V em qualquer lugar desta tela ou clique para enviar"}
          </p>
          <p className="mt-1 text-[11px] text-[var(--gmax-text-muted)]">
            Suporta PNG, JPG, WEBP, GIF, MP4 e WEBM (até 50 MB por arquivo)
          </p>
        </div>
      </motion.div>

      {/* Galeria de anexos */}
      {screenAttachments.length > 0 && (
        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {screenAttachments.map((att) => {
            const linkedRunTitle = att.run_id
              ? runTitleMap.get(att.run_id)
              : null;

            return (
              <motion.div
                layout
                key={att.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="group overflow-hidden rounded-xl border bg-[var(--gmax-bg)]/50 transition-shadow hover:shadow-md"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-black/90">
                  {att.file_type === "image" ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={att.public_url}
                        alt={att.caption || att.file_name}
                        className="h-full w-full cursor-pointer object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        onClick={() => setLightboxItem(att)}
                      />
                      <button
                        type="button"
                        onClick={() => setLightboxItem(att)}
                        title="Ampliar imagem"
                        className="absolute right-2 top-2 rounded-lg bg-black/60 p-1.5 text-white opacity-0 transition-opacity hover:bg-black/80 group-hover:opacity-100"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <video
                      src={att.public_url}
                      controls
                      preload="metadata"
                      className="h-full w-full object-contain"
                    />
                  )}

                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {att.file_type === "image" ? (
                      <ImageIcon className="h-3 w-3" />
                    ) : (
                      <Film className="h-3 w-3" />
                    )}
                    {att.file_type === "image" ? "Foto" : "Vídeo"}
                  </span>
                </div>

                <div className="space-y-1.5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--gmax-text)]">
                        {att.file_name}
                      </div>
                      <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
                        {formatBytes(att.file_size)} •{" "}
                        {formatShortDateBr(att.created_at)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(att)}
                      title="Excluir anexo"
                      className="rounded-lg p-1 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {linkedRunTitle && (
                    <div className="truncate rounded bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--gmax-blue)]">
                      Checklist: {linkedRunTitle}
                    </div>
                  )}

                  {editingCaptionId === att.id ? (
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        autoFocus
                        type="text"
                        value={captionDraft}
                        onChange={(e) => setCaptionDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleSaveCaption(att.id);
                          if (e.key === "Escape") setEditingCaptionId(null);
                        }}
                        placeholder="Descrição da evidência..."
                        className="flex-1 rounded border bg-[var(--gmax-surface)] px-2 py-1 text-[11px] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveCaption(att.id)}
                        className="rounded bg-[var(--gmax-blue)] px-2 py-1 text-[11px] font-semibold text-white"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCaptionId(att.id);
                        setCaptionDraft(att.caption || "");
                      }}
                      className="w-full truncate text-left text-[11px] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-blue)]"
                    >
                      {att.caption || "+ Adicionar legenda/observação"}
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Lightbox para imagem */}
      <AnimatePresence>
        {lightboxItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxItem(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[90vh] max-w-5xl overflow-hidden rounded-2xl border border-white/15 bg-[#12141a] shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                className="absolute right-3 top-3 z-10 rounded-full bg-black/60 p-2 text-white hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxItem.public_url}
                alt={lightboxItem.file_name}
                className="max-h-[82vh] w-auto object-contain"
              />
              <div className="flex items-center justify-between border-t border-white/10 px-4 py-2.5 text-xs text-white/80">
                <span>{lightboxItem.caption || lightboxItem.file_name}</span>
                <span>{formatShortDateBr(lightboxItem.created_at)}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
