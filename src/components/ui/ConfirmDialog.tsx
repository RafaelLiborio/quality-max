"use client";

import React, { useEffect, useId, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "primary";
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const backdropMouseDownRef = useRef(false);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusTimer = window.setTimeout(() => {
      cancelBtnRef.current?.focus();
    }, 10);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [open, loading, onCancel]);

  const accentBar =
    variant === "danger"
      ? "bg-rose-500"
      : variant === "warning"
      ? "bg-amber-500"
      : "bg-[var(--gmax-blue)]";

  const iconBox =
    variant === "danger"
      ? "bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400"
      : variant === "warning"
      ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
      : "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]";

  const confirmBtnCls =
    variant === "danger"
      ? "bg-rose-600 hover:bg-rose-700 text-white"
      : variant === "warning"
      ? "bg-amber-600 hover:bg-amber-700 text-white"
      : "bg-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-hover)] text-white";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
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
              !e.metaKey &&
              !loading
            ) {
              onCancel();
            }
            backdropMouseDownRef.current = false;
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md overflow-hidden rounded-3xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            <div className={cn("h-1.5 w-full", accentBar)} />

            <div className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5">
                  <div
                    className={cn(
                      "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                      iconBox
                    )}
                  >
                    {variant === "danger" ? (
                      <Trash2 className="h-5 w-5" />
                    ) : (
                      <AlertTriangle className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3
                      id={titleId}
                      className="text-base font-extrabold text-[var(--gmax-text)]"
                    >
                      {title}
                    </h3>
                    <div className="mt-1.5 text-xs leading-relaxed text-[var(--gmax-text-muted)] sm:text-[13px]">
                      {description}
                    </div>
                  </div>
                </div>

                <button
                  ref={cancelBtnRef}
                  type="button"
                  disabled={loading}
                  onClick={onCancel}
                  aria-label="Fechar confirmação"
                  className="shrink-0 rounded-xl p-1.5 text-[var(--gmax-text-muted)] transition-colors hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t pt-4">
                <button
                  ref={cancelBtnRef}
                  type="button"
                  disabled={loading}
                  onClick={onCancel}
                  className="min-h-[40px] rounded-xl border bg-[var(--gmax-bg)] px-4 py-2 text-xs font-bold text-[var(--gmax-text)] transition-colors hover:bg-[var(--gmax-surface-muted)] disabled:opacity-50"
                >
                  {cancelLabel}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void onConfirm()}
                  className={cn(
                    "inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold shadow-sm transition-colors disabled:opacity-60",
                    confirmBtnCls
                  )}
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{loading ? "Processando..." : confirmLabel}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
