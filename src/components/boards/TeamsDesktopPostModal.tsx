"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  ExternalLink,
  MessageSquareShare,
  Monitor,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import type { TeamsPostDraft } from "@/lib/teams-links";

interface TeamsDesktopPostModalProps {
  post: TeamsPostDraft | null;
  channelName?: string;
  onClose: () => void;
}

function launchTeamsDesktopProtocol(desktopUrl: string) {
  if (typeof document === "undefined") return;
  const anchor = document.createElement("a");
  anchor.href = desktopUrl || "msteams:";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function TeamsDesktopPostModal({
  post,
  channelName = "Cards",
  onClose,
}: TeamsDesktopPostModalProps) {
  const { notify } = useQa();
  const backdropMouseDownRef = useRef(false);
  const autoLaunchedKeyRef = useRef<string | null>(null);
  const [copiedField, setCopiedField] = useState<
    "subject" | "links" | "all" | null
  >(null);

  useEffect(() => {
    if (!post) {
      autoLaunchedKeyRef.current = null;
      return;
    }
    setCopiedField(null);
    const launchKey = `${post.cardId}:${post.subject}`;
    if (autoLaunchedKeyRef.current !== launchKey) {
      autoLaunchedKeyRef.current = launchKey;
      // Copia o post completo e já abre o Teams Desktop direto no canal configurado
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(post.fullText).catch(() => {});
      }
      launchTeamsDesktopProtocol(post.desktopUrl || "msteams:");
    }
  }, [post]);

  useEffect(() => {
    if (!post) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [post, onClose]);

  const copyValue = async (
    value: string,
    field: "subject" | "links" | "all",
    label: string
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      notify(`${label} copiado!`);
      setTimeout(() => {
        setCopiedField((curr) => (curr === field ? null : curr));
      }, 2200);
    } catch {
      notify("Não foi possível copiar automaticamente.", "error");
    }
  };

  const handleOpenTeamsDesktop = () => {
    if (!post) return;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(post.fullText).catch(() => {});
    }
    launchTeamsDesktopProtocol(post.desktopUrl || "msteams:");
  };

  return (
    <AnimatePresence>
      {post && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => {
            backdropMouseDownRef.current =
              e.target === e.currentTarget &&
              e.button === 0 &&
              !e.ctrlKey &&
              !e.metaKey;
          }}
          onClick={(e) => {
            if (
              backdropMouseDownRef.current &&
              e.target === e.currentTarget &&
              !e.ctrlKey &&
              !e.metaKey
            ) {
              onClose();
            }
            backdropMouseDownRef.current = false;
          }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.14 }}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-300">
                  <MessageSquareShare className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[var(--gmax-text)]">
                    Postar no canal &ldquo;{channelName}&rdquo; (Teams Desktop)
                  </h3>
                  <p className="text-xs text-[var(--gmax-text-muted)]">
                    Copie o assunto e os links no padrão exato e abra direto o canal no Teams Desktop.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-4 p-5">
              {/* Assunto */}
              <div className="rounded-2xl border bg-[var(--gmax-bg)]/60 p-3.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tracking-wide text-[var(--gmax-text-muted)] uppercase">
                    1. Assunto / Título do post
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyValue(post.subject, "subject", "Assunto")
                    }
                    className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)]"
                  >
                    {copiedField === "subject" ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>
                      {copiedField === "subject" ? "Copiado!" : "Copiar Assunto"}
                    </span>
                  </button>
                </div>
                <div className="rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs font-bold text-[var(--gmax-text)] select-all">
                  {post.subject}
                </div>
              </div>

              {/* Links */}
              <div className="rounded-2xl border bg-[var(--gmax-bg)]/60 p-3.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tracking-wide text-[var(--gmax-text-muted)] uppercase">
                    2. Links do corpo do post
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyValue(post.linksBody, "links", "Links")
                    }
                    className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)]"
                  >
                    {copiedField === "links" ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>
                      {copiedField === "links" ? "Copiado!" : "Copiar Links"}
                    </span>
                  </button>
                </div>
                <div className="space-y-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3 py-2.5 text-xs select-all break-all">
                  {post.devopsUrl && (
                    <div className="font-medium text-sky-600 dark:text-sky-400">
                      {post.devopsUrl}
                    </div>
                  )}
                  <div className="font-medium text-indigo-600 dark:text-indigo-400">
                    {post.qualityMaxUrl}
                  </div>
                </div>
              </div>

              <p className="rounded-xl border border-indigo-200/70 bg-indigo-50/60 px-3 py-2 text-[11.5px] leading-relaxed text-indigo-950 dark:border-indigo-800/60 dark:bg-indigo-950/35 dark:text-indigo-100">
                O canal <strong>&ldquo;{channelName}&rdquo;</strong> já foi acionado automaticamente no Teams Desktop. Na primeira vez que o navegador pedir confirmação, marque{" "}
                <strong>&ldquo;Sempre permitir&rdquo;</strong> para abrir direto nos próximos cards.
              </p>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-[var(--gmax-bg)]/60 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyValue(post.fullText, "all", "Post completo")
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs font-bold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                >
                  {copiedField === "all" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedField === "all" ? "Copiado!" : "Copiar Tudo"}</span>
                </button>

                {post.webUrl && (
                  <a
                    href={post.webUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border bg-[var(--gmax-surface)] px-2.5 py-2 text-[11px] font-semibold text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                  >
                    <span>Teams Web</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={handleOpenTeamsDesktop}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Abrir &ldquo;{channelName}&rdquo; no Teams Desktop</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
