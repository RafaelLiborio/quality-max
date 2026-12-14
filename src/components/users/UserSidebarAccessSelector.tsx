"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Layers,
  Minus,
  Search,
  ShieldCheck,
} from "lucide-react";
import { ErpIcon } from "@/components/ui/ErpIcon";
import {
  collectScreenKeysInModule,
  type ErpNavNode,
  type ErpRailModule,
} from "@/data/erp-navigation";
import { cn, matchesSearchQuery } from "@/lib/utils";

interface ModuleFlatScreen {
  screenKey: string;
  label: string;
  trail: string;
  icon: ErpNavNode["icon"];
}

function collectModuleFlatScreens(
  nodes: ErpNavNode[],
  trail: string[] = [],
  out: ModuleFlatScreen[] = []
): ModuleFlatScreen[] {
  const seen = new Set(out.map((s) => s.screenKey));
  const walk = (list: ErpNavNode[], path: string[]) => {
    for (const node of list) {
      if (node.kind === "screen") {
        if (!seen.has(node.screenKey)) {
          seen.add(node.screenKey);
          out.push({
            screenKey: node.screenKey,
            label: node.label,
            trail: path.join(" › "),
            icon: node.icon,
          });
        }
      } else {
        walk(node.children, [...path, node.label]);
      }
    }
  };
  walk(nodes, trail);
  return out;
}

interface UserSidebarAccessSelectorProps {
  railModules: ErpRailModule[];
  allowedModules: string[] | null;
  allowedScreens: string[] | null;
  onChange: (next: {
    allowedModules: string[] | null;
    allowedScreens: string[] | null;
  }) => void;
  maxHeightClass?: string;
}

