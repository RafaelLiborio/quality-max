"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  ChevronRight,
  History,
  Search,
  Star,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import {
  collectScreenKeysInModule,
  collectScreenKeysInNode,
  type ErpNavGroup,
  type ErpNavNode,
  type ErpRailModule,
} from "@/data/erp-navigation";
import { QualityMaxMark } from "@/components/brand/QualityMaxLogo";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { HighlightText } from "@/components/ui/HighlightText";
import { useQa } from "@/context/QaContext";
import { isQaRoleUser } from "@/lib/types";
import { isScreenReviewExpired } from "@/lib/retention";
import { cn, matchesSearchQuery } from "@/lib/utils";

interface PanelCrumb {
  id: string;
  label: string;
  nodes: ErpNavNode[];
}

const SIDEBAR_SYSTEM_PAGES: {
  href: string;
  label: string;
  subtitle: string;
  keywords: string;
  icon: ErpNavNode["icon"] | "history";
}[] = [
  {
    href: "/",
    label: "Dashboard QA",
    subtitle: "Início • Métricas e Gráficos QA",
    keywords: "inicio dashboard qa graficos produtividade critico testado",
    icon: "layout-dashboard",
  },
  {
    href: "/historico",
    label: "Histórico Geral",
    subtitle: "Início • Registros e Arquivados",
    keywords: "historico geral arquivo registros datas",
    icon: "history",
  },
  {
    href: "/users",
    label: "Users",
    subtitle: "Início • Usuários, Perfis e Teams",
    keywords: "users usuarios login perfil foto senha teams",
    icon: "users",
  },
  {
    href: "/progressao",
    label: "Progressão de telas",
    subtitle: "Início • Estágio de Prontidão das Telas",
    keywords: "progressao telas modulos status prontidao quality max",
    icon: "trending-up",
  },
  {
    href: "/checklists",
    label: "Checklists",
    subtitle: "Plataforma QA",
    keywords: "checklist modelos lancamentos",
    icon: "clipboard-list",
  },
  {
    href: "/boards",
    label: "Boards QA & Bugs",
    subtitle: "Plataforma QA",
    keywords: "boards kanban bugs cards alteracoes",
    icon: "square-kanban",
  },
  {
    href: "/desenvolvedores",
    label: "Desenvolvedores",
    subtitle: "Plataforma QA",
    keywords: "devs desenvolvedores equipe",
    icon: "users",
  },
  {
    href: "/modulos",
    label: "Telas & Módulos",
    subtitle: "Plataforma QA",
    keywords: "telas modulos sidebar cadastro",
    icon: "layers",
  },
];

