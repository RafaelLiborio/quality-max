"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CloudCog,
  Columns3,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import {
  createBoardColumn,
  deleteBoardColumn,
  reorderBoardColumns,
  updateBoardColumn,
} from "@/lib/board-api";
import type { QaBoardCard, QaBoardColumn } from "@/lib/types";
import { cn } from "@/lib/utils";

const PALETTE_COLORS = [
  "#64748B",
  "#0052A5",
  "#6366F1",
  "#E11D48",
  "#059669",
  "#10B981",
  "#D97706",
  "#7C3AED",
  "#0D9488",
  "#0EA5E9",
  "#2563EB",
];

interface BoardColumnsConfigDrawerProps {
  open: boolean;
  columns: QaBoardColumn[];
  cards: QaBoardCard[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function BoardColumnsConfigDrawer({
  open,
  columns,
  cards,
  onClose,
  onUpdated,
}: BoardColumnsConfigDrawerProps) {
  const { notify } = useQa();
  const backdropMouseDownRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const [newTitle, setNewTitle] = useState("");
  const [newColor, setNewColor] = useState("#0052A5");
  const [newWip, setNewWip] = useState("");
  const [newIsDone, setNewIsDone] = useState(false);
  const [creatingCol, setCreatingCol] = useState(false);

  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColTitle, setEditColTitle] = useState("");
  const [editColColor, setEditColColor] = useState("#0052A5");
  const [editColWip, setEditColWip] = useState("");
  const [editColIsDone, setEditColIsDone] = useState(false);
  const [savingColId, setSavingColId] = useState<string | null>(null);

  const countCardsInCol = (colId: string) =>
    cards.filter((c) => c.column_id === colId).length;

  const handleCreateCol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      notify("Informe o nome da coluna.", "error");
      return;
    }
    setCreatingCol(true);
    try {
      await createBoardColumn({
        title: newTitle,
        color: newColor,
        wip_limit: newWip ? Math.max(1, Number(newWip)) : null,
        position: columns.length + 1,
        is_done: newIsDone,
      });
      setNewTitle("");
      setNewWip("");
      setNewIsDone(false);
      await onUpdated();
      notify("Coluna adicionada ao board!");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao criar coluna.",
        "error"
      );
    } finally {
      setCreatingCol(false);
    }
  };

  const startEditCol = (col: QaBoardColumn) => {
    setEditingColId(col.id);
    setEditColTitle(col.title);
    setEditColColor(col.color);
    setEditColWip(col.wip_limit ? String(col.wip_limit) : "");
    setEditColIsDone(col.is_done);
  };

  const handleSaveEditCol = async (colId: string) => {
    if (!editColTitle.trim()) return;
    setSavingColId(colId);
    try {
      await updateBoardColumn(colId, {
        title: editColTitle.trim(),
        color: editColColor,
        wip_limit: editColWip ? Math.max(1, Number(editColWip)) : null,
        is_done: editColIsDone,
      });
      setEditingColId(null);
      await onUpdated();
      notify("Coluna atualizada!");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar coluna.",
        "error"
      );
    } finally {
      setSavingColId(null);
    }
  };

  const handleMoveCol = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= columns.length) return;
    const copy = [...columns];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    try {
      await reorderBoardColumns(copy.map((c) => c.id));
      await onUpdated();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao reordenar colunas.",
        "error"
      );
    }
  };

  const handleDeleteCol = async (col: QaBoardColumn) => {
    if (columns.length <= 1) {
      notify("O board precisa ter pelo menos 1 coluna.", "error");
      return;
    }
    const fallback = columns.find((c) => c.id !== col.id);
    try {
      await deleteBoardColumn(col.id, fallback?.id);
      await onUpdated();
      notify(
        countCardsInCol(col.id) > 0 && fallback
          ? `Coluna excluída e cards movidos para "${fallback.title}".`
          : `Coluna "${col.title}" removida.`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover coluna.",
        "error"
      );
    }
  };

  return (
    <AnimatePresence>
      {open && (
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
          className="fixed inset-0 z-50 flex justify-end bg-black/45"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Configurar Colunas do Board"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-xl flex-col border-l bg-[var(--gmax-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                  <Columns3 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[var(--gmax-text)]">
                    Configurar Colunas do Board
                  </h2>
                  <p className="text-xs text-[var(--gmax-text-muted)]">
                    Adicione, reordene, edite cores e limites WIP das colunas do quadro Kanban.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar configuração de colunas"
                title="Fechar (Esc)"
                className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="qa-scroll flex-1 space-y-6 overflow-y-auto p-6">
              <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/75 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <p className="leading-relaxed">
                  Alterações ou exclusões feitas aqui afetam apenas o{" "}
                  <strong>Quality Max</strong> e nunca modificam ou apagam
                  colunas no Azure DevOps.
                </p>
              </div>

              <form
                onSubmit={handleCreateCol}
                className="space-y-4 rounded-2xl border bg-[var(--gmax-bg)]/60 p-4"
              >
                <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                  Adicionar Nova Coluna
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[var(--gmax-text)]">
                      Nome da Coluna *
                    </label>
                    <input
                      type="text"
                      required
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Ex: Em Homologação, Aguardando Deploy..."
                      className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--gmax-text)]">
                      Limite WIP
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newWip}
                      onChange={(e) => setNewWip(e.target.value)}
                      placeholder="Sem limite"
                      className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PALETTE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewColor(c)}
                        className={cn(
                          "h-6 w-6 rounded-full transition-transform",
                          newColor === c
                            ? "scale-110 ring-2 ring-[var(--gmax-text)] ring-offset-2 ring-offset-[var(--gmax-bg)]"
                            : "opacity-80 hover:opacity-100"
                        )}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setNewIsDone((v) => !v)}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--gmax-text)]"
                  >
                    <span
                      className={cn(
                        "relative inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors",
                        newIsDone ? "bg-emerald-500" : "bg-[var(--gmax-border)]"
                      )}
                    >
                      <motion.span
                        layout
                        className={cn(
                          "h-4 w-4 rounded-full bg-white shadow-2xs",
                          newIsDone ? "ml-auto" : "mr-auto"
                        )}
                      />
                    </span>
                    <span>Coluna de concluído</span>
                  </button>
                </div>

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="submit"
                  disabled={creatingCol}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {creatingCol ? "Criando..." : "Adicionar Coluna"}
                  </span>
                </motion.button>
              </form>

              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                  Colunas Atuais ({columns.length})
                </h3>

                {columns.map((col, idx) => {
                  const isEditing = editingColId === col.id;
                  const cardCount = countCardsInCol(col.id);
                  return (
                    <div
                      key={col.id}
                      className="rounded-2xl border bg-[var(--gmax-bg)]/50 p-4"
                    >
                      {isEditing ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            <input
                              type="text"
                              value={editColTitle}
                              onChange={(e) => setEditColTitle(e.target.value)}
                              className="min-h-[38px] rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-sm font-semibold sm:col-span-2 focus:border-[var(--gmax-blue)] focus:outline-none"
                            />
                            <input
                              type="number"
                              min={1}
                              value={editColWip}
                              onChange={(e) => setEditColWip(e.target.value)}
                              placeholder="WIP"
                              className="min-h-[38px] rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {PALETTE_COLORS.map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => setEditColColor(c)}
                                  aria-label={`Cor ${c}`}
                                  className={cn(
                                    "h-5 w-5 rounded-full",
                                    editColColor === c &&
                                      "ring-2 ring-[var(--gmax-text)] ring-offset-2 ring-offset-[var(--gmax-bg)]"
                                  )}
                                  style={{ backgroundColor: c }}
                                />
                              ))}
                            </div>

                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                              <input
                                type="checkbox"
                                checked={editColIsDone}
                                onChange={(e) =>
                                  setEditColIsDone(e.target.checked)
                                }
                                className="accent-emerald-500"
                              />
                              <span>Concluído</span>
                            </label>
                          </div>

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingColId(null)}
                              className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={savingColId === col.id}
                              onClick={() => handleSaveEditCol(col.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[var(--gmax-blue)] px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Salvar</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="h-4 w-4 shrink-0 rounded-full"
                              style={{ backgroundColor: col.color }}
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-bold text-[var(--gmax-text)]">
                                  {col.title}
                                </span>
                                {col.azure_column_id && (
                                  <span
                                    title={`Vinculada à coluna "${col.azure_column_name || col.title}" do Azure DevOps`}
                                    className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/70 dark:text-sky-300"
                                  >
                                    <CloudCog className="h-3 w-3" />
                                    <span>Azure DevOps</span>
                                  </span>
                                )}
                                {col.is_done && (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                    Finalizado
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-[var(--gmax-text-muted)]">
                                {cardCount} card(s)
                                {col.wip_limit
                                  ? ` • Limite WIP: ${col.wip_limit}`
                                  : " • Sem limite WIP"}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveCol(idx, -1)}
                              aria-label={`Mover ${col.title} para cima`}
                              title="Mover para cima"
                              className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] disabled:opacity-30"
                            >
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === columns.length - 1}
                              onClick={() => handleMoveCol(idx, 1)}
                              aria-label={`Mover ${col.title} para baixo`}
                              title="Mover para baixo"
                              className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] disabled:opacity-30"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditCol(col)}
                              aria-label={`Editar coluna ${col.title}`}
                              title="Editar coluna"
                              className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-blue)]"
                            >
                              <Save className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCol(col)}
                              aria-label={`Excluir coluna ${col.title}`}
                              title="Excluir coluna"
                              className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end border-t bg-[var(--gmax-bg)]/50 px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border bg-[var(--gmax-surface)] px-4 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
              >
                Fechar
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
