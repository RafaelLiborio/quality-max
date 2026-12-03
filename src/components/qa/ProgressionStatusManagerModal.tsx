"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import {
  createProgressionStatus,
  deleteProgressionStatus,
  reorderProgressionStatuses,
  updateProgressionStatus,
} from "@/lib/qa-api";
import type { QaProgressionStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_COLOR_PALETTE = [
  "#64748B",
  "#0052A5",
  "#2563EB",
  "#0EA5E9",
  "#059669",
  "#10B981",
  "#D97706",
  "#EA580C",
  "#E11D48",
  "#7C3AED",
];

interface ProgressionStatusManagerModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProgressionStatusManagerModal({
  open,
  onClose,
}: ProgressionStatusManagerModalProps) {
  const {
    progressionStatuses,
    allScreens,
    getScreenProgressionStatus,
    refreshAll,
    notify,
  } = useQa();

  // Create form state
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newColor, setNewColor] = useState("#0052A5");
  const [newIsReady, setNewIsReady] = useState(false);
  const [newIsDefault, setNewIsDefault] = useState(false);
  const [creating, setCreating] = useState(false);

  // Edit row state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editColor, setEditColor] = useState("#0052A5");
  const [editIsReady, setEditIsReady] = useState(false);
  const [editIsDefault, setEditIsDefault] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const countsByStatusId = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of allScreens) {
      const st = getScreenProgressionStatus(s.screenKey);
      if (st) {
        map.set(st.id, (map.get(st.id) ?? 0) + 1);
      }
    }
    return map;
  }, [allScreens, getScreenProgressionStatus]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      notify("Informe o nome do status de progressão.", "error");
      return;
    }
    setCreating(true);
    try {
      const nextPos =
        progressionStatuses.reduce(
          (max, item) => Math.max(max, item.position),
          0
        ) + 1;
      await createProgressionStatus({
        name: newName.trim(),
        description: newDescription.trim(),
        color: newColor,
        is_ready: newIsReady,
        is_default: newIsDefault,
        position: nextPos,
      });
      await refreshAll();
      setNewName("");
      setNewDescription("");
      setNewIsReady(false);
      setNewIsDefault(false);
      notify(`Status "${newName.trim()}" criado e adicionado ao Dashboard!`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao criar status.",
        "error"
      );
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (st: QaProgressionStatus) => {
    setEditingId(st.id);
    setEditName(st.name);
    setEditDescription(st.description ?? "");
    setEditColor(st.color || "#0052A5");
    setEditIsReady(st.is_ready);
    setEditIsDefault(st.is_default);
  };

  const handleSaveEdit = async (id: string) => {
    if (!editName.trim()) {
      notify("O nome do status não pode ficar vazio.", "error");
      return;
    }
    setSavingId(id);
    try {
      await updateProgressionStatus(id, {
        name: editName.trim(),
        description: editDescription.trim(),
        color: editColor,
        is_ready: editIsReady,
        is_default: editIsDefault,
      });
      await refreshAll();
      setEditingId(null);
      notify("Status de progressão atualizado!");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar status.",
        "error"
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleMove = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= progressionStatuses.length) return;
    const next = [...progressionStatuses];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    try {
      await reorderProgressionStatuses(next.map((s) => s.id));
      await refreshAll();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao reordenar status.",
        "error"
      );
    }
  };

  const handleDelete = async (st: QaProgressionStatus) => {
    const count = countsByStatusId.get(st.id) ?? 0;
    const msg =
      count > 0
        ? `Excluir o status "${st.name}"? Há ${count} tela(s) atualmente nele — elas passarão para o status padrão ou "Sem status".`
        : `Excluir o status "${st.name}"?`;
    if (!window.confirm(msg)) return;
    setDeletingId(st.id);
    try {
      await deleteProgressionStatus(st.id);
      await refreshAll();
      if (editingId === st.id) setEditingId(null);
      notify(`Status "${st.name}" removido.`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao excluir status.",
        "error"
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                  <SlidersHorizontal className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[var(--gmax-text)] sm:text-lg">
                    Status de Progressão das Telas
                  </h2>
                  <p className="text-xs text-[var(--gmax-text-muted)]">
                    Cada status criado gera automaticamente um card no Dashboard principal e permite acompanhar se as telas estão prontas.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-2 text-[var(--gmax-text-muted)] transition-colors hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                title="Fechar (Esc)"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {/* Create new status */}
              <form
                onSubmit={handleCreate}
                className="rounded-2xl border bg-[var(--gmax-bg)]/70 p-4 sm:p-5"
              >
                <div className="mb-3 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[var(--gmax-blue)]" />
                  <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                    Criar Novo Status de Progressão
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--gmax-text)]">
                      Nome do Status *
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Ex: Em Homologação, Aguardando Deploy..."
                      className="w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-sm text-[var(--gmax-text)] outline-none transition-colors hover:border-[var(--gmax-blue)]/60 focus:border-[var(--gmax-blue)] focus:ring-2 focus:ring-[var(--gmax-blue)]/15"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--gmax-text)]">
                      Descrição (opcional)
                    </label>
                    <input
                      type="text"
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                      placeholder="Resumo rápido do estágio..."
                      className="w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-sm text-[var(--gmax-text)] outline-none transition-colors hover:border-[var(--gmax-blue)]/60 focus:border-[var(--gmax-blue)] focus:ring-2 focus:ring-[var(--gmax-blue)]/15"
                    />
                  </div>
                </div>

                {/* Color & Flags */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[var(--gmax-text)]">
                      Cor do Card &amp; Indicador
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {STATUS_COLOR_PALETTE.map((hex) => {
                        const selected =
                          newColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setNewColor(hex)}
                            className={cn(
                              "flex h-6 w-6 items-center justify-center rounded-full border-2 transition-transform hover:scale-110",
                              selected
                                ? "border-[var(--gmax-text)] ring-2 ring-[var(--gmax-blue)]/30"
                                : "border-white dark:border-slate-900"
                            )}
                            style={{ backgroundColor: hex }}
                            title={hex}
                          >
                            {selected && (
                              <Check className="h-3.5 w-3.5 text-white drop-shadow" />
                            )}
                          </button>
                        );
                      })}
                      <label
                        className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-text)]"
                        title="Escolher cor personalizada"
                      >
                        <input
                          type="color"
                          value={newColor}
                          onChange={(e) => setNewColor(e.target.value)}
                          className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                        />
                        <span>Outra</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs font-semibold text-[var(--gmax-text)] transition-colors hover:border-emerald-400">
                      <input
                        type="checkbox"
                        checked={newIsReady}
                        onChange={(e) => setNewIsReady(e.target.checked)}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span>Conta como tela pronta</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs font-semibold text-[var(--gmax-text)] transition-colors hover:border-[var(--gmax-blue)]">
                      <input
                        type="checkbox"
                        checked={newIsDefault}
                        onChange={(e) => setNewIsDefault(e.target.checked)}
                        className="h-4 w-4 accent-[var(--gmax-blue)]"
                      />
                      <span>Status padrão inicial</span>
                    </label>
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {creating
                        ? "Criando..."
                        : "Criar Status de Progressão"}
                    </span>
                  </motion.button>
                </div>
              </form>

              {/* Existing list */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                    Status Cadastrados ({progressionStatuses.length})
                  </h3>
                  <span className="text-xs text-[var(--gmax-text-muted)]">
                    A ordem abaixo define a ordem dos cards no Dashboard
                  </span>
                </div>

                <div className="space-y-2.5">
                  {progressionStatuses.map((st, idx) => {
                    const count = countsByStatusId.get(st.id) ?? 0;
                    const isEditing = editingId === st.id;

                    if (isEditing) {
                      return (
                        <div
                          key={st.id}
                          className="rounded-2xl border-2 border-[var(--gmax-blue)]/60 bg-[var(--gmax-bg)]/80 p-4"
                        >
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Nome do status"
                              className="rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-sm font-semibold text-[var(--gmax-text)] outline-none focus:border-[var(--gmax-blue)]"
                            />
                            <input
                              type="text"
                              value={editDescription}
                              onChange={(e) =>
                                setEditDescription(e.target.value)
                              }
                              placeholder="Descrição (opcional)"
                              className="rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-sm text-[var(--gmax-text)] outline-none focus:border-[var(--gmax-blue)]"
                            />
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {STATUS_COLOR_PALETTE.map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => setEditColor(hex)}
                                  className={cn(
                                    "h-5 w-5 rounded-full border-2 transition-transform hover:scale-110",
                                    editColor.toLowerCase() ===
                                      hex.toLowerCase()
                                      ? "border-[var(--gmax-text)] ring-2 ring-[var(--gmax-blue)]/30"
                                      : "border-white dark:border-slate-900"
                                  )}
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                              <input
                                type="color"
                                value={editColor}
                                onChange={(e) => setEditColor(e.target.value)}
                                className="ml-1 h-6 w-6 cursor-pointer rounded border bg-transparent p-0"
                              />
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--gmax-text)]">
                                <input
                                  type="checkbox"
                                  checked={editIsReady}
                                  onChange={(e) =>
                                    setEditIsReady(e.target.checked)
                                  }
                                  className="h-4 w-4 accent-emerald-600"
                                />
                                <span>Tela pronta</span>
                              </label>
                              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--gmax-text)]">
                                <input
                                  type="checkbox"
                                  checked={editIsDefault}
                                  onChange={(e) =>
                                    setEditIsDefault(e.target.checked)
                                  }
                                  className="h-4 w-4 accent-[var(--gmax-blue)]"
                                />
                                <span>Padrão</span>
                              </label>
                            </div>
                          </div>

                          <div className="mt-3 flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--gmax-text-muted)] transition-colors hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={savingId === st.id}
                              onClick={() => void handleSaveEdit(st.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
                            >
                              <Save className="h-3.5 w-3.5" />
                              <span>
                                {savingId === st.id
                                  ? "Salvando..."
                                  : "Salvar Alterações"}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={st.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[var(--gmax-surface)] px-4 py-3 transition-colors hover:border-[var(--gmax-blue)]/50 hover:bg-[var(--gmax-bg)]/40"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white shadow-2xs dark:ring-slate-900"
                            style={{ backgroundColor: st.color }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[var(--gmax-text)]">
                                {st.name}
                              </span>
                              <span className="rounded-full bg-[var(--gmax-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                                {count} tela(s)
                              </span>
                              {st.is_ready && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Pronta
                                </span>
                              )}
                              {st.is_default && (
                                <span className="rounded-full border bg-[var(--gmax-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                                  Padrão
                                </span>
                              )}
                            </div>
                            {st.description && (
                              <p className="mt-0.5 truncate text-xs text-[var(--gmax-text-muted)]">
                                {st.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleMove(idx, -1)}
                            className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] transition-colors hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] disabled:opacity-35"
                            title="Mover para cima"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === progressionStatuses.length - 1}
                            onClick={() => void handleMove(idx, 1)}
                            className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] transition-colors hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] disabled:opacity-35"
                            title="Mover para baixo"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(st)}
                            className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] transition-colors hover:bg-[var(--gmax-blue-soft)] hover:text-[var(--gmax-blue)]"
                            title="Editar status"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === st.id}
                            onClick={() => void handleDelete(st)}
                            className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60"
                            title="Excluir status"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
