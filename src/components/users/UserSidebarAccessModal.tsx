"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Layers, Loader2, Save, X } from "lucide-react";
import { useQa } from "@/context/QaContext";
import { buildMergedNavigation } from "@/data/erp-navigation";
import type { QaUserListItem, QaUserPublic } from "@/lib/types";
import { UserSidebarAccessSelector } from "./UserSidebarAccessSelector";

interface UserSidebarAccessModalProps {
  open: boolean;
  user: QaUserListItem | null;
  onClose: () => void;
  onSaved: (updated: QaUserPublic) => void;
}

export function UserSidebarAccessModal({
  open,
  user,
  onClose,
  onSaved,
}: UserSidebarAccessModalProps) {
  const { allSystemRailModules, notify } = useQa();
  const backdropMouseDownRef = useRef(false);

  const fallbackNav = useMemo(() => buildMergedNavigation([]), []);
  const catalogModules =
    allSystemRailModules.length > 0
      ? allSystemRailModules
      : fallbackNav.railModules;

  const [allowedModules, setAllowedModules] = useState<string[] | null>(null);
  const [allowedScreens, setAllowedScreens] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && user) {
      setAllowedModules(user.allowed_modules ?? null);
      setAllowedScreens(user.allowed_screens ?? null);
      setError(null);
      setSaving(false);
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  const handleSave = async () => {
    if (!user || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowed_modules: allowedModules,
          allowed_screens: allowedScreens,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        user?: QaUserPublic;
        error?: string;
      };
      if (!res.ok || !data?.ok || !data.user) {
        throw new Error(data?.error || "Erro ao salvar módulos contratados.");
      }
      notify(`Módulos da sidebar atualizados para ${user.full_name}!`);
      onSaved(data.user);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao atualizar permissões da sidebar."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && user && (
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
              !saving
            ) {
              onClose();
            }
            backdropMouseDownRef.current = false;
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b bg-[var(--gmax-bg)]/50 px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                  <Layers className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-extrabold text-[var(--gmax-text)]">
                    Contratar módulos e telas — {user.full_name}
                  </h2>
                  <p className="truncate text-xs text-[var(--gmax-text-muted)]">
                    Defina quais módulos e telas aparecerão na barra lateral deste usuário.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="qa-scroll flex-1 overflow-y-auto p-5 sm:p-6">
              <UserSidebarAccessSelector
                railModules={catalogModules}
                allowedModules={allowedModules}
                allowedScreens={allowedScreens}
                onChange={({ allowedModules: nextMod, allowedScreens: nextScr }) => {
                  setAllowedModules(nextMod);
                  setAllowedScreens(nextScr);
                }}
                maxHeightClass="max-h-[420px]"
              />

              {error && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t bg-[var(--gmax-bg)]/60 px-5 py-4 sm:px-6">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-xl border bg-[var(--gmax-surface)] px-4 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>{saving ? "Salvando..." : "Salvar contrato"}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
