"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns3,
  Plus,
  Rows3,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import {
  createBoardColumn,
  createBoardLane,
  deleteBoardColumn,
  deleteBoardLane,
  reorderBoardColumns,
  reorderBoardLanes,
  updateBoardColumn,
  updateBoardLane,
} from "@/lib/board-api";
import type { QaBoardCard, QaBoardColumn, QaBoardLane } from "@/lib/types";
import { cn } from "@/lib/utils";

const PALETTE_COLORS = [
  "#64748B",
  "#0052A5",
  "#E11D48",
  "#059669",
  "#D97706",
  "#7C3AED",
  "#0D9488",
  "#2563EB",
];

interface BoardColumnsConfigDrawerProps {
  open: boolean;
  columns: QaBoardColumn[];
  lanes: QaBoardLane[];
  cards: QaBoardCard[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function BoardColumnsConfigDrawer({
  open,
  columns,
  lanes,
  cards,
  onClose,
  onUpdated,
}: BoardColumnsConfigDrawerProps) {
  const { notify } = useQa();
  const [activeTab, setActiveTab] = useState<"columns" | "lanes">("columns");

  // Colunas state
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

  // Linhas de status state
  const [newLaneTitle, setNewLaneTitle] = useState("");
  const [newLaneColor, setNewLaneColor] = useState("#0052A5");
  const [creatingLane, setCreatingLane] = useState(false);

  const [editingLaneId, setEditingLaneId] = useState<string | null>(null);
  const [editLaneTitle, setEditLaneTitle] = useState("");
  const [editLaneColor, setEditLaneColor] = useState("#0052A5");
  const [savingLaneId, setSavingLaneId] = useState<string | null>(null);

  const countCardsInCol = (colId: string) =>
    cards.filter((c) => c.column_id === colId).length;

  const countCardsInLane = (laneId: string) =>
    cards.filter((c) => c.lane_id === laneId).length;

  // Handlers Colunas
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

  // Handlers Linhas de Status
  const handleCreateLane = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLaneTitle.trim()) {
      notify("Informe o nome da linha de status.", "error");
      return;
    }
    setCreatingLane(true);
    try {
      await createBoardLane({
        title: newLaneTitle,
        color: newLaneColor,
        position: lanes.length + 1,
      });
      setNewLaneTitle("");
      await onUpdated();
      notify("Linha de status adicionada!");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao criar linha.",
        "error"
      );
    } finally {
      setCreatingLane(false);
    }
  };

  const startEditLane = (lane: QaBoardLane) => {
    setEditingLaneId(lane.id);
    setEditLaneTitle(lane.title);
    setEditLaneColor(lane.color);
  };

  const handleSaveEditLane = async (laneId: string) => {
    if (!editLaneTitle.trim()) return;
    setSavingLaneId(laneId);
    try {
      await updateBoardLane(laneId, {
        title: editLaneTitle.trim(),
        color: editLaneColor,
      });
      setEditingLaneId(null);
      await onUpdated();
      notify("Linha de status atualizada!");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar linha.",
        "error"
      );
    } finally {
      setSavingLaneId(null);
    }
  };

  const handleMoveLane = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= lanes.length) return;
    const copy = [...lanes];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    try {
      await reorderBoardLanes(copy.map((l) => l.id));
      await onUpdated();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao reordenar linhas.",
        "error"
      );
    }
  };

  const handleDeleteLane = async (lane: QaBoardLane) => {
    if (lanes.length <= 1) {
      notify("O board precisa ter pelo menos 1 linha de status.", "error");
      return;
    }
    const fallback = lanes.find((l) => l.id !== lane.id);
    try {
      await deleteBoardLane(lane.id, fallback?.id);
      await onUpdated();
      notify(
        countCardsInLane(lane.id) > 0 && fallback
          ? `Linha excluída e cards movidos para "${fallback.title}".`
          : `Linha "${lane.title}" removida.`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover linha.",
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
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
        >
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-xl flex-col border-l bg-[var(--gmax-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                  {activeTab === "columns" ? (
                    <Columns3 className="h-5 w-5" />
                  ) : (
                    <Rows3 className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[var(--gmax-text)]">
                    Configurar Board (Colunas & Linhas)
                  </h2>
                  <p className="text-xs text-[var(--gmax-text-muted)]">
                    Personalize as colunas do fluxo e as linhas de status (A Desenvolver, Em Teste, Reprovado, Aprovado).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Abas animadas */}
            <div className="border-b bg-[var(--gmax-bg)]/50 px-6 py-2.5">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border bg-[var(--gmax-surface)] p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("columns")}
                  className={cn(
                    "relative flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors",
                    activeTab === "columns"
                      ? "text-white"
                      : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                  )}
                >
                  {activeTab === "columns" && (
                    <motion.span
                      layoutId="config-board-tab-pill"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 30,
                      }}
                      className="absolute inset-0 rounded-lg bg-[var(--gmax-blue)]"
                    />
                  )}
                  <Columns3 className="relative z-10 h-4 w-4" />
                  <span className="relative z-10">
                    Colunas ({columns.length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("lanes")}
                  className={cn(
                    "relative flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors",
                    activeTab === "lanes"
                      ? "text-white"
                      : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                  )}
                >
                  {activeTab === "lanes" && (
                    <motion.span
                      layoutId="config-board-tab-pill"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 30,
                      }}
                      className="absolute inset-0 rounded-lg bg-[var(--gmax-blue)]"
                    />
                  )}
                  <Rows3 className="relative z-10 h-4 w-4" />
                  <span className="relative z-10">
                    Linhas de Status ({lanes.length})
                  </span>
                </button>
              </div>
            </div>

            <div className="qa-scroll flex-1 overflow-y-auto p-6">
              <AnimatePresence mode="wait">
                {activeTab === "columns" ? (
                  <motion.div
                    key="tab-columns"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-6"
                  >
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
                        <div className="flex items-center gap-1.5">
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
                              newIsDone
                                ? "bg-emerald-500"
                                : "bg-[var(--gmax-border)]"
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
                          <motion.div
                            layout
                            key={col.id}
                            className="rounded-2xl border bg-[var(--gmax-bg)]/50 p-4"
                          >
                            {isEditing ? (
                              <div className="space-y-3">
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                  <input
                                    type="text"
                                    value={editColTitle}
                                    onChange={(e) =>
                                      setEditColTitle(e.target.value)
                                    }
                                    className="min-h-[38px] rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-sm font-semibold sm:col-span-2 focus:border-[var(--gmax-blue)] focus:outline-none"
                                  />
                                  <input
                                    type="number"
                                    min={1}
                                    value={editColWip}
                                    onChange={(e) =>
                                      setEditColWip(e.target.value)
                                    }
                                    placeholder="WIP"
                                    className="min-h-[38px] rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                                  />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    {PALETTE_COLORS.map((c) => (
                                      <button
                                        key={c}
                                        type="button"
                                        onClick={() => setEditColColor(c)}
                                        className={cn(
                                          "h-5 w-5 rounded-full",
                                          editColColor === c &&
                                            "ring-2 ring-[var(--gmax-text)] ring-offset-2"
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
                                    <div className="flex items-center gap-2">
                                      <span className="truncate text-sm font-bold text-[var(--gmax-text)]">
                                        {col.title}
                                      </span>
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
                                    title="Mover para cima"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] disabled:opacity-30"
                                  >
                                    <ArrowUp className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === columns.length - 1}
                                    onClick={() => handleMoveCol(idx, 1)}
                                    title="Mover para baixo"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] disabled:opacity-30"
                                  >
                                    <ArrowDown className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startEditCol(col)}
                                    title="Editar coluna"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-blue)]"
                                  >
                                    <Save className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCol(col)}
                                    title="Excluir coluna"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </motion.div>
                        );
                      })}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="tab-lanes"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-6"
                  >
                    <form
                      onSubmit={handleCreateLane}
                      className="space-y-4 rounded-2xl border bg-[var(--gmax-bg)]/60 p-4"
                    >
                      <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                        Adicionar Linha de Status (Swimlane)
                      </h3>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--gmax-text)]">
                          Nome da Linha de Status *
                        </label>
                        <input
                          type="text"
                          required
                          value={newLaneTitle}
                          onChange={(e) => setNewLaneTitle(e.target.value)}
                          placeholder="Ex: Bloqueado, Em Revisão, Aguardando Cliente..."
                          className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-[var(--gmax-text-muted)]">
                          Cor da faixa:
                        </span>
                        <div className="flex items-center gap-1.5">
                          {PALETTE_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setNewLaneColor(c)}
                              className={cn(
                                "h-6 w-6 rounded-full transition-transform",
                                newLaneColor === c
                                  ? "scale-110 ring-2 ring-[var(--gmax-text)] ring-offset-2 ring-offset-[var(--gmax-bg)]"
                                  : "opacity-80 hover:opacity-100"
                              )}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>

                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        type="submit"
                        disabled={creatingLane}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
                      >
                        <Plus className="h-4 w-4" />
                        <span>
                          {creatingLane ? "Criando..." : "Adicionar Linha de Status"}
                        </span>
                      </motion.button>
                    </form>

                    <div className="space-y-2.5">
                      <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                        Linhas de Status Atuais ({lanes.length})
                      </h3>

                      {lanes.map((lane, idx) => {
                        const isEditing = editingLaneId === lane.id;
                        const cardCount = countCardsInLane(lane.id);
                        return (
                          <motion.div
                            layout
                            key={lane.id}
                            className="rounded-2xl border bg-[var(--gmax-bg)]/50 p-4"
                          >
                            {isEditing ? (
                              <div className="space-y-3">
                                <input
                                  type="text"
                                  value={editLaneTitle}
                                  onChange={(e) =>
                                    setEditLaneTitle(e.target.value)
                                  }
                                  className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-sm font-semibold focus:border-[var(--gmax-blue)] focus:outline-none"
                                />
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    {PALETTE_COLORS.map((c) => (
                                      <button
                                        key={c}
                                        type="button"
                                        onClick={() => setEditLaneColor(c)}
                                        className={cn(
                                          "h-5 w-5 rounded-full",
                                          editLaneColor === c &&
                                            "ring-2 ring-[var(--gmax-text)] ring-offset-2"
                                        )}
                                        style={{ backgroundColor: c }}
                                      />
                                    ))}
                                  </div>

                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingLaneId(null)}
                                      className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingLaneId === lane.id}
                                      onClick={() =>
                                        handleSaveEditLane(lane.id)
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--gmax-blue)] px-3 py-1.5 text-xs font-semibold text-white"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      <span>Salvar</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-3">
                                  <span
                                    className="h-4 w-4 shrink-0 rounded-full"
                                    style={{ backgroundColor: lane.color }}
                                  />
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-bold text-[var(--gmax-text)]">
                                      {lane.title}
                                    </div>
                                    <div className="text-xs text-[var(--gmax-text-muted)]">
                                      {cardCount} card(s) nesta linha
                                    </div>
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => handleMoveLane(idx, -1)}
                                    title="Mover para cima"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] disabled:opacity-30"
                                  >
                                    <ArrowUp className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === lanes.length - 1}
                                    onClick={() => handleMoveLane(idx, 1)}
                                    title="Mover para baixo"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] disabled:opacity-30"
                                  >
                                    <ArrowDown className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startEditLane(lane)}
                                    title="Editar linha"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-blue)]"
                                  >
                                    <Save className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLane(lane)}
                                    title="Excluir linha"
                                    className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </motion.div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