export function UserSidebarAccessSelector({
  railModules,
  allowedModules,
  allowedScreens,
  onChange,
  maxHeightClass = "max-h-60",
}: UserSidebarAccessSelectorProps) {
  const [search, setSearch] = useState("");
  const [expandedModuleIds, setExpandedModuleIds] = useState<string[]>([]);

  const contractableModules = useMemo(
    () =>
      railModules
        .filter((m) => m.id !== "atalhos")
        .map((mod) => ({
          mod,
          displayLabel: mod.id === "inicio" ? "Início (ERP)" : mod.label,
          screens: collectModuleFlatScreens(mod.children),
        })),
    [railModules]
  );

  const allModuleIds = useMemo(
    () => contractableModules.map((item) => item.mod.id),
    [contractableModules]
  );

  const allScreenKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const item of contractableModules) {
      for (const s of item.screens) keys.add(s.screenKey);
    }
    return Array.from(keys);
  }, [contractableModules]);

  const fullAccess = allowedModules === null && allowedScreens === null;

  const effectiveModuleSet = useMemo(() => {
    if (allowedModules === null) return new Set(allModuleIds);
    return new Set(allowedModules);
  }, [allowedModules, allModuleIds]);

  const effectiveScreenSet = useMemo(() => {
    if (allowedScreens === null) return new Set(allScreenKeys);
    return new Set(allowedScreens);
  }, [allowedScreens, allScreenKeys]);

  const materializeExplicitSets = () => ({
    modSet: new Set(effectiveModuleSet),
    scrSet: new Set(effectiveScreenSet),
  });

  const emitSets = (modSet: Set<string>, scrSet: Set<string>) => {
    const hasAllModules = allModuleIds.every((id) => modSet.has(id));
    const hasAllScreens = allScreenKeys.every((k) => scrSet.has(k));
    if (hasAllModules && hasAllScreens) {
      onChange({ allowedModules: null, allowedScreens: null });
      return;
    }
    onChange({
      allowedModules: Array.from(modSet),
      allowedScreens: Array.from(scrSet),
    });
  };

  const toggleFullAccess = () => {
    if (fullAccess) {
      onChange({
        allowedModules: allModuleIds,
        allowedScreens: allScreenKeys,
      });
    } else {
      onChange({ allowedModules: null, allowedScreens: null });
    }
  };

  const handleToggleModule = (modId: string, modKeys: string[]) => {
    const { modSet, scrSet } = materializeExplicitSets();
    const isCurrentlyChecked =
      modSet.has(modId) &&
      (modKeys.length === 0 || modKeys.some((k) => scrSet.has(k)));

    if (isCurrentlyChecked) {
      modSet.delete(modId);
      for (const k of modKeys) {
        scrSet.delete(k);
      }
    } else {
      modSet.add(modId);
      for (const k of modKeys) {
        scrSet.add(k);
      }
    }

    emitSets(modSet, scrSet);
  };

  const handleToggleScreen = (
    modId: string,
    screenKey: string,
    modKeys: string[]
  ) => {
    const { modSet, scrSet } = materializeExplicitSets();
    const willCheck = !(modSet.has(modId) && scrSet.has(screenKey));

    if (willCheck) {
      modSet.add(modId);
      scrSet.add(screenKey);
    } else {
      scrSet.delete(screenKey);
      const stillHasAnyScreen = modKeys.some((k) => scrSet.has(k));
      if (!stillHasAnyScreen) {
        modSet.delete(modId);
      }
    }

    emitSets(modSet, scrSet);
  };

  const toggleExpand = (modId: string) => {
    setExpandedModuleIds((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const filteredList = useMemo(() => {
    const q = search.trim();
    if (!q) return contractableModules;
    return contractableModules
      .map((item) => {
        const moduleMatch = matchesSearchQuery(q, item.displayLabel, item.mod.id);
        const matchedScreens = item.screens.filter((s) =>
          matchesSearchQuery(q, s.label, s.screenKey, s.trail)
        );
        if (moduleMatch) {
          return item;
        }
        if (matchedScreens.length > 0) {
          return { ...item, screens: matchedScreens };
        }
        return null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [contractableModules, search]);

  const activeModulesCount = fullAccess
    ? allModuleIds.length
    : allModuleIds.filter((id) => {
        const mod = railModules.find((m) => m.id === id);
        if (!mod || !effectiveModuleSet.has(id)) return false;
        const keys = collectScreenKeysInModule(mod);
        return keys.length === 0 || keys.some((k) => effectiveScreenSet.has(k));
      }).length;

  const activeScreensCount = fullAccess
    ? allScreenKeys.length
    : allScreenKeys.filter((k) => effectiveScreenSet.has(k)).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--gmax-text)]">
          <Layers className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
          <span>Módulos e telas da sidebar</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border bg-[var(--gmax-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--gmax-text)]">
            {fullAccess
              ? "Acesso completo"
              : `${activeModulesCount} mód. • ${activeScreensCount} tela(s)`}
          </span>
          <button
            type="button"
            onClick={() => onChange({ allowedModules: null, allowedScreens: null })}
            className="rounded-lg border bg-[var(--gmax-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
          >
            Marcar todos
          </button>
          <button
            type="button"
            onClick={() => onChange({ allowedModules: [], allowedScreens: [] })}
            className="rounded-lg border bg-[var(--gmax-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--gmax-text-muted)] hover:border-rose-400 hover:text-rose-600"
          >
            Limpar
          </button>
        </div>
      </div>

      {/* Switch Acesso completo */}
      <button
        type="button"
        role="switch"
        aria-checked={fullAccess}
        onClick={toggleFullAccess}
        className={cn(
          "flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
          fullAccess
            ? "border-[var(--gmax-blue)]/50 bg-[var(--gmax-blue-soft)]"
            : "bg-[var(--gmax-bg)]/60 hover:border-[var(--gmax-blue)]/40"
        )}
      >
        <span className="flex items-center gap-2 text-xs font-bold text-[var(--gmax-text)]">
          <ShieldCheck className="h-4 w-4 text-[var(--gmax-blue)]" />
          <span>Liberar acesso completo (todos os módulos e telas)</span>
        </span>
        <span
          className={cn(
            "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
            fullAccess ? "bg-[var(--gmax-blue)]" : "bg-[var(--gmax-border)]"
          )}
        >
          <span
            className={cn(
              "h-4 w-4 rounded-full bg-white shadow-xs transition-transform",
              fullAccess ? "translate-x-4" : "translate-x-0"
            )}
          />
        </span>
      </button>

      {/* Busca */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--gmax-text-muted)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar módulo ou tela para contratar..."
          className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-bg)] py-1.5 pr-3 pl-9 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
        />
      </div>

      {/* Lista de módulos e telas */}
      <div
        className={cn(
          "qa-scroll space-y-1.5 overflow-y-auto rounded-2xl border bg-[var(--gmax-bg)]/40 p-2",
          maxHeightClass
        )}
      >
        {filteredList.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--gmax-text-muted)]">
            Nenhum módulo ou tela encontrado para &ldquo;{search}&rdquo;.
          </div>
        ) : (
          filteredList.map(({ mod, displayLabel, screens }) => {
            const allKeysOfMod = collectScreenKeysInModule(mod);
            const selectedCount = fullAccess
              ? allKeysOfMod.length
              : effectiveModuleSet.has(mod.id)
              ? allKeysOfMod.filter((k) => effectiveScreenSet.has(k)).length
              : 0;

            const isChecked =
              fullAccess ||
              (effectiveModuleSet.has(mod.id) &&
                (allKeysOfMod.length === 0 || selectedCount > 0));
            const isPartial =
              isChecked &&
              allKeysOfMod.length > 0 &&
              selectedCount < allKeysOfMod.length;

            const isExpanded =
              search.trim().length > 0 || expandedModuleIds.includes(mod.id);

            return (
              <div
                key={mod.id}
                className="overflow-hidden rounded-xl border bg-[var(--gmax-surface)]"
              >
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleModule(mod.id, allKeysOfMod)}
                      aria-label={`Selecionar módulo ${displayLabel}`}
                      className={cn(
                        "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors",
                        isChecked
                          ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white"
                          : "border-[var(--gmax-border)] bg-[var(--gmax-bg)] text-transparent hover:border-[var(--gmax-blue)]"
                      )}
                    >
                      {isPartial ? (
                        <Minus className="h-3 w-3 stroke-[3]" />
                      ) : (
                        <Check className="h-3 w-3 stroke-[3]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (screens.length > 0) toggleExpand(mod.id);
                        else handleToggleModule(mod.id, allKeysOfMod);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <ErpIcon
                        name={mod.icon}
                        className="h-4 w-4 shrink-0 text-[var(--gmax-blue)]"
                      />
                      <span className="truncate text-xs font-bold text-[var(--gmax-text)]">
                        {displayLabel}
                      </span>
                    </button>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-md bg-[var(--gmax-bg)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--gmax-text-muted)]">
                      {allKeysOfMod.length === 0
                        ? isChecked
                          ? "Ativo"
                          : "Inativo"
                        : `${selectedCount}/${allKeysOfMod.length}`}
                    </span>
                    {screens.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleExpand(mod.id)}
                        aria-label={`Expandir ${displayLabel}`}
                        className="rounded-lg p-1 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && screens.length > 0 && (
                  <div className="grid grid-cols-1 gap-1 border-t bg-[var(--gmax-bg)]/45 p-2 sm:grid-cols-2">
                    {screens.map((scr) => {
                      const scrChecked =
                        fullAccess ||
                        (effectiveModuleSet.has(mod.id) &&
                          effectiveScreenSet.has(scr.screenKey));
                      return (
                        <button
                          key={scr.screenKey}
                          type="button"
                          onClick={() =>
                            handleToggleScreen(
                              mod.id,
                              scr.screenKey,
                              allKeysOfMod
                            )
                          }
                          className={cn(
                            "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                            scrChecked
                              ? "border-[var(--gmax-blue)]/60 bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                              : "border-transparent bg-[var(--gmax-surface)] text-[var(--gmax-text)] hover:border-[var(--gmax-border)]"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                              scrChecked
                                ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white"
                                : "border-[var(--gmax-border)] bg-[var(--gmax-bg)] text-transparent"
                            )}
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate">{scr.label}</div>
                            {scr.trail && (
                              <div className="truncate text-[10px] font-normal text-[var(--gmax-text-muted)]">
                                {scr.trail}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
