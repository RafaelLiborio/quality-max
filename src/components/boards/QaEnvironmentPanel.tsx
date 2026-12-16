"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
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
import { useQa } from "@/context/QaContext";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import {
  CustomMultiSelect,
  type MultiSelectOption,
} from "@/components/ui/CustomMultiSelect";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import {
  QA_BROWSER_PRESETS,
  QA_SCREEN_TYPE_PRESETS,
} from "@/lib/board-card-template";
import type { QaCardChecklistSnapshot, QaChecklistRun } from "@/lib/types";
import { cn } from "@/lib/utils";

function getDeviceIconNode(label: string, iconHint?: string) {
  const key = (iconHint || label).toLowerCase();
  if (key.includes("chrome")) return <Chrome className="h-3.5 w-3.5" />;
  if (key.includes("firefox") || key.includes("flame"))
    return <Flame className="h-3.5 w-3.5" />;
  if (key.includes("safari") || key.includes("compass"))
    return <Compass className="h-3.5 w-3.5" />;
  if (key.includes("opera") || key.includes("circle-dot"))
    return <CircleDot className="h-3.5 w-3.5" />;
  if (key.includes("brave") || key.includes("shield"))
    return <Shield className="h-3.5 w-3.5" />;
  if (key.includes("edge") || key.includes("globe"))
    return <Globe className="h-3.5 w-3.5" />;
  if (key.includes("celular") || key.includes("mobile") || key.includes("smartphone"))
    return <Smartphone className="h-3.5 w-3.5" />;
  if (key.includes("tablet") || key.includes("ipad"))
    return <Tablet className="h-3.5 w-3.5" />;
  if (key.includes("telev") || key === "tv")
    return <Tv className="h-3.5 w-3.5" />;
  if (key.includes("laptop")) return <Laptop className="h-3.5 w-3.5" />;
  if (key.includes("pc") || key.includes("desktop") || key.includes("monitor"))
    return <Monitor className="h-3.5 w-3.5" />;
  if (key.includes("app-window"))
    return <AppWindow className="h-3.5 w-3.5" />;
  return <Cpu className="h-3.5 w-3.5" />;
}

export interface QaEnvironmentPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  screenTypes: string[];
  onScreenTypesChange?: (next: string[]) => void;
  onToggleScreenType?: (label: string) => void;
  customScreenType?: string;
  onCustomScreenTypeChange?: (value: string) => void;
  onAddCustomScreenType?: () => void;
  browsers: string[];
  onBrowsersChange?: (next: string[]) => void;
  onToggleBrowser?: (label: string) => void;
  customBrowser?: string;
  onCustomBrowserChange?: (value: string) => void;
  onAddCustomBrowser?: () => void;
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

const CUSTOM_SYSTEM_SENTINEL = "__custom_system__";

