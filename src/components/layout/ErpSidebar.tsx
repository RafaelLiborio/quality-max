"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  Search,
  Star,
  X,
} from "lucide-react";
import {
  ERP_RAIL_MODULES,
  collectScreenKeysInModule,
  collectScreenKeysInNode,
  findErpScreenByKey,
  getAllErpScreens,
  type ErpNavGroup,
  type ErpNavNode,
  type ErpRailModule,
} from "@/data/erp-navigation";
import { QualityMaxMark } from "@/components/brand/QualityMaxLogo";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { useQa } from "@/context/QaContext";
import { QA_STATUS_META } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PanelCrumb {
  id: string;
  label: string;
  nodes: ErpNavNode[];
}

export function ErpSidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeScreenKey =
    pathname === "/tela" ? searchParams.get("key") ?? "" : "";

  const { reviewsByKey, pinnedKeys, togglePin } = useQa();

  const [panelOpen, setPanelOpen] = useState(true);
  const [selectedRailId, setSelectedRailId] = useState<string>("todo");
  const [crumbs, setCrumbs] = useState<PanelCrumb[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  const activeModule: ErpRailModule | null = useMemo(
    () => ERP_RAIL_MODULES.find((m) => m.id === selectedRailId) ?? null,
    [selectedRailId]
  );

  const handleSelectRail = (mod: ErpRailModule) => {
    if (mod.id === "inicio" && selectedRailId === "inicio" && panelOpen) {
      setPanelOpen(false);
      return;
    }
    setSelectedRailId(mod.id);
    setSearchQuery("");
    setCrumbs([]);
    setPanelOpen(true);
  };

  const handleToggleAllSystem = () => {
    if (panelOpen && selectedRailId === "todo") {
      setPanelOpen(false);
    } else {
      setSelectedRailId("todo");
      setCrumbs([]);
      setSearchQuery("");
      setPanelOpen(true);
    }
  };

  const openGroup = (group: ErpNavGroup) => {
    setCrumbs((prev) => [
      ...prev,
      { id: group.id, label: group.label, nodes: group.children },
    ]);
    setSearchQuery("");
  };

  const goToCrumb = (index: number) => {
    if (index < 0) {
      setCrumbs([]);
    } else {
      setCrumbs((prev) => prev.slice(0, index + 1));
    }
    setSearchQuery("");
  };

  // Determine current nodes in panel
  const currentTitle = useMemo(() => {
    if (crumbs.length > 0) return crumbs[crumbs.length - 1].label;
    if (selectedRailId === "todo") return "Todo o sistema";
    return activeModule?.label ?? "Todo o sistema";
  }, [crumbs, selectedRailId, activeModule]);

  const currentNodes: ErpNavNode[] = useMemo(() => {
    if (crumbs.length > 0) return crumbs[crumbs.length - 1].nodes;
    if (selectedRailId === "todo") return [];
    return activeModule?.children ?? [];
  }, [crumbs, selectedRailId, activeModule]);

  const allScreens = useMemo(() => getAllErpScreens(), []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;

    if (selectedRailId === "todo" && crumbs.length === 0) {
      return allScreens.filter(
        (s) =>
          s.label.toLowerCase().includes(q) ||
          s.screenKey.toLowerCase().includes(q) ||
          s.breadcrumb.join(" ").toLowerCase().includes(q)
      );
    }

    // Collect screens inside current module/crumb
    const keys = new Set<string>();
    const collect = (nodes: ErpNavNode[]) => {
      for (const n of nodes) {
        for (const k of collectScreenKeysInNode(n)) keys.add(k);
      }
    };
    collect(currentNodes);

    return Array.from(keys)
      .map((k) => findErpScreenByKey(k))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .filter(
        (s) =>
          s.label.toLowerCase().includes(q) ||
          s.screenKey.toLowerCase().includes(q)
      );
  }, [searchQuery, selectedRailId, crumbs.length, allScreens, currentNodes]);

  const topRailItems = ERP_RAIL_MODULES.filter((m) => !m.dividerBefore && m.id !== "fluxos" && m.id !== "util" && m.id !== "medcenter");
  const moduleRailItems = ERP_RAIL_MODULES.filter((m) => m.dividerBefore || m.id === "fluxos" || m.id === "util" || m.id === "medcenter");

  const getStatusDot = (screenKey: string) => {
    const rev = reviewsByKey.get(screenKey);
    if (!rev) return null;
    const meta = QA_STATUS_META[rev.status];
    return (
      <span
        title={`Status QA: ${meta.label}${rev.has_changes ? " (Com alterações)" : ""}`}
        className={cn(
          "h-2 w-2 shrink-0 rounded-full ring-2 ring-white dark:ring-[#1b1e27]",
          meta.dotClass
        )}
      />
    );
  };

  const getReviewedCount = (keys: string[]) => {
    let reviewed = 0;
    for (const k of keys) {
      const r = reviewsByKey.get(k);
      if (r && r.status !== "pendente") reviewed++;
    }
    return reviewed;
  };

  const renderScreenLink = (
    screenKey: string,
    label: string,
    icon: ErpNavNode["icon"],
    subtitle?: string
  ) => {
    const isActive = activeScreenKey === screenKey;
    const isPinned = pinnedKeys.includes(screenKey);
    const rev = reviewsByKey.get(screenKey);

    return (
      <div
        key={`${screenKey}-${label}`}
        className={cn(
          "group relative flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
          isActive
            ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
            : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
        )}
      >
        {isActive && (
          <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[var(--gmax-blue)]" />
        )}
        <Link
          href={`/tela?key=${encodeURIComponent(screenKey)}`}
          className="flex min-w-0 flex-1 items-center gap-2.5"
        >
          <ErpIcon
            name={icon}
            className={cn(
              "h-4 w-4 shrink-0",
              isActive
                ? "text-[var(--gmax-blue)]"
                : "text-[var(--gmax-text-muted)]"
            )}
          />
          <div className="min-w-0 flex-1">
            <div className="truncate leading-tight">{label}</div>
            {subtitle && (
              <div className="truncate text-[11px] font-normal text-[var(--gmax-text-muted)]">
                {subtitle}
              </div>
            )}
          </div>
        </Link>

        <div className="flex items-center gap-1.5">
          {rev?.has_changes && (
            <span
              title="Teve alteração"
              className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-800 dark:bg-amber-950 dark:text-amber-300"
            >
              ALT
            </span>
          )}
          {getStatusDot(screenKey)}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              togglePin(screenKey);
            }}
            title={isPinned ? "Remover dos atalhos" : "Fixar nos atalhos"}
            className={cn(
              "rounded p-0.5 transition-opacity",
              isPinned
                ? "text-amber-500 opacity-100"
                : "text-[var(--gmax-text-muted)] opacity-0 hover:text-amber-500 group-hover:opacity-100"
            )}
          >
            <Star
              className={cn("h-3.5 w-3.5", isPinned && "fill-amber-400")}
            />
          </button>
        </div>
      </div>
    );
  };

  return (
    <aside className="no-print flex h-screen shrink-0 select-none">
      {/* Rail azul fixo (76px) idêntico ao ERP GerenteMax */}
      <div className="flex h-full w-[76px] flex-col items-center bg-[var(--gmax-rail-bg)] py-2.5 text-white shadow-inner">
        <button
          type="button"
          onClick={handleToggleAllSystem}
          aria-controls="sidebar-panel"
          aria-expanded={panelOpen}
          title={panelOpen ? "Fechar menu" : "Abrir menu"}
          className={cn(
            "mb-2 flex h-12 w-12 items-center justify-center rounded-xl transition-all",
            panelOpen && selectedRailId === "todo"
              ? "bg-white shadow-sm"
              : "hover:bg-white/15"
          )}
        >
          <QualityMaxMark
            variant={
              panelOpen && selectedRailId === "todo" ? "color" : "on-blue"
            }
            className="h-9 w-9"
          />
        </button>

        <div className="qa-rail-scroll flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-1.5 pb-3">
          {topRailItems.map((mod) => {
            const active = panelOpen && selectedRailId === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleSelectRail(mod)}
                className={cn(
                  "flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center transition-all",
                  active
                    ? "bg-[var(--gmax-rail-active-bg)] text-[var(--gmax-rail-active-fg)] shadow-sm"
                    : "text-white/90 hover:bg-white/12 hover:text-white"
                )}
              >
                <ErpIcon name={mod.icon} className="h-[18px] w-[18px]" />
                <span className="text-[10.5px] font-medium leading-tight tracking-tight">
                  {mod.label}
                </span>
              </button>
            );
          })}

          <div className="my-1.5 h-px w-9 bg-white/20" />

          {moduleRailItems.map((mod) => {
            const active = panelOpen && selectedRailId === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleSelectRail(mod)}
                className={cn(
                  "flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center transition-all",
                  active
                    ? "bg-[var(--gmax-rail-active-bg)] text-[var(--gmax-rail-active-fg)] shadow-sm"
                    : "text-white/90 hover:bg-white/12 hover:text-white"
                )}
              >
                <ErpIcon name={mod.icon} className="h-[18px] w-[18px]" />
                <span className="text-[10.5px] font-medium leading-tight tracking-tight">
                  {mod.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Painel secundário expansível (272px) */}
      <AnimatePresence initial={false}>
        {panelOpen && (
          <motion.div
            id="sidebar-panel"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 272, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="flex h-full flex-col overflow-hidden border-r bg-[var(--gmax-surface)]"
          >
            {/* Cabeçalho do painel */}
            <div className="flex items-center justify-between border-b px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-semibold text-[var(--gmax-text)] truncate">
                  {currentTitle}
                </div>
                {crumbs.length > 0 && (
                  <nav
                    aria-label="Caminho"
                    className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-[var(--gmax-text-muted)]"
                  >
                    <button
                      type="button"
                      onClick={() => goToCrumb(-1)}
                      className="hover:text-[var(--gmax-blue)] hover:underline"
                    >
                      {selectedRailId === "todo"
                        ? "Todo o sistema"
                        : activeModule?.label}
                    </button>
                    {crumbs.map((c, idx) => (
                      <React.Fragment key={c.id}>
                        <span>›</span>
                        <button
                          type="button"
                          onClick={() => goToCrumb(idx)}
                          className={cn(
                            "truncate max-w-[110px]",
                            idx === crumbs.length - 1
                              ? "font-medium text-[var(--gmax-text)]"
                              : "hover:text-[var(--gmax-blue)] hover:underline"
                          )}
                        >
                          {c.label}
                        </button>
                      </React.Fragment>
                    ))}
                  </nav>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                title="Recolher painel"
                className="rounded-lg p-1 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Busca contextual */}
            <div className="border-b px-3 py-2.5">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--gmax-text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Buscar em ${currentTitle.toLowerCase()}...`}
                  className="w-full rounded-lg border bg-[var(--gmax-bg)] py-1.5 pl-8 pr-7 text-[12.5px] text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:border-[var(--gmax-blue)] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Conteúdo navegável */}
            <div className="qa-scroll flex-1 overflow-y-auto px-2.5 py-2.5">
              {searchResults ? (
                <div className="space-y-1">
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                    Resultados ({searchResults.length})
                  </div>
                  {searchResults.length === 0 ? (
                    <div className="px-2 py-6 text-center text-xs text-[var(--gmax-text-muted)]">
                      Nenhuma tela encontrada para &ldquo;{searchQuery}&rdquo;.
                    </div>
                  ) : (
                    searchResults.map((s) =>
                      renderScreenLink(
                        s.screenKey,
                        s.label,
                        s.icon,
                        s.breadcrumb.slice(0, -1).join(" › ")
                      )
                    )
                  )}
                </div>
              ) : selectedRailId === "todo" && crumbs.length === 0 ? (
                <div className="space-y-1">
                  <Link
                    href="/"
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                      pathname === "/"
                        ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                        : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                    )}
                  >
                    <ErpIcon name="home" className="h-4 w-4" />
                    <span>Visão Geral QA</span>
                  </Link>
                  {renderScreenLink("/inicio", "Início (ERP)", "home")}

                  {ERP_RAIL_MODULES.filter(
                    (m) => m.id === "dashboards" || m.id === "cadastros"
                  ).map((mod) => {
                    const keys = collectScreenKeysInModule(mod);
                    const done = getReviewedCount(keys);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => handleSelectRail(mod)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                      >
                        <span className="flex items-center gap-2.5">
                          <ErpIcon
                            name={mod.icon}
                            className="h-4 w-4 text-[var(--gmax-text-muted)]"
                          />
                          <span>{mod.label}</span>
                        </span>
                        <span className="flex items-center gap-1.5 text-[11px] text-[var(--gmax-text-muted)]">
                          <span>
                            {done}/{keys.length}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    );
                  })}

                  <div className="px-2.5 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                    Módulos
                  </div>

                  {moduleRailItems.map((mod) => {
                    const keys = collectScreenKeysInModule(mod);
                    const done = getReviewedCount(keys);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => handleSelectRail(mod)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                      >
                        <span className="flex items-center gap-2.5">
                          <ErpIcon
                            name={mod.icon}
                            className="h-4 w-4 text-[var(--gmax-text-muted)]"
                          />
                          <span>{mod.label}</span>
                        </span>
                        <span className="flex items-center gap-1.5 text-[11px] text-[var(--gmax-text-muted)]">
                          {keys.length > 0 && (
                            <span>
                              {done}/{keys.length}
                            </span>
                          )}
                          <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : activeModule?.isShortcuts && crumbs.length === 0 ? (
                <div className="space-y-1">
                  <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                    Fixados & Recentes
                  </div>
                  {pinnedKeys.length === 0 ? (
                    <div className="px-2 py-6 text-center text-xs text-[var(--gmax-text-muted)]">
                      Clique na estrela ao lado de qualquer tela para fixá-la aqui.
                    </div>
                  ) : (
                    pinnedKeys.map((key) => {
                      const scr = findErpScreenByKey(key);
                      if (!scr) return null;
                      return renderScreenLink(
                        scr.screenKey,
                        scr.label,
                        scr.icon,
                        scr.breadcrumb.slice(0, -1).join(" › ")
                      );
                    })
                  )}
                </div>
              ) : activeModule?.isEmptyModule && crumbs.length === 0 ? (
                <div className="space-y-3 p-2">
                  <div className="rounded-xl border border-dashed bg-[var(--gmax-bg)] p-3.5 text-xs leading-relaxed text-[var(--gmax-text-muted)]">
                    {activeModule.emptyMessage}
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleAllSystem}
                    className="w-full rounded-lg border bg-[var(--gmax-surface)] px-3 py-2 text-xs font-medium text-[var(--gmax-blue)] hover:bg-[var(--gmax-surface-muted)]"
                  >
                    Ver Todo o sistema
                  </button>
                </div>
              ) : (
                <div className="space-y-0.5">
                  {activeModule?.isHome && crumbs.length === 0 && (
                    <Link
                      href="/"
                      className={cn(
                        "mb-1 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                        pathname === "/"
                          ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                          : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                      )}
                    >
                      <ErpIcon name="layout-dashboard" className="h-4 w-4" />
                      <span>Dashboard Quality Max</span>
                    </Link>
                  )}

                  {currentNodes.map((node, index) => {
                    const prevNode = index > 0 ? currentNodes[index - 1] : null;
                    const showSection =
                      node.section && node.section !== prevNode?.section;

                    return (
                      <React.Fragment key={node.id}>
                        {showSection && (
                          <div className="px-2.5 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                            {node.section}
                          </div>
                        )}
                        {node.kind === "group" ? (
                          (() => {
                            const groupKeys = collectScreenKeysInNode(node);
                            const done = getReviewedCount(groupKeys);
                            return (
                              <button
                                type="button"
                                onClick={() => openGroup(node)}
                                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                              >
                                <span className="flex min-w-0 items-center gap-2.5">
                                  <ErpIcon
                                    name={node.icon}
                                    className="h-4 w-4 shrink-0 text-[var(--gmax-text-muted)]"
                                  />
                                  <span className="truncate">{node.label}</span>
                                </span>
                                <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--gmax-text-muted)]">
                                  <span className="rounded bg-[var(--gmax-surface-muted)] px-1.5 py-0.5 text-[10.5px] font-semibold">
                                    {done > 0
                                      ? `${done}/${node.count ?? groupKeys.length}`
                                      : node.count ?? groupKeys.length}
                                  </span>
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </span>
                              </button>
                            );
                          })()
                        ) : (
                          renderScreenLink(
                            node.screenKey,
                            node.label,
                            node.icon
                          )
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}
