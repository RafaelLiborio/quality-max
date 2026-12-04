"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, Clock, RotateCcw, Save, Sparkles, X } from "lucide-react";
import { CustomDateTimePicker } from "@/components/ui/CustomDateTimePicker";
import { useQa } from "@/context/QaContext";
import { updateRetentionSettings } from "@/lib/qa-api";
import type { BoardResetMode } from "@/lib/retention";
import { cn, formatDateTimeBr } from "@/lib/utils";

interface RetentionConfigModalProps {
  open: boolean;
  onClose: () => void;
}

function toLocalDateTimeInput(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function fromLocalDateTimeInput(val: string): string | null {
  if (!val) return null;
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function RetentionConfigModal({
  open,
  onClose,
}: RetentionConfigModalProps) {
  if (!open) return null;
  return <RetentionConfigModalInner onClose={onClose} />;
}

function RetentionConfigModalInner({ onClose }: { onClose: () => void }) {
  const { retentionSettings, setRetentionSettingsLocal, notify } = useQa();

  const [screenDays, setScreenDays] = useState<number>(
    retentionSettings.screen_retention_days
  );
  const [screenCutoff, setScreenCutoff] = useState<string>(
    retentionSettings.screen_cutoff_at
      ? toLocalDateTimeInput(retentionSettings.screen_cutoff_at)
      : ""
  );

  const [boardMode, setBoardMode] = useState<BoardResetMode>(
    retentionSettings.board_reset_mode
  );
  const [boardDays, setBoardDays] = useState<number>(
    retentionSettings.board_retention_days
  );
  const [boardCutoff, setBoardCutoff] = useState<string>(
    retentionSettings.board_cutoff_at
      ? toLocalDateTimeInput(retentionSettings.board_cutoff_at)
      : ""
  );
  const [saving, setSaving] = useState(false);
  const backdropMouseDownRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await updateRetentionSettings({
        screen_retention_days: Math.max(0, Math.floor(screenDays || 0)),
        screen_cutoff_at: fromLocalDateTimeInput(screenCutoff),
        board_retention_days: Math.max(0, Math.floor(boardDays || 0)),
        board_reset_mode: boardMode,
        board_cutoff_at: fromLocalDateTimeInput(boardCutoff),
      });
      setRetentionSettingsLocal(saved);
      notify("Configurações de prazos e histórico atualizadas!");
      onClose();
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "Erro ao salvar configurações de data.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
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
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 10 }}
          transition={{ duration: 0.14 }}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                <CalendarClock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[var(--gmax-text)] sm:text-lg">
                  Configurar Prazos &amp; Limpeza Automática
                </h2>
                <p className="text-xs text-[var(--gmax-text-muted)]">
                  Defina por quanto tempo os registros ficam visíveis nas telas e no quadro ativo antes de irem para o Histórico Geral.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
              title="Fechar (Esc)"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSave} className="flex-1 space-y-5 overflow-y-auto p-6">
            {/* Seção 1: Telas */}
            <div className="rounded-2xl border bg-[var(--gmax-bg)]/60 p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                  1. Status de Verificação &amp; Alterações nas Telas (/tela)
                </h3>
              </div>
              <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
                Após esse prazo, o status de alteração e observações somem da tela (mantendo a Progressão da Tela) e continuam salvos no Histórico Geral.
              </p>

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold text-[var(--gmax-text)]">
                  Manter na tela por:
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={screenDays}
                    onChange={(e) => setScreenDays(Number(e.target.value))}
                    className="w-20 rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-sm font-bold text-[var(--gmax-text)] outline-none focus:border-[var(--gmax-blue)]"
                  />
                  <span className="text-xs font-medium text-[var(--gmax-text-muted)]">
                    dia(s)
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "1 dia (padrão)", val: 1 },
                    { label: "2 dias", val: 2 },
                    { label: "3 dias", val: 3 },
                    { label: "7 dias", val: 7 },
                    { label: "Nunca (0)", val: 0 },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => setScreenDays(p.val)}
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                        screenDays === p.val
                          ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                          : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/60 hover:text-[var(--gmax-text)]"
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Corte manual de data para telas */}
              <div className="mt-4 border-t pt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--gmax-text)]">
                    Data de corte manual (opcional)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setScreenCutoff(toLocalDateTimeInput())}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Arquivar anteriores a agora</span>
                    </button>
                    {screenCutoff && (
                      <button
                        type="button"
                        onClick={() => setScreenCutoff("")}
                        className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--gmax-text-muted)] hover:text-rose-600"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Limpar corte</span>
                      </button>
                    )}
                  </div>
                </div>
                {screenCutoff ? (
                  <div className="mt-2 max-w-xs">
                    <CustomDateTimePicker
                      value={screenCutoff}
                      onChange={setScreenCutoff}
                    />
                    <p className="mt-1 text-[11px] text-[var(--gmax-text-muted)]">
                      Registros anteriores a {formatDateTimeBr(fromLocalDateTimeInput(screenCutoff))} ficam arquivados.
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] text-[var(--gmax-text-muted)]">
                    Sem corte manual definido — usando apenas a regra de {screenDays > 0 ? `${screenDays} dia(s)` : "sem limite"}.
                  </p>
                )}
              </div>
            </div>

            {/* Seção 2: Boards */}
            <div className="rounded-2xl border bg-[var(--gmax-bg)]/60 p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[var(--gmax-blue)]" />
                <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                  2. Limpeza Semanal do Quadro Kanban (/boards)
                </h3>
              </div>
              <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
                Cards criados antes desse período saem automaticamente do quadro ativo (deixando o Board limpo para a semana atual) e ficam disponíveis no Histórico Geral.
              </p>

              <div className="mt-3.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setBoardMode("rolling_days")}
                  className={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors",
                    boardMode === "rolling_days"
                      ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                      : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/60"
                  )}
                >
                  Por dias corridos
                </button>
                <button
                  type="button"
                  onClick={() => setBoardMode("calendar_week")}
                  className={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors",
                    boardMode === "calendar_week"
                      ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                      : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/60"
                  )}
                >
                  Semana calendário (limpa toda segunda-feira)
                </button>
              </div>

              {boardMode === "rolling_days" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="text-xs font-semibold text-[var(--gmax-text)]">
                    Manter no quadro por:
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={boardDays}
                      onChange={(e) => setBoardDays(Number(e.target.value))}
                      className="w-20 rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-sm font-bold text-[var(--gmax-text)] outline-none focus:border-[var(--gmax-blue)]"
                    />
                    <span className="text-xs font-medium text-[var(--gmax-text-muted)]">
                      dia(s)
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: "7 dias (1 semana)", val: 7 },
                      { label: "14 dias", val: 14 },
                      { label: "30 dias", val: 30 },
                      { label: "Nunca (0)", val: 0 },
                    ].map((p) => (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => setBoardDays(p.val)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                          boardDays === p.val
                            ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                            : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/60 hover:text-[var(--gmax-text)]"
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Corte manual para Board */}
              <div className="mt-4 border-t pt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--gmax-text)]">
                    Data de corte manual do quadro (opcional)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBoardCutoff(toLocalDateTimeInput())}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Limpar quadro anterior a agora</span>
                    </button>
                    {boardCutoff && (
                      <button
                        type="button"
                        onClick={() => setBoardCutoff("")}
                        className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--gmax-text-muted)] hover:text-rose-600"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Limpar corte</span>
                      </button>
                    )}
                  </div>
                </div>
                {boardCutoff ? (
                  <div className="mt-2 max-w-xs">
                    <CustomDateTimePicker
                      value={boardCutoff}
                      onChange={setBoardCutoff}
                    />
                    <p className="mt-1 text-[11px] text-[var(--gmax-text-muted)]">
                      Cards anteriores a {formatDateTimeBr(fromLocalDateTimeInput(boardCutoff))} saem do quadro ativo.
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] text-[var(--gmax-text-muted)]">
                    Sem corte manual definido para o Board.
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border bg-[var(--gmax-surface)] px-4 py-2 text-sm font-semibold text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? "Salvando..." : "Salvar Configurações"}</span>
              </button>
            </div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