export function QaEnvironmentPanel({
  open,
  onToggleOpen,
  screenTypes,
  onScreenTypesChange,
  onToggleScreenType,
  browsers,
  onBrowsersChange,
  onToggleBrowser,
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
  const { devices } = useQa();
  const [forceManualSystem, setForceManualSystem] = useState(false);

  const screenTypeOptions: MultiSelectOption[] = useMemo(() => {
    const activeRegistered = devices.filter(
      (d) => d.category === "dispositivo" && d.active
    );
    const seen = new Set<string>();
    const opts: MultiSelectOption[] = [];

    const sourceList =
      activeRegistered.length > 0
        ? activeRegistered.map((d) => ({
            name: d.name,
            description: d.description,
            icon: d.icon,
          }))
        : QA_SCREEN_TYPE_PRESETS.map((name) => ({
            name,
            description: "",
            icon: name,
          }));

    for (const item of sourceList) {
      if (seen.has(item.name)) continue;
      seen.add(item.name);
      opts.push({
        value: item.name,
        label: item.name,
        description: item.description || undefined,
        icon: getDeviceIconNode(item.name, item.icon),
      });
    }

    for (const existing of screenTypes) {
      if (!seen.has(existing)) {
        seen.add(existing);
        opts.push({
          value: existing,
          label: existing,
          icon: getDeviceIconNode(existing),
        });
      }
    }

    return opts;
  }, [devices, screenTypes]);

  const browserOptions: MultiSelectOption[] = useMemo(() => {
    const activeRegistered = devices.filter(
      (d) => d.category === "navegador" && d.active
    );
    const seen = new Set<string>();
    const opts: MultiSelectOption[] = [];

    const sourceList =
      activeRegistered.length > 0
        ? activeRegistered.map((d) => ({
            name: d.name,
            description: d.description,
            icon: d.icon,
          }))
        : QA_BROWSER_PRESETS.map((name) => ({
            name,
            description: "",
            icon: name,
          }));

    for (const item of sourceList) {
      if (seen.has(item.name)) continue;
      seen.add(item.name);
      opts.push({
        value: item.name,
        label: item.name,
        description: item.description || undefined,
        icon: getDeviceIconNode(item.name, item.icon),
      });
    }

    for (const existing of browsers) {
      if (!seen.has(existing)) {
        seen.add(existing);
        opts.push({
          value: existing,
          label: existing,
          icon: getDeviceIconNode(existing),
        });
      }
    }

    return opts;
  }, [devices, browsers]);

  const registeredSystems = useMemo(
    () => devices.filter((d) => d.category === "sistema" && d.active),
    [devices]
  );

  const isKnownSystem = useMemo(
    () =>
      !testedSystem.trim() ||
      registeredSystems.some((s) => s.name === testedSystem),
    [registeredSystems, testedSystem]
  );

  const systemSelectValue = useMemo(() => {
    if (forceManualSystem || (testedSystem.trim() && !isKnownSystem)) {
      return CUSTOM_SYSTEM_SENTINEL;
    }
    return testedSystem;
  }, [forceManualSystem, testedSystem, isKnownSystem]);

  const systemOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Selecionar sistema testado..." },
      ...registeredSystems.map((s) => ({
        value: s.name,
        label: s.name,
        description: s.description || undefined,
      })),
      {
        value: CUSTOM_SYSTEM_SENTINEL,
        label: "Outro sistema / versão personalizada...",
        description: "Digitar manualmente o nome ou versão",
      },
    ],
    [registeredSystems]
  );

  const applyScreenTypesChange = (next: string[]) => {
    if (onScreenTypesChange) {
      onScreenTypesChange(next);
      return;
    }
    if (onToggleScreenType) {
      for (const v of next) {
        if (!screenTypes.includes(v)) onToggleScreenType(v);
      }
      for (const v of screenTypes) {
        if (!next.includes(v)) onToggleScreenType(v);
      }
    }
  };

  const applyBrowsersChange = (next: string[]) => {
    if (onBrowsersChange) {
      onBrowsersChange(next);
      return;
    }
    if (onToggleBrowser) {
      for (const v of next) {
        if (!browsers.includes(v)) onToggleBrowser(v);
      }
      for (const v of browsers) {
        if (!next.includes(v)) onToggleBrowser(v);
      }
    }
  };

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
          {/* Campos Select: Tipos de Tela (Dispositivos) + Qual Navegador? */}
          <div className="grid grid-cols-1 items-stretch gap-3.5 md:grid-cols-2">
            {/* Tipos de tela / Dispositivos */}
            <div className="flex flex-col justify-between rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                    <MonitorSmartphone className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                    <span>Tipos de Tela / Dispositivos</span>
                  </label>
                  <div className="flex items-center gap-2">
                    {screenTypes.length > 0 && (
                      <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--gmax-blue)]">
                        {screenTypes.length}
                      </span>
                    )}
                    <Link
                      href="/dispositivos"
                      className="text-[11px] font-semibold text-[var(--gmax-blue)] hover:underline"
                    >
                      Gerenciar
                    </Link>
                  </div>
                </div>

                <CustomMultiSelect
                  values={screenTypes}
                  onChange={applyScreenTypesChange}
                  options={screenTypeOptions}
                  placeholder="Selecionar dispositivos..."
                  allowCreate
                  createLabelPrefix="Adicionar dispositivo"
                  footerAction={
                    <Link
                      href="/dispositivos"
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--gmax-blue)] hover:underline"
                    >
                      <MonitorSmartphone className="h-3.5 w-3.5" />
                      <span>Cadastrar novos dispositivos em Dispositivos →</span>
                    </Link>
                  }
                />
              </div>
            </div>

            {/* Qual Navegador? */}
            <div className="flex flex-col justify-between rounded-xl border border-[var(--gmax-border)]/80 bg-[var(--gmax-surface)] p-3.5 shadow-2xs">
              <div className="space-y-2">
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

                <CustomMultiSelect
                  values={browsers}
                  onChange={applyBrowsersChange}
                  options={browserOptions}
                  placeholder="Selecionar navegadores..."
                  allowCreate
                  createLabelPrefix="Adicionar navegador"
                  footerAction={
                    <Link
                      href="/dispositivos"
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--gmax-blue)] hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>Gerenciar navegadores em Dispositivos →</span>
                    </Link>
                  }
                />
              </div>
            </div>
          </div>

          {/* Qual Sistema foi Testado? (Select + opção manual) */}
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

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div
                className={cn(
                  systemSelectValue === CUSTOM_SYSTEM_SENTINEL
                    ? "sm:col-span-5"
                    : "sm:col-span-12"
                )}
              >
                <CustomSelect
                  searchable
                  size="sm"
                  value={systemSelectValue}
                  onChange={(val) => {
                    if (val === CUSTOM_SYSTEM_SENTINEL) {
                      setForceManualSystem(true);
                      if (isKnownSystem) onTestedSystemChange("");
                    } else {
                      setForceManualSystem(false);
                      onTestedSystemChange(val);
                    }
                  }}
                  options={systemOptions}
                  placeholder="Selecionar sistema testado..."
                />
              </div>

              {systemSelectValue === CUSTOM_SYSTEM_SENTINEL && (
                <div className="relative flex items-center sm:col-span-7">
                  <AppWindow className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--gmax-text-muted)]" />
                  <input
                    type="text"
                    autoFocus
                    value={testedSystem}
                    onChange={(e) => onTestedSystemChange(e.target.value)}
                    placeholder="Ex: GerenteMax Web v2.14 • Produção / Homologação..."
                    className="min-h-[36px] w-full rounded-xl border bg-[var(--gmax-bg)]/70 py-1.5 pr-3 pl-8.5 text-xs font-medium text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>
              )}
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
                        className="rounded-md p-1 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                        aria-label="Remover checklist do card"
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
                                      "inline-flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors",
                                      isChecked
                                        ? "border-rose-500/45 bg-rose-500/15 font-semibold text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-300"
                                        : "bg-[var(--gmax-bg)]/60 text-[var(--gmax-text-muted)] hover:border-rose-400/50"
                                    )}
                                  >
                                    <span className="shrink-0 whitespace-nowrap font-mono text-[10.5px] leading-snug">
                                      [{isChecked ? "x" : " "}]
                                    </span>
                                    <span className="leading-snug">{optLabel}</span>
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
