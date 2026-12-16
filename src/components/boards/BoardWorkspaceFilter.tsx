"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  Eye,
  LayoutGrid,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { QaBoardColumn } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface BoardWorkspacePreset {
  id: string;
  name: string;
  columnIds: string[];
}

const WORKSPACES_STORAGE_KEY = "qualitymax_board_workspaces_v1";
const ACTIVE_WORKSPACE_STORAGE_KEY = "qualitymax_board_active_workspace_v1";
const ACTIVE_VISIBLE_COLS_STORAGE_KEY = "qualitymax_board_visible_columns_v1";

interface BoardWorkspaceFilterProps {
  columns: QaBoardColumn[];
  cardCountByColId: Map<string, number>;
  visibleColumnIds: string[] | null;
  onChangeVisibleColumnIds: (nextIds: string[] | null) => void;
}

function normalizeText(v: string): string {
  return (v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function useBoardWorkspaceState(columns: QaBoardColumn[]) {
  const [visibleColumnIds, setVisibleColumnIdsState] = useState<string[] | null>(
    null
  );
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(ACTIVE_VISIBLE_COLS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setVisibleColumnIdsState(parsed.filter((x) => typeof x === "string"));
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  const setVisibleColumnIds = (next: string[] | null) => {
    setVisibleColumnIdsState(next);
    try {
      if (next === null) {
        localStorage.removeItem(ACTIVE_VISIBLE_COLS_STORAGE_KEY);
      } else {
        localStorage.setItem(
          ACTIVE_VISIBLE_COLS_STORAGE_KEY,
          JSON.stringify(next)
        );
      }
    } catch {
      // ignore
    }
  };

  // Se existir um array salvo com IDs válidos que ainda existem no board, aplica; se ficar obsoleto sem nenhuma coluna válida, mantém todas
  const effectiveVisibleIds = useMemo(() => {
    if (!hydrated || visibleColumnIds === null) return null;
    if (columns.length === 0) return visibleColumnIds;
    const validSet = new Set(columns.map((c) => c.id));
    const intersecting = visibleColumnIds.filter((id) => validSet.has(id));
    if (visibleColumnIds.length === 0) return [];
    return intersecting.length > 0 ? intersecting : null;
  }, [hydrated, visibleColumnIds, columns]);

  return {
    visibleColumnIds: effectiveVisibleIds,
    setVisibleColumnIds,
  };
}

export function BoardWorkspaceFilter({
  columns,
  cardCountByColId,
  visibleColumnIds,
  onChangeVisibleColumnIds,
}: BoardWorkspaceFilterProps) {
  const [open, setOpen] = useState(false);
  const [presets, setPresets] = useState<BoardWorkspacePreset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string>("all");
  const [newPresetName, setNewPresetName] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const rawPresets = localStorage.getItem(WORKSPACES_STORAGE_KEY);
      if (rawPresets) {
        const parsed = JSON.parse(rawPresets);
        if (Array.isArray(parsed)) setPresets(parsed);
      }
      const rawActive = localStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY);
      if (rawActive) setActivePresetId(rawActive);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const persistPresets = (next: BoardWorkspacePreset[]) => {
    setPresets(next);
    try {
      localStorage.setItem(WORKSPACES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const persistActivePresetId = (id: string) => {
    setActivePresetId(id);
    try {
      localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, id);
    } catch {
      // ignore
    }
  };

  const isFiltered =
    visibleColumnIds !== null && visibleColumnIds.length < columns.length;
  const activeCount =
    visibleColumnIds === null ? columns.length : visibleColumnIds.length;

  const activePreset = useMemo(
    () => presets.find((p) => p.id === activePresetId) ?? null,
    [presets, activePresetId]
  );

  const selectedSet = useMemo(() => {
    if (visibleColumnIds === null) {
      return new Set(columns.map((c) => c.id));
    }
    return new Set(visibleColumnIds);
  }, [visibleColumnIds, columns]);

  const handleToggleColumn = (colId: string) => {
    const current =
      visibleColumnIds === null
        ? columns.map((c) => c.id)
        : [...visibleColumnIds];
    const next = current.includes(colId)
      ? current.filter((id) => id !== colId)
      : [...current, colId];

    if (next.length === columns.length) {
      onChangeVisibleColumnIds(null);
      persistActivePresetId("all");
    } else {
      onChangeVisibleColumnIds(next);
      persistActivePresetId("custom");
    }
  };

  const handleSelectAll = () => {
    onChangeVisibleColumnIds(null);
    persistActivePresetId("all");
  };

  const handleClearAll = () => {
    onChangeVisibleColumnIds([]);
    persistActivePresetId("custom");
  };

  const handleQaFocus = () => {
    const qaIds = columns
      .filter((c) => {
        const n = normalizeText(c.title);
        return /aguardando\s*test|em\s*test|reprovad|aprovad/.test(n);
      })
      .map((c) => c.id);
    if (qaIds.length > 0) {
      onChangeVisibleColumnIds(qaIds);
      persistActivePresetId("qa_focus");
    }
  };

  const handleApplyPreset = (preset: BoardWorkspacePreset) => {
    const valid = preset.columnIds.filter((id) =>
      columns.some((c) => c.id === id)
    );
    if (valid.length === columns.length) {
      onChangeVisibleColumnIds(null);
    } else {
      onChangeVisibleColumnIds(valid);
    }
    persistActivePresetId(preset.id);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    const ids =
      visibleColumnIds === null ? columns.map((c) => c.id) : visibleColumnIds;
    const preset: BoardWorkspacePreset = {
      id: `ws-${Date.now().toString(36)}`,
      name: trimmed,
      columnIds: ids,
    };
    const next = [...presets, preset];
    persistPresets(next);
    persistActivePresetId(preset.id);
    setNewPresetName("");
  };

  const handleDeletePreset = (id: string) => {
    const next = presets.filter((p) => p.id !== id);
    persistPresets(next);
    if (activePresetId === id) {
      persistActivePresetId(isFiltered ? "custom" : "all");
    }
  };

  const triggerLabel = !isFiltered
    ? "Workspace: Todas as colunas"
    : activePreset
    ? `Workspace: ${activePreset.name}`
    : activePresetId === "qa_focus"
    ? "Workspace: Foco QA"
    : "Workspace Personalizado";

  return (
    <div ref={containerRef} className="relative flex max-w-full min-w-0 items-center gap-1.5">
      <div
        className={cn(
          "inline-flex max-w-full min-w-0 items-center overflow-hidden rounded-xl border transition-colors",
          isFiltered
            ? "border-[var(--gmax-blue)]/45 bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
            : "bg-[var(--gmax-bg)] text-[var(--gmax-text)] hover:border-[var(--gmax-blue)]/60"
        )}
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          title="Escolher quais colunas ficam visíveis neste Workspace"
          className="inline-flex h-9 max-w-full min-w-0 items-center gap-2 px-3 text-xs font-bold"
        >
          <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 max-w-[155px] truncate sm:max-w-[240px]">
            {triggerLabel}
          </span>
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10.5px] font-extrabold",
              isFiltered
                ? "bg-[var(--gmax-blue)] text-white"
                : "bg-[var(--gmax-surface-muted)] text-[var(--gmax-text-muted)]"
            )}
          >
            {activeCount}/{columns.length}
          </span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 shrink-0 transition-transform",
              open && "rotate-180"
            )}
          />
        </button>

        {isFiltered && (
          <button
            type="button"
            onClick={handleSelectAll}
            aria-label="Mostrar todas as colunas"
            title="Mostrar todas as colunas novamente"
            className="flex h-9 items-center border-l border-[var(--gmax-blue)]/25 px-2 hover:bg-[var(--gmax-blue)] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute top-full right-0 z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl ring-1 ring-black/5 dark:ring-white/10">
          <div className="border-b bg-[var(--gmax-bg)]/60 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--gmax-text)] uppercase">
                <Eye className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                <span>Workspace Visual</span>
              </div>
              <span className="text-[11px] font-bold text-[var(--gmax-blue)]">
                {activeCount} de {columns.length} visíveis
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1 text-[11px] leading-snug text-[var(--gmax-text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                Filtro apenas visual no seu navegador — nada é removido do Board ou do Azure DevOps.
              </span>
            </p>
          </div>

          {/* Atalhos & Workspaces salvos */}
          <div className="border-b px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleSelectAll}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  !isFiltered
                    ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                    : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                Todas ({columns.length})
              </button>
              <button
                type="button"
                onClick={handleQaFocus}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  activePresetId === "qa_focus"
                    ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                    : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                <Sparkles className="h-3 w-3" />
                <span>Foco QA</span>
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--gmax-text-muted)] hover:text-rose-600"
              >
                Limpar
              </button>
            </div>

            {presets.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {presets.map((preset) => {
                  const isAct = activePresetId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className={cn(
                        "inline-flex items-center overflow-hidden rounded-lg border text-[11px] font-semibold",
                        isAct
                          ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white"
                          : "bg-[var(--gmax-bg)] text-[var(--gmax-text)]"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleApplyPreset(preset)}
                        className="px-2 py-1"
                      >
                        {preset.name} ({preset.columnIds.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(preset.id)}
                        aria-label={`Excluir workspace ${preset.name}`}
                        title="Excluir workspace salvo"
                        className="border-l border-current/20 px-1.5 py-1 opacity-75 hover:opacity-100"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Lista de colunas */}
          <div className="qa-scroll max-h-60 space-y-1 overflow-y-auto p-2">
            {columns.map((col) => {
              const checked = selectedSet.has(col.id);
              const count = cardCountByColId.get(col.id) ?? 0;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => handleToggleColumn(col.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors",
                    checked
                      ? "bg-[var(--gmax-blue-soft)]/60 font-semibold text-[var(--gmax-text)]"
                      : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                        checked
                          ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white"
                          : "border-[var(--gmax-border)] bg-[var(--gmax-surface)]"
                      )}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: col.color }}
                    />
                    <span className="truncate">{col.title}</span>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--gmax-surface-muted)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--gmax-text-muted)]">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Salvar seleção atual como Workspace */}
          <form
            onSubmit={handleSavePreset}
            className="flex items-center gap-1.5 border-t bg-[var(--gmax-bg)]/50 p-2.5"
          >
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Salvar seleção como Workspace..."
              className="h-8 flex-1 rounded-lg border bg-[var(--gmax-surface)] px-2.5 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newPresetName.trim()}
              title="Salvar Workspace"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--gmax-blue)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)] disabled:opacity-50"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Salvar</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
