"use client";

import React, { useMemo } from "react";
import {
  AppWindow,
  Check,
  ChevronDown,
  Chrome,
  CircleDot,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Cpu,
  Flame,
  Globe,
  Laptop,
  ListChecks,
  Monitor,
  MonitorSmartphone,
  Plus,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Tv,
  X,
} from "lucide-react";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import {
  QA_BROWSER_PRESETS,
  QA_SCREEN_TYPE_PRESETS,
} from "@/lib/board-card-template";
import type { QaCardChecklistSnapshot, QaChecklistRun } from "@/lib/types";
import { cn } from "@/lib/utils";

function getScreenTypeIcon(label: string) {
  const n = label.toLowerCase();
  if (n.includes("pc") || n.includes("desktop") || n.includes("computador")) {
    return Monitor;
  }
  if (n.includes("celular") || n.includes("mobile") || n.includes("phone")) {
    return Smartphone;
  }
  if (n.includes("tablet") || n.includes("ipad")) {
    return Tablet;
  }
  if (n.includes("telev") || n.includes("tv")) {
    return Tv;
  }
  return Laptop;
}

function getBrowserIcon(label: string) {
  const n = label.toLowerCase();
  if (n.includes("chrome")) return Chrome;
  if (n.includes("firefox")) return Flame;
  if (n.includes("safari")) return Compass;
  if (n.includes("opera")) return CircleDot;
  if (n.includes("brave")) return Shield;
  if (n.includes("app") || n.includes("mobile")) return Smartphone;
  return Globe;
}

export interface QaEnvironmentPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  screenTypes: string[];
  onToggleScreenType: (label: string) => void;
  customScreenType: string;
  onCustomScreenTypeChange: (value: string) => void;
  onAddCustomScreenType: () => void;
  browsers: string[];
  onToggleBrowser: (label: string) => void;
  customBrowser: string;
  onCustomBrowserChange: (value: string) => void;
  onAddCustomBrowser: () => void;
  testedSystem: string;
  onTestedSystemChange: (value: string) => void;
  cardChecklists: QaCardChecklistSnapshot[];
  checklistTemplateOptions: SelectOption[];
  onAddChecklistTemplate: (checklistId: string) => void;
  onRemoveCardChecklist: (snapshotId: string) => void;
  onToggleCardChecklistOption: (
    snapshotId: string,
    itemId: string,
    optIdx: number
  ) => void;
  availableRunsForCard: QaChecklistRun[];
  linkedRunIds: string[];
  onToggleRunLink: (runId: string) => void;
}