export const ErpSidebar = React.memo(function ErpSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeScreenKey =
    pathname === "/tela" ? searchParams.get("key") ?? "" : "";

  const {
    currentUser,
    railModules,
    visibleScreens,
    isScreenAllowed,
    findScreenByKey,
    reviewsByKey,
    getScreenProgressionStatus,
    retentionSettings,
    pinnedKeys,
    togglePin,
    darkMode,
  } = useQa();

  const canAccessQaDashboard = isQaRoleUser(currentUser);

  const sidebarSystemPages = useMemo(
    () =>
      SIDEBAR_SYSTEM_PAGES.map((p) => {
        if (p.href !== "/" || canAccessQaDashboard) return p;
        return {
          ...p,
          label: "Início",
          subtitle: "Início • QualityMax",
          keywords: "inicio home quality max",
          icon: "home" as const,
        };
      }),
    [canAccessQaDashboard]
  );

  const [panelOpen, setPanelOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [selectedRailId, setSelectedRailId] = useState<string>("todo");
  const [crumbs, setCrumbs] = useState<PanelCrumb[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [navDir, setNavDir] = useState<1 | -1>(1);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncBreakpoint = () => {
      if (window.innerWidth < 1024) {
        setPanelOpen(false);
      }
      if (window.innerWidth >= 768) {
        setMobileDrawerOpen(false);
      }
    };
    syncBreakpoint();
    const onToggleMobileRail = () => {
      setMobileDrawerOpen((prev) => {
        const next = !prev;
        if (next) setPanelOpen(true);
        return next;
      });
    };
    const onCloseMobileRail = () => {
      setMobileDrawerOpen(false);
      setPanelOpen(false);
    };
    window.addEventListener("resize", syncBreakpoint);
    window.addEventListener("qa:toggle-mobile-rail", onToggleMobileRail);
    window.addEventListener("qa:close-mobile-rail", onCloseMobileRail);
    return () => {
      window.removeEventListener("resize", syncBreakpoint);
      window.removeEventListener("qa:toggle-mobile-rail", onToggleMobileRail);
      window.removeEventListener("qa:close-mobile-rail", onCloseMobileRail);
    };
  }, []);

  const closePanelOnMobile = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setPanelOpen(false);
    }
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setMobileDrawerOpen(false);
    }
  };

  const activeModule: ErpRailModule | null = useMemo(
    () => railModules.find((m) => m.id === selectedRailId) ?? null,
    [railModules, selectedRailId]
  );

  useEffect(() => {
    if (
      selectedRailId !== "todo" &&
      !railModules.some((m) => m.id === selectedRailId)
    ) {
      setSelectedRailId("todo");
      setCrumbs([]);
    }
  }, [railModules, selectedRailId]);

  const handleSelectRail = (mod: ErpRailModule) => {
    if (mod.id === "inicio" && selectedRailId === "inicio" && panelOpen) {
      setPanelOpen(false);
      return;
    }
    setNavDir(1);
    setSelectedRailId(mod.id);
    setSearchQuery("");
    setCrumbs([]);
    setPanelOpen(true);
  };

  const handleToggleAllSystem = () => {
    if (panelOpen && selectedRailId === "todo") {
      setPanelOpen(false);
    } else {
      setNavDir(-1);
      setSelectedRailId("todo");
      setCrumbs([]);
      setSearchQuery("");
      setPanelOpen(true);
    }
  };

  const openGroup = (group: ErpNavGroup) => {
    setNavDir(1);
    setCrumbs((prev) => [
      ...prev,
      { id: group.id, label: group.label, nodes: group.children },
    ]);
    setSearchQuery("");
  };

  const goToCrumb = (index: number) => {
    setNavDir(-1);
    if (index < 0) {
      setCrumbs([]);
    } else {
      setCrumbs((prev) => prev.slice(0, index + 1));
    }
    setSearchQuery("");
  };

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

  const panelViewKey = useMemo(() => {
    if (searchQuery.trim()) return "search";
    if (crumbs.length > 0) return crumbs[crumbs.length - 1].id;
    return selectedRailId;
  }, [searchQuery, crumbs, selectedRailId]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return null;

    const localKeySet = new Set<string>();
    const hasLocalScope = !(selectedRailId === "todo" && crumbs.length === 0);
    if (hasLocalScope) {
      if (activeModule?.isShortcuts && crumbs.length === 0) {
        for (const k of pinnedKeys) localKeySet.add(k);
      } else {
        const collect = (nodes: ErpNavNode[]) => {
          for (const n of nodes) {
            for (const k of collectScreenKeysInNode(n)) localKeySet.add(k);
          }
        };
        collect(currentNodes);
      }
    }

    const matchedScreens = visibleScreens.filter((s) =>
      matchesSearchQuery(
        q,
        s.label,
        s.screenKey,
        s.moduleName,
        s.breadcrumb.join(" ")
      )
    );

    const localScreens = hasLocalScope
      ? matchedScreens.filter((s) => localKeySet.has(s.screenKey))
      : [];
    const otherScreens = hasLocalScope
      ? matchedScreens.filter((s) => !localKeySet.has(s.screenKey))
      : matchedScreens;

    const systemPages = sidebarSystemPages.filter((p) =>
      matchesSearchQuery(q, p.label, p.subtitle, p.href, p.keywords)
    );

    return {
      localScreens,
      otherScreens,
      systemPages,
      totalCount:
        localScreens.length + otherScreens.length + systemPages.length,
    };
  }, [
    searchQuery,
    selectedRailId,
    crumbs.length,
    activeModule?.isShortcuts,
    pinnedKeys,
    visibleScreens,
    currentNodes,
    sidebarSystemPages,
  ]);

  const topRailItems = useMemo(
    () =>
      railModules.filter(
        (m) =>
          m.id === "inicio" ||
          m.id === "atalhos" ||
          m.id === "dashboards" ||
          m.id === "cadastros"
      ),
    [railModules]
  );
  const moduleRailItems = useMemo(
    () =>
      railModules.filter(
        (m) =>
          m.id !== "inicio" &&
          m.id !== "atalhos" &&
          m.id !== "dashboards" &&
          m.id !== "cadastros"
      ),
    [railModules]
  );

  const pinnedKeySet = useMemo(() => new Set(pinnedKeys), [pinnedKeys]);

  const moduleKeysMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const m of railModules) {
      map.set(m.id, collectScreenKeysInModule(m));
    }
    return map;
  }, [railModules]);

  const getStatusDot = (screenKey: string) => {
    const prog = getScreenProgressionStatus(screenKey);
    if (!prog) return null;
    return (
      <span
        title={`Status de Progressão: ${prog.name}`}
        className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white dark:ring-[#1b1e27]"
        style={{ backgroundColor: prog.color }}
      />
    );
  };

  const getReviewedCount = (keys: string[]) => {
    let reviewed = 0;
    for (const k of keys) {
      const r = reviewsByKey.get(k);
      if (
        r &&
        r.status !== "pendente" &&
        !isScreenReviewExpired(r, retentionSettings)
      ) {
        reviewed++;
      }
    }
    return reviewed;
  };

  const renderScreenLink = (
    screenKey: string,
    label: string,
    icon: ErpNavNode["icon"],
    subtitle?: string,
    highlightQuery?: string
  ) => {
    const isActive = activeScreenKey === screenKey;
    const isPinned = pinnedKeySet.has(screenKey);
    const rawRev = reviewsByKey.get(screenKey);
    const rev =
      rawRev && !isScreenReviewExpired(rawRev, retentionSettings)
        ? rawRev
        : undefined;

    return (
      <div
        key={`${screenKey}-${label}`}
        className={cn(
          "group relative flex items-center gap-2 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors duration-150",
          isActive
            ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
            : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
        )}
      >
        {isActive && (
          <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--gmax-blue)]" />
        )}
        <Link
          href={`/tela?key=${encodeURIComponent(screenKey)}`}
          onClick={closePanelOnMobile}
          className="flex min-w-0 flex-1 items-center gap-2.5"
        >
          <ErpIcon
            name={icon}
            className={cn(
              "h-4.5 w-4.5 shrink-0",
              isActive
                ? "text-[var(--gmax-blue)]"
                : "text-[var(--gmax-text-muted)]"
            )}
          />
          <div className="min-w-0 flex-1">
            <div className="truncate leading-snug">
              <HighlightText text={label} query={highlightQuery} />
            </div>
            {subtitle && (
              <div className="truncate text-[11.5px] font-normal text-[var(--gmax-text-muted)]">
                <HighlightText text={subtitle} query={highlightQuery} />
              </div>
            )}
          </div>
        </Link>

        <div className="flex items-center gap-1.5">
          {rev?.has_changes && (
            <span
              title="Teve alteração"
              className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-950 dark:text-amber-300"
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
            aria-label={isPinned ? "Remover dos atalhos" : "Fixar nos atalhos"}
            className={cn(
              "rounded p-0.5 transition-opacity",
              isPinned
                ? "text-amber-500 opacity-100"
                : "text-[var(--gmax-text-muted)] opacity-0 hover:text-amber-500 group-hover:opacity-100"
            )}
          >
            <Star
              className={cn("h-4 w-4", isPinned && "fill-amber-400")}
            />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {mobileDrawerOpen && (
        <div
          onClick={() => {
            setMobileDrawerOpen(false);
            setPanelOpen(false);
          }}
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] md:hidden"
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          "no-print relative flex h-screen shrink-0 select-none",
          mobileDrawerOpen ? "fixed inset-y-0 left-0 z-50" : "hidden md:flex"
        )}
      >
        {/* Rail azul fixo (64px mobile drawer / 84px desktop) no padrão GerenteMax */}
        <div className="relative z-40 flex h-full w-[64px] flex-col items-center bg-[var(--gmax-rail-bg)] py-3 text-white shadow-inner sm:w-[84px]">
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={handleToggleAllSystem}
            aria-controls="sidebar-panel"
            aria-expanded={panelOpen}
            aria-label={panelOpen ? "Fechar menu" : "Abrir menu"}
            title={panelOpen ? "Fechar menu" : "Abrir menu"}
            className="mb-3 flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-white/95 p-1 shadow-md transition-opacity hover:opacity-100 sm:h-16 sm:w-16 dark:bg-white/12 dark:ring-1 dark:ring-white/20"
          >
            <QualityMaxMark
              variant={darkMode ? "dark" : "color"}
              className="h-full w-full"
            />
          </motion.button>

          <div className="qa-rail-scroll flex w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto px-1.5 pb-16">
            {topRailItems.map((mod) => {
              const active = panelOpen && selectedRailId === mod.id;
              return (
                <motion.button
                  key={mod.id}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => handleSelectRail(mod)}
                  className={cn(
                    "relative flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 text-center transition-colors",
                    active
                      ? "bg-[var(--gmax-rail-active-bg)] text-[var(--gmax-rail-active-fg)] shadow-sm"
                      : "text-white/90 hover:bg-white/12 hover:text-white"
                  )}
                >
                  <span className="flex w-full min-w-0 flex-col items-center gap-1">
                    <ErpIcon name={mod.icon} className="h-5 w-5" />
                    <span className="max-w-full truncate text-[9.5px] font-medium leading-tight tracking-tight sm:text-[10.5px]">
                      {mod.label}
                    </span>
                  </span>
                </motion.button>
              );
            })}

            <div className="my-1.5 h-px w-10 bg-white/20" />

            {moduleRailItems.map((mod) => {
              const active = panelOpen && selectedRailId === mod.id;
              return (
                <motion.button
                  key={mod.id}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => handleSelectRail(mod)}
                  className={cn(
                    "relative flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 text-center transition-colors",
                    active
                      ? "bg-[var(--gmax-rail-active-bg)] text-[var(--gmax-rail-active-fg)] shadow-sm"
                      : "text-white/90 hover:bg-white/12 hover:text-white"
                  )}
                >
                  <span className="flex w-full min-w-0 flex-col items-center gap-1">
                    <ErpIcon name={mod.icon} className="h-5 w-5" />
                    <span className="max-w-full truncate text-[9.5px] font-medium leading-tight tracking-tight sm:text-[10.5px]">
                      {mod.label}
                    </span>
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {panelOpen && (
          <>
            <div
              onClick={() => {
                setPanelOpen(false);
                if (typeof window !== "undefined" && window.innerWidth < 768) {
                  setMobileDrawerOpen(false);
                }
              }}
              className="fixed inset-0 z-30 bg-black/35 md:block lg:hidden"
              aria-hidden="true"
            />
            <div
              id="sidebar-panel"
              className="fixed top-0 bottom-0 left-[64px] z-40 flex h-full w-[min(304px,calc(100vw-64px))] flex-col overflow-hidden border-r bg-[var(--gmax-surface)] shadow-2xl sm:left-[84px] sm:w-[304px] lg:static lg:z-auto lg:w-[304px] lg:shadow-none"
            >
            {/* Cabeçalho do painel */}
            <div className="flex items-center justify-between border-b px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-bold text-[var(--gmax-text)]">
                  {currentTitle}
                </div>
                {crumbs.length > 0 && (
                  <nav
                    aria-label="Caminho"
                    className="mt-1 flex flex-wrap items-center gap-1 text-xs text-[var(--gmax-text-muted)]"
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
                            "max-w-[125px] truncate",
                            idx === crumbs.length - 1
                              ? "font-semibold text-[var(--gmax-text)]"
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
              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={() => {
                  setPanelOpen(false);
                  if (typeof window !== "undefined" && window.innerWidth < 768) {
                    setMobileDrawerOpen(false);
                  }
                }}
                aria-label="Recolher painel de módulos"
                title="Recolher painel"
                className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
              >
                <X className="h-4.5 w-4.5" />
              </motion.button>
            </div>

            {/* Busca global na sidebar */}
            <div className="border-b px-3.5 py-3">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setSearchQuery("");
                    } else if (e.key === "Enter" && searchResults) {
                      const firstScreen =
                        searchResults.localScreens[0] ??
                        searchResults.otherScreens[0];
                      const firstSystem = searchResults.systemPages[0];
                      if (firstScreen) {
                        e.preventDefault();
                        setSearchQuery("");
                        closePanelOnMobile();
                        router.push(
                          `/tela?key=${encodeURIComponent(firstScreen.screenKey)}`
                        );
                      } else if (firstSystem) {
                        e.preventDefault();
                        setSearchQuery("");
                        closePanelOnMobile();
                        router.push(firstSystem.href);
                      }
                    }
                  }}
                  placeholder="Buscar qualquer tela..."
                  className="select-text w-full rounded-xl border bg-[var(--gmax-bg)] py-2 pl-9 pr-8 text-sm text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:border-[var(--gmax-blue)] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Limpar busca"
                    className="absolute right-2.5 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Conteúdo navegável instantâneo */}
            <div className="qa-scroll flex-1 overflow-x-hidden overflow-y-auto px-3 py-3">
              <div key={panelViewKey}>
                  {searchResults ? (
                    <div className="space-y-1">
                      <div className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                        Resultados ({searchResults.totalCount})
                      </div>
                      {searchResults.totalCount === 0 ? (
                        <div className="px-3 py-8 text-center text-sm text-[var(--gmax-text-muted)]">
                          Nenhuma tela encontrada para &ldquo;{searchQuery}&rdquo;.
                        </div>
                      ) : (
                        <>
                          {searchResults.localScreens.length > 0 && (
                            <>
                              {(searchResults.otherScreens.length > 0 ||
                                searchResults.systemPages.length > 0) && (
                                <div className="px-2.5 pt-1 pb-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--gmax-blue)]">
                                  Em {currentTitle} (
                                  {searchResults.localScreens.length})
                                </div>
                              )}
                              {searchResults.localScreens.map((s) =>
                                renderScreenLink(
                                  s.screenKey,
                                  s.label,
                                  s.icon,
                                  s.breadcrumb.slice(0, -1).join(" › "),
                                  searchQuery
                                )
                              )}
                            </>
                          )}

                          {searchResults.otherScreens.length > 0 && (
                            <>
                              {searchResults.localScreens.length > 0 && (
                                <div className="px-2.5 pt-3 pb-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                                  Outras telas do sistema (
                                  {searchResults.otherScreens.length})
                                </div>
                              )}
                              {searchResults.otherScreens.map((s) =>
                                renderScreenLink(
                                  s.screenKey,
                                  s.label,
                                  s.icon,
                                  s.breadcrumb.slice(0, -1).join(" › "),
                                  searchQuery
                                )
                              )}
                            </>
                          )}

                          {searchResults.systemPages.length > 0 && (
                            <>
                              <div className="px-2.5 pt-3 pb-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                                Páginas do Sistema (
                                {searchResults.systemPages.length})
                              </div>
                              {searchResults.systemPages.map((p) => (
                                <Link
                                  key={p.href}
                                  href={p.href}
                                  onClick={() => {
                                    setSearchQuery("");
                                    closePanelOnMobile();
                                  }}
                                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium text-[var(--gmax-text)] transition-colors hover:bg-[var(--gmax-surface-muted)]"
                                >
                                  {p.icon === "history" ? (
                                    <History className="h-4.5 w-4.5 shrink-0 text-[var(--gmax-blue)]" />
                                  ) : (
                                    <ErpIcon
                                      name={p.icon}
                                      className="h-4.5 w-4.5 shrink-0 text-[var(--gmax-blue)]"
                                    />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate leading-snug">
                                      <HighlightText
                                        text={p.label}
                                        query={searchQuery}
                                      />
                                    </div>
                                    <div className="truncate text-[11.5px] font-normal text-[var(--gmax-text-muted)]">
                                      <HighlightText
                                        text={p.subtitle}
                                        query={searchQuery}
                                      />
                                    </div>
                                  </div>
                                </Link>
                              ))}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  ) : selectedRailId === "todo" && crumbs.length === 0 ? (
                    <div className="space-y-1">
                      <Link
                        href="/"
                        onClick={closePanelOnMobile}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors",
                          pathname === "/"
                            ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                            : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                        )}
                      >
                        <ErpIcon
                          name={canAccessQaDashboard ? "layout-dashboard" : "home"}
                          className="h-4.5 w-4.5"
                        />
                        <span>{canAccessQaDashboard ? "Dashboard QA" : "Início"}</span>
                      </Link>
                      <Link
                        href="/historico"
                        onClick={closePanelOnMobile}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors",
                          pathname === "/historico"
                            ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                            : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                        )}
                      >
                        <History className="h-4.5 w-4.5 shrink-0" />
                        <span>Histórico Geral</span>
                      </Link>
                      {Boolean(findScreenByKey("/inicio")) &&
                        isScreenAllowed("/inicio") &&
                        renderScreenLink("/inicio", "Início (ERP)", "home")}
                      <Link
                        href="/users"
                        onClick={closePanelOnMobile}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors",
                          pathname === "/users"
                            ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                            : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                        )}
                      >
                        <Users className="h-4.5 w-4.5 shrink-0" />
                        <span>Users</span>
                      </Link>
                      <Link
                        href="/progressao"
                        onClick={closePanelOnMobile}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors",
                          pathname === "/progressao"
                            ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                            : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                        )}
                      >
                        <TrendingUp className="h-4.5 w-4.5 shrink-0" />
                        <span>Progressão de telas</span>
                      </Link>

                      {railModules.filter(
                        (m) => m.id === "dashboards" || m.id === "cadastros"
                      ).map((mod) => {
                        const keys = moduleKeysMap.get(mod.id) ?? [];
                        const done = getReviewedCount(keys);
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            onClick={() => handleSelectRail(mod)}
                            className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[14px] font-medium text-[var(--gmax-text)] transition-transform duration-150 hover:translate-x-0.5 hover:bg-[var(--gmax-surface-muted)]"
                          >
                            <span className="flex items-center gap-2.5">
                              <ErpIcon
                                name={mod.icon}
                                className="h-4.5 w-4.5 text-[var(--gmax-text-muted)]"
                              />
                              <span>{mod.label}</span>
                            </span>
                            <span className="flex items-center gap-1.5 text-xs text-[var(--gmax-text-muted)]">
                              <span>
                                {done}/{keys.length}
                              </span>
                              <ChevronRight className="h-4 w-4" />
                            </span>
                          </button>
                        );
                      })}

                      <div className="px-3 pt-4 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                        Módulos
                      </div>

                      {moduleRailItems.map((mod) => {
                        const keys = moduleKeysMap.get(mod.id) ?? [];
                        const done = getReviewedCount(keys);
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            onClick={() => handleSelectRail(mod)}
                            className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[14px] font-medium text-[var(--gmax-text)] transition-transform duration-150 hover:translate-x-0.5 hover:bg-[var(--gmax-surface-muted)]"
                          >
                            <span className="flex items-center gap-2.5">
                              <ErpIcon
                                name={mod.icon}
                                className="h-4.5 w-4.5 text-[var(--gmax-text-muted)]"
                              />
                              <span>{mod.label}</span>
                            </span>
                            <span className="flex items-center gap-1.5 text-xs text-[var(--gmax-text-muted)]">
                              {keys.length > 0 && (
                                <span>
                                  {done}/{keys.length}
                                </span>
                              )}
                              <ChevronRight className="h-4 w-4" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : activeModule?.isShortcuts && crumbs.length === 0 ? (
                    <div className="space-y-1">
                      <div className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                        Fixados & Recentes
                      </div>
                      {pinnedKeys.filter((k) => isScreenAllowed(k)).length === 0 ? (
                        <div className="px-3 py-8 text-center text-sm text-[var(--gmax-text-muted)]">
                          {pinnedKeys.length === 0
                            ? "Clique na estrela ao lado de qualquer tela para fixá-la aqui."
                            : "Nenhuma tela contratada está fixada nos atalhos."}
                        </div>
                      ) : (
                        pinnedKeys.map((key) => {
                          if (!isScreenAllowed(key)) return null;
                          const scr = findScreenByKey(key);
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
                      <div className="rounded-xl border border-dashed bg-[var(--gmax-bg)] p-4 text-sm leading-relaxed text-[var(--gmax-text-muted)]">
                        {activeModule.emptyMessage}
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleAllSystem}
                        className="w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2.5 text-sm font-semibold text-[var(--gmax-blue)] hover:bg-[var(--gmax-surface-muted)]"
                      >
                        Ver Todo o sistema
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {activeModule?.isHome && crumbs.length === 0 && (
                        <>
                          <Link
                            href="/"
                            onClick={closePanelOnMobile}
                            className={cn(
                              "mb-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors",
                              pathname === "/"
                                ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                                : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                            )}
                          >
                            <ErpIcon
                              name={canAccessQaDashboard ? "layout-dashboard" : "home"}
                              className="h-4.5 w-4.5"
                            />
                            <span>{canAccessQaDashboard ? "Dashboard QA" : "Início"}</span>
                          </Link>
                          <Link
                            href="/historico"
                            onClick={closePanelOnMobile}
                            className={cn(
                              "mb-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors",
                              pathname === "/historico"
                                ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                                : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                            )}
                          >
                            <History className="h-4.5 w-4.5 shrink-0" />
                            <span>Histórico Geral</span>
                          </Link>
                        </>
                      )}

                      {currentNodes.map((node, index) => {
                        const prevNode = index > 0 ? currentNodes[index - 1] : null;
                        const showSection =
                          node.section && node.section !== prevNode?.section;

                        return (
                          <React.Fragment key={node.id}>
                            {showSection && (
                              <div className="px-3 pt-4 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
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
                                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[14px] font-medium text-[var(--gmax-text)] transition-transform duration-150 hover:translate-x-0.5 hover:bg-[var(--gmax-surface-muted)]"
                                  >
                                    <span className="flex min-w-0 items-center gap-2.5">
                                      <ErpIcon
                                        name={node.icon}
                                        className="h-4.5 w-4.5 shrink-0 text-[var(--gmax-text-muted)]"
                                      />
                                      <span className="truncate">{node.label}</span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1.5 text-xs text-[var(--gmax-text-muted)]">
                                      <span className="rounded-md bg-[var(--gmax-surface-muted)] px-2 py-0.5 text-[11.5px] font-semibold">
                                        {done > 0
                                          ? `${done}/${node.count ?? groupKeys.length}`
                                          : node.count ?? groupKeys.length}
                                      </span>
                                      <ChevronRight className="h-4 w-4" />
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

                      {activeModule?.isHome && crumbs.length === 0 && (
                        <>
                          <Link
                            href="/users"
                            onClick={closePanelOnMobile}
                            className={cn(
                              "mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors",
                              pathname === "/users"
                                ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                                : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                            )}
                          >
                            <Users className="h-4.5 w-4.5 shrink-0" />
                            <span>Users</span>
                          </Link>
                          <Link
                            href="/progressao"
                            onClick={closePanelOnMobile}
                            className={cn(
                              "mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors",
                              pathname === "/progressao"
                                ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                                : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                            )}
                          >
                            <TrendingUp className="h-4.5 w-4.5 shrink-0" />
                            <span>Progressão de telas</span>
                          </Link>
                        </>
                      )}
                    </div>
                  )}
              </div>
            </div>
          </div>
        </>
      )}
    </aside>
    </>
  );
});
