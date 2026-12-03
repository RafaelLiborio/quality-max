"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ExternalLink,
  FilterX,
  Layers,
  Search,
  X,
} from "lucide-react";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { useQa } from "@/context/QaContext";
import { upsertScreenProgression } from "@/lib/qa-api";
import {
  QA_STATUS_META,
  type QaProgressionStatus,
  type QaScreenStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface ProgressionScreensModalProps {
  open: boolean;
  status: QaProgressionStatus | null;
  unassignedMode?: boolean;
  onClose: () => void;
}

export function ProgressionScreensModal({
  open,
  status,
  unassignedMode = false,
  onClose,
}: ProgressionScreensModalProps) {
  const {
    allScreens,
    developers,
    reviewsByKey,
    progressionStatuses,
    getScreenProgressionStatus,
    refreshAll,
    notify,
  } = useQa();

  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [devFilter, setDevFilter] = useState("all");
  const [cardStatusFilter, setCardStatusFilter] = useState("all");
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setModuleFilter("all");
    setDevFilter("all");
    setCardStatusFilter("all");
  }, [open, status?.id, unassignedMode]);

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

  const devMap = useMemo(() => {
    const map = new Map<string, (typeof developers)[number]>();
    for (const d of developers) map.set(d.id, d);
    return map;
  }, [developers]);

  const screensInStatus = useMemo(() => {
    if (unassignedMode) {
      return allScreens.filter(
        (s) => getScreenProgressionStatus(s.screenKey) === null
      );
    }
    if (!status) return [];
    return allScreens.filter(
      (s) => getScreenProgressionStatus(s.screenKey)?.id === status.id
    );
  }, [allScreens, getScreenProgressionStatus, status, unassignedMode]);

  const moduleOptions: SelectOption[] = useMemo(() => {
    const uniqueMods = Array.from(
      new Set(allScreens.map((s) => s.moduleName).filter(Boolean))
    );
    return [
      { value: "all", label: "Todos os módulos" },
      ...uniqueMods.map((mod) => ({ value: mod, label: mod })),
    ];
  }, [allScreens]);

  const devOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Todos os Devs" },
      ...developers.map((d) => ({
        value: d.id,
        label: d.name,
        avatarText: d.name.slice(0, 2).toUpperCase(),
        avatarColor: d.avatar_color,
      })),
      { value: "none", label: "Sem Dev atribuído" },
    ],
    [developers]
  );

  const cardStatusOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Todos Status do Card" },
      { value: "pendente", label: "Pendente", dotColor: "bg-slate-400" },
      { value: "em_teste", label: "Em teste", dotColor: "bg-sky-500" },
      { value: "aprovada", label: "Aprovada", dotColor: "bg-emerald-500" },
      { value: "com_alteracao", label: "Com alteração", dotColor: "bg-amber-500" },
      { value: "reprovada", label: "Reprovada", dotColor: "bg-rose-500" },
    ],
    []
  );

  const progressionSelectOptions: SelectOption[] = useMemo(
    () =>
      progressionStatuses.map((st) => ({
        value: st.id,
        label: st.name,
        dotColor: st.color,
        badge: st.is_ready ? "Pronta" : undefined,
      })),
    [progressionStatuses]
  );

  const filteredScreens = useMemo(() => {
    const q = search.trim().toLowerCase();
    return screensInStatus.filter((scr) => {
      const rev = reviewsByKey.get(scr.screenKey);
      if (moduleFilter !== "all" && scr.moduleName !== moduleFilter) {
        return false;
      }
      if (devFilter === "none" && rev?.developer_id) return false;
      if (
        devFilter !== "all" &&
        devFilter !== "none" &&
        rev?.developer_id !== devFilter
      ) {
        return false;
      }
      const effectiveCardStatus: QaScreenStatus = rev?.status ?? "pendente";
      if (
        cardStatusFilter !== "all" &&
        effectiveCardStatus !== cardStatusFilter
      ) {
        return false;
      }
      if (q) {
        const devName = rev?.developer_id
          ? devMap.get(rev.developer_id)?.name.toLowerCase() ?? ""
          : "";
        return (
          scr.label.toLowerCase().includes(q) ||
          scr.moduleName.toLowerCase().includes(q) ||
          scr.breadcrumb.join(" ").toLowerCase().includes(q) ||
          scr.screenKey.toLowerCase().includes(q) ||
          devName.includes(q)
        );
      }
      return true;
    });
  }, [
    screensInStatus,
    reviewsByKey,
    moduleFilter,
    devFilter,
    cardStatusFilter,
    search,
    devMap,
  ]);

  const hasActiveFilters =
    search.trim() !== "" ||
    moduleFilter !== "all" ||
    devFilter !== "all" ||
    cardStatusFilter !== "all";

  const handleClearFilters = () => {
    setSearch("");
    setModuleFilter("all");
    setDevFilter("all");
    setCardStatusFilter("all");
  };

  const handleInlineProgressionChange = async (
    screenKey: string,
    label: string,
    moduleName: string,
    nextStatusId: string
  ) => {
    setUpdatingKey(screenKey);
    try {
      await upsertScreenProgression({
        screen_key: screenKey,
        screen_name: label,
        module_name: moduleName,
        progression_status_id: nextStatusId || null,
      });
      await refreshAll();
      const target = progressionStatuses.find((s) => s.id === nextStatusId);
      notify(
        `Progressão de "${label}" alterada para "${
          target?.name ?? "Sem status"
        }".`
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "Erro ao atualizar progressão da tela.",
        "error"
      );
    } finally {
      setUpdatingKey(null);
    }
  };

  const headerColor = unassignedMode
    ? "#64748B"
    : status?.color || "#0052A5";
  const headerTitle = unassignedMode
    ? "Sem Status Definido"
    : status?.name || "Telas por Status";

  return (
    <AnimatePresence>
      {open && (status || unassignedMode) && (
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
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
              <div className="flex items-start gap-3">
                <span
                  className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                  style={{ backgroundColor: headerColor }}
                >
                  <Layers className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-[var(--gmax-text)] sm:text-lg">
                      {headerTitle}
                    </h2>
                    <span className="rounded-full bg-[var(--gmax-bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--gmax-text)]">
                      {screensInStatus.length} tela(s)
                    </span>
                    {status?.is_ready && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Pronta
                      </span>
                    )}
                  </div>
                  {status?.description && (
                    <p className="mt-0.5 text-xs text-[var(--gmax-text-muted)]">
                      {status.description}
                    </p>
                  )}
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

            {/* Filter Bar */}
            <div className="border-b bg-[var(--gmax-bg)]/50 px-6 py-3.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filtrar tela, módulo ou dev..."
                    className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] py-1.5 pr-8 pl-9 text-xs font-medium text-[var(--gmax-text)] outline-none transition-colors hover:border-[var(--gmax-blue)]/60 focus:border-[var(--gmax-blue)]"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-2 rounded p-0.5 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <CustomSelect
                  size="sm"
                  value={moduleFilter}
                  onChange={setModuleFilter}
                  options={moduleOptions}
                  placeholder="Todos os módulos"
                />

                <CustomSelect
                  size="sm"
                  value={devFilter}
                  onChange={setDevFilter}
                  options={devOptions}
                  placeholder="Todos os Devs"
                />

                <CustomSelect
                  size="sm"
                  value={cardStatusFilter}
                  onChange={setCardStatusFilter}
                  options={cardStatusOptions}
                  placeholder="Todos Status do Card"
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between text-xs text-[var(--gmax-text-muted)]">
                <span>
                  Mostrando{" "}
                  <strong className="text-[var(--gmax-text)]">
                    {filteredScreens.length}
                  </strong>{" "}
                  de{" "}
                  <strong className="text-[var(--gmax-text)]">
                    {screensInStatus.length}
                  </strong>{" "}
                  tela(s)
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--gmax-blue)] transition-colors hover:bg-[var(--gmax-blue-soft)]"
                  >
                    <FilterX className="h-3.5 w-3.5" />
                    <span>Limpar filtros</span>
                  </button>
                )}
              </div>
            </div>

            {/* Screens List */}
            <div className="flex-1 overflow-y-auto p-5">
              {filteredScreens.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-[var(--gmax-bg)]/40 py-14 text-center">
                  <Layers className="mb-2.5 h-8 w-8 text-[var(--gmax-text-muted)]/60" />
                  <p className="text-sm font-bold text-[var(--gmax-text)]">
                    Nenhuma tela encontrada neste filtro
                  </p>
                  <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
                    {screensInStatus.length === 0
                      ? "Nenhuma tela está associada a este status de progressão ainda."
                      : "Ajuste os filtros acima para localizar a tela desejada."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredScreens.map((scr) => {
                    const rev = reviewsByKey.get(scr.screenKey);
                    const dev = rev?.developer_id
                      ? devMap.get(rev.developer_id)
                      : null;
                    const cardMeta = rev
                      ? QA_STATUS_META[rev.status]
                      : QA_STATUS_META.pendente;
                    const currentProg = getScreenProgressionStatus(
                      scr.screenKey
                    );

                    return (
                      <div
                        key={scr.screenKey}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[var(--gmax-surface)] px-4 py-3 transition-colors hover:border-[var(--gmax-blue)]/60 hover:bg-[var(--gmax-bg)]/40"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                            <ErpIcon name={scr.icon} className="h-4.5 w-4.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-bold text-[var(--gmax-text)]">
                                {scr.label}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                                  cardMeta.badgeClass
                                )}
                              >
                                {rev ? cardMeta.label : "Sem card"}
                              </span>
                              {dev && (
                                <span className="inline-flex items-center gap-1 rounded-full border bg-[var(--gmax-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-text)]">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: dev.avatar_color }}
                                  />
                                  {dev.name}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-[var(--gmax-text-muted)]">
                              {scr.breadcrumb.join(" › ")}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="w-[185px]">
                            <CustomSelect
                              size="sm"
                              value={currentProg?.id ?? ""}
                              onChange={(val) =>
                                void handleInlineProgressionChange(
                                  scr.screenKey,
                                  scr.label,
                                  scr.moduleName,
                                  val
                                )
                              }
                              options={progressionSelectOptions}
                              placeholder="Alterar progressão..."
                              disabled={updatingKey === scr.screenKey}
                              menuMinWidth={220}
                            />
                          </div>

                          <Link
                            href={`/tela?key=${encodeURIComponent(
                              scr.screenKey
                            )}`}
                            onClick={onClose}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--gmax-blue)] transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
                          >
                            <span>Abrir</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