export function QaEnvironmentPanel({
  open,
  onToggleOpen,
  screenTypes,
  onToggleScreenType,
  customScreenType,
  onCustomScreenTypeChange,
  onAddCustomScreenType,
  browsers,
  onToggleBrowser,
  customBrowser,
  onCustomBrowserChange,
  onAddCustomBrowser,
  testedSystem,
  onTestedSystemChange,
  cardChecklists,
  checklistTemplateOptions,
  onAddChecklistTemplate,
  onRemoveCardChecklist,
  onToggleCardChecklistOption,
  availableRunsForCard,
  linkedRunIds,
  onToggleRunLink,
}: QaEnvironmentPanelProps) {
  const allScreenTypeChoices = useMemo(
    () => Array.from(new Set([...QA_SCREEN_TYPE_PRESETS, ...screenTypes])),
    [screenTypes]
  );

  const allBrowserChoices = useMemo(
    () => Array.from(new Set([...QA_BROWSER_PRESETS, ...browsers])),
    [browsers]
  );

  const activeCount =
    screenTypes.length +
    browsers.length +
    (testedSystem.trim() ? 1 : 0) +
    cardChecklists.length;

  return (
    <div className="rounded-2xl border border-[var(--gmax-border)] bg-[var(--gmax-bg)]/55 p-4 sm:p-5">
      <button
        type="button"
        onClick={onToggleOpen}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold tracking-wide text-[var(--gmax-text)] uppercase">
                Ambiente de Teste &amp; Checklists
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-blue)]">
                <Sparkles className="h-3 w-3" />
                <span>Auto-preenche acima da descrição</span>
              </span>
              {activeCount > 0 && (
                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  {activeCount} ativo(s)
                </span>
              )}
            </div>
          </div>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[var(--gmax-text-muted)] transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      <AnimatedCollapse open={open}>
        <div className="mt-4 space-y-3.5">
          {/* Tipos de Tela + Qual Navegador (altura alinhada) */}
          <div className="grid grid-cols-1 items-stretch gap-3.5 md:grid-cols-2">
            {/* Tipos de tela */}
            <div className="flex flex-col justify-between rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                    <MonitorSmartphone className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                    <span>Tipos de Tela</span>
                  </label>
                  {screenTypes.length > 0 && (
                    <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--gmax-blue)]">
                      {screenTypes.length}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap content-start gap-1.5">
                  {allScreenTypeChoices.map((opt) => {
                    const active = screenTypes.includes(opt);
                    const DevIcon = getScreenTypeIcon(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onToggleScreenType(opt)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all",
                          active
                            ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white shadow-2xs"
                            : "border-[var(--gmax-border)] bg-[var(--gmax-bg)]/60 text-[var(--gmax-text)] hover:border-[var(--gmax-blue)]/60 hover:bg-[var(--gmax-blue-soft)]/50"
                        )}
                      >
                        <DevIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{opt}</span>
                        {active && <Check className="h-3 w-3 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 flex items-center gap-1.5 border-t border-[var(--gmax-border)]/60 pt-2.5">
                <input
                  type="text"
                  value={customScreenType}
                  onChange={(e) => onCustomScreenTypeChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      onAddCustomScreenType();
                    }
                  }}
                  placeholder="+ Outro tipo de tela..."
                  className="h-8 flex-1 rounded-lg border bg-[var(--gmax-bg)]/70 px-2.5 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onAddCustomScreenType}
                  title="Adicionar tipo de tela"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-[var(--gmax-bg)]/70 text-xs font-semibold text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)] hover:text-[var(--gmax-blue)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Qual Navegador? */}
            <div className="flex flex-col justify-between rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                    <Globe className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                    <span>Qual Navegador?</span>
                  </label>
                  {browsers.length > 0 && (
                    <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--gmax-blue)]">
                      {browsers.length}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap content-start gap-1.5">
                  {allBrowserChoices.map((opt) => {
                    const active = browsers.includes(opt);
                    const BrowserIcon = getBrowserIcon(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onToggleBrowser(opt)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all",
                          active
                            ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white shadow-2xs"
                            : "border-[var(--gmax-border)] bg-[var(--gmax-bg)]/60 text-[var(--gmax-text)] hover:border-[var(--gmax-blue)]/60 hover:bg-[var(--gmax-blue-soft)]/50"
                        )}
                      >
                        <BrowserIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{opt}</span>
                        {active && <Check className="h-3 w-3 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 flex items-center gap-1.5 border-t border-[var(--gmax-border)]/60 pt-2.5">
                <input
                  type="text"
                  value={customBrowser}
                  onChange={(e) => onCustomBrowserChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      onAddCustomBrowser();
                    }
                  }}
                  placeholder="+ Outro navegador..."
                  className="h-8 flex-1 rounded-lg border bg-[var(--gmax-bg)]/70 px-2.5 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onAddCustomBrowser}
                  title="Adicionar navegador"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-[var(--gmax-bg)]/70 text-xs font-semibold text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)] hover:text-[var(--gmax-blue)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Qual Sistema foi Testado? */}
          <div className="rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                <Cpu className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                <span>Qual sistema foi testado?</span>
              </label>
              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--gmax-blue)]">
                <Sparkles className="h-3 w-3" />
                <span>Escreve automaticamente no topo do texto</span>
              </span>
            </div>
            <div className="relative flex items-center">
              <AppWindow className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
              <input
                type="text"
                value={testedSystem}
                onChange={(e) => onTestedSystemChange(e.target.value)}
                placeholder="Ex: GerenteMax Web v2.14 • Produção / Homologação..."
                className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-bg)]/70 py-2 pr-3.5 pl-9 text-xs font-medium text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
              />
            </div>
          </div>

          {/* Checklists vinculados / respondidos */}
          <div className="space-y-3 rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-[var(--gmax-blue)]" />
                <span className="text-xs font-bold text-[var(--gmax-text)]">
                  Checklists no Card
                </span>
                <span className="rounded-full bg-[var(--gmax-surface-muted)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--gmax-text-muted)]">
                  {cardChecklists.length}
                </span>
              </div>
              <div className="w-full sm:w-72">
                <CustomSelect
                  searchable
                  size="sm"
                  value=""
                  onChange={onAddChecklistTemplate}
                  options={checklistTemplateOptions}
                  placeholder="Adicionar checklist no card..."
                />
              </div>
            </div>

            {availableRunsForCard.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--gmax-border)]/50 pt-2.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                  <ClipboardList className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>Já lançados nas telas:</span>
                </span>
                {availableRunsForCard.slice(0, 6).map((r) => {
                  const linked = linkedRunIds.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onToggleRunLink(r.id)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                        linked
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : "bg-[var(--gmax-bg)]/70 text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-text)]"
                      )}
                    >
                      {linked ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Plus className="h-3 w-3" />
                      )}
                      <span>
                        {r.title}
                        {r.screen_name ? ` (${r.screen_name})` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {cardChecklists.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {cardChecklists.map((ck) => (
                  <div
                    key={ck.id}
                    className="rounded-xl border border-[var(--gmax-border)]/70 bg-[var(--gmax-bg)]/45 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                        <ClipboardCheck className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                        <span>{ck.title}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveCardChecklist(ck.id)}
                        className="rounded-md p-1 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600"
                        title="Remover checklist do card"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {ck.items.map((it) => {
                        const opts =
                          it.options && it.options.length > 0
                            ? it.options
                            : [it.title];
                        return (
                          <div
                            key={it.id}
                            className="rounded-lg bg-[var(--gmax-surface)] px-2.5 py-2"
                          >
                            {it.options && it.options.length > 0 && (
                              <div className="mb-1.5 text-[11.5px] font-semibold text-[var(--gmax-text)]">
                                {it.title}
                              </div>
                            )}
                            <div className="flex flex-wrap gap-1.5">
                              {opts.map((optLabel, oIdx) => {
                                const isChecked = (
                                  it.checked_options ?? []
                                ).includes(oIdx);
                                return (
                                  <button
                                    key={`${it.id}-${oIdx}`}
                                    type="button"
                                    onClick={() =>
                                      onToggleCardChecklistOption(
                                        ck.id,
                                        it.id,
                                        oIdx
                                      )
                                    }
                                    className={cn(
                                      "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
                                      isChecked
                                        ? "border-emerald-500/40 bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300"
                                        : "bg-[var(--gmax-bg)]/60 text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/50"
                                    )}
                                  >
                                    <span className="font-mono text-[10.5px]">
                                      [{isChecked ? "x" : " "}]
                                    </span>
                                    <span>{optLabel}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </AnimatedCollapse>
    </div>
  );
}

export function QaEnvironmentSummaryCard({
  screenTypes,
  browsers,
  testedSystem,
  checklistsCount,
  className,
}: {
  screenTypes: string[];
  browsers: string[];
  testedSystem: string;
  checklistsCount: number;
  className?: string;
}) {
  const hasAny =
    screenTypes.length > 0 ||
    browsers.length > 0 ||
    Boolean(testedSystem.trim()) ||
    checklistsCount > 0;

  return (
    <div
      className={cn(
        "space-y-2.5 rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 text-xs shadow-2xs",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-bold text-[var(--gmax-text)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
          <span>Resumo do Ambiente QA</span>
        </span>
        {hasAny && (
          <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
            Ativo
          </span>
        )}
      </div>

      {!hasAny ? (
        <p className="text-[11px] leading-relaxed text-[var(--gmax-text-muted)]">
          Selecione dispositivos, navegadores, sistema ou checklists ao lado
          para inserir automaticamente no topo da descrição. Cole prints direto
          na descrição com{" "}
          <kbd className="rounded border bg-[var(--gmax-bg)] px-1 py-0.5 font-mono text-[10px]">
            Ctrl+V
          </kbd>
          .
        </p>
      ) : (
        <div className="space-y-2 text-[11px]">
          {screenTypes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <MonitorSmartphone className="h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
              {screenTypes.map((st) => (
                <span
                  key={st}
                  className="rounded-md bg-[var(--gmax-blue-soft)] px-1.5 py-0.5 font-semibold text-[var(--gmax-blue)]"
                >
                  {st}
                </span>
              ))}
            </div>
          )}
          {browsers.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
              {browsers.map((b) => (
                <span
                  key={b}
                  className="rounded-md bg-[var(--gmax-surface-muted)] px-1.5 py-0.5 font-semibold text-[var(--gmax-text)]"
                >
                  {b}
                </span>
              ))}
            </div>
          )}
          {testedSystem.trim() && (
            <div className="flex items-center gap-1.5 text-[var(--gmax-text)]">
              <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
              <span className="truncate font-medium">
                {testedSystem.trim()}
              </span>
            </div>
          )}
          {checklistsCount > 0 && (
            <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
              <ListChecks className="h-3.5 w-3.5 shrink-0" />
              <span>{checklistsCount} checklist(s) vinculado(s)</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
