"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  History,
  Home,
  Info,
  Layers,
  Loader2,
  LogOut,
  Maximize2,
  Menu,
  MonitorSmartphone,
  Moon,
  Palette,
  RefreshCw,
  Search,
  SquareKanban,
  Sun,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { ErpSidebar } from "./ErpSidebar";
import { NotificationsBell } from "./NotificationsBell";
import { QaSplashLoader } from "./QaSplashLoader";
import { QualityMaxWordmark } from "@/components/brand/QualityMaxLogo";
import { getInitials } from "@/components/users/AvatarUploader";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { HighlightText } from "@/components/ui/HighlightText";
import {
  QA_ACCENT_THEMES,
  useQa,
  useToasts,
  type QaAccentColor,
} from "@/context/QaContext";
import { isQaRoleUser } from "@/lib/types";
import { cn, matchesSearchQuery } from "@/lib/utils";

const CMD_SYSTEM_PAGES = [
  {
    href: "/",
    label: "Dashboard QA",
    subtitle: "Início › Métricas e Gráficos QA",
    keywords: "inicio dashboard qa graficos produtividade critico testado",
  },
  {
    href: "/users",
    label: "Users",
    subtitle: "Início › Usuários, Perfis e Teams",
    keywords: "users usuarios login perfil foto senha teams",
  },
  {
    href: "/progressao",
    label: "Progressão de telas",
    subtitle: "Início › Estágio de Prontidão das Telas",
    keywords: "progressao telas modulos status prontidao quality max",
  },
  {
    href: "/historico",
    label: "Histórico Geral",
    subtitle: "Início › Registros e Arquivados",
    keywords: "historico geral arquivo registros datas",
  },
  {
    href: "/checklists",
    label: "Checklists",
    subtitle: "Plataforma QA › Modelos e Lançamentos",
    keywords: "checklist modelos lancamentos",
  },
  {
    href: "/boards",
    label: "Boards QA & Bugs",
    subtitle: "Plataforma QA › Quadro Kanban",
    keywords: "boards kanban bugs cards alteracoes",
  },
  {
    href: "/desenvolvedores",
    label: "Desenvolvedores",
    subtitle: "Plataforma QA › Equipe",
    keywords: "devs desenvolvedores equipe",
  },
  {
    href: "/modulos",
    label: "Telas & Módulos",
    subtitle: "Plataforma QA › Estrutura ERP",
    keywords: "telas modulos sidebar cadastro",
  },
  {
    href: "/dispositivos",
    label: "Dispositivos",
    subtitle: "Plataforma QA › Dispositivos, Navegadores e Sistemas",
    keywords: "dispositivos telas celular pc tablet tv navegadores ambiente",
  },
];

const TOP_NAV_LINKS = [
  { href: "/", label: "Início", icon: Home },
  { href: "/checklists", label: "Checklists", icon: ClipboardList },
  { href: "/boards", label: "Boards", icon: SquareKanban },
  { href: "/desenvolvedores", label: "Desenvolvedores", icon: Users },
  { href: "/modulos", label: "Telas & Módulos", icon: Layers },
  { href: "/dispositivos", label: "Dispositivos", icon: MonitorSmartphone },
];

const MOBILE_NAV_LINKS = [
  ...TOP_NAV_LINKS,
  { href: "/users", label: "Users", icon: UserCheck },
  { href: "/progressao", label: "Progressão de telas", icon: TrendingUp },
  { href: "/historico", label: "Histórico Geral", icon: History },
];

function ToastViewport() {
  const { toasts, dismissToast } = useToasts();
  return (
    <div className="no-print pointer-events-none fixed top-4 right-4 z-[80] flex w-[calc(100vw-2rem)] max-w-[360px] flex-col items-end gap-2">
      <AnimatePresence mode="popLayout" initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout="position"
            initial={{ opacity: 0, x: 72, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{
              opacity: 0,
              x: 84,
              scale: 0.92,
              transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
            }}
            transition={{
              type: "spring",
              stiffness: 520,
              damping: 32,
              mass: 0.72,
            }}
            drag="x"
            dragConstraints={{ left: 0, right: 160 }}
            dragElastic={0.18}
            onDragEnd={(_, info) => {
              if (info.offset.x > 60 || info.velocity.x > 300) {
                dismissToast(t.id);
              }
            }}
            className={cn(
              "pointer-events-auto relative w-full cursor-grab overflow-hidden rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--gmax-text)] shadow-lg active:cursor-grabbing",
              t.type === "error"
                ? "border-rose-300/80 dark:border-rose-800/80"
                : t.type === "info"
                ? "border-[var(--gmax-blue)]/40"
                : "border-emerald-300/80 dark:border-emerald-800/80"
            )}
          >
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg",
                  t.type === "error"
                    ? "bg-rose-500/15 text-rose-500"
                    : t.type === "info"
                    ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                    : "bg-emerald-500/15 text-emerald-500"
                )}
              >
                {t.type === "error" ? (
                  <AlertCircle className="h-4 w-4" />
                ) : t.type === "info" ? (
                  <Info className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
              </span>

              <span className="min-w-0 flex-1 leading-snug">{t.title}</span>

              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--gmax-text-muted)] transition-colors hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                aria-label="Fechar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <motion.div
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: t.durationMs / 1000, ease: "linear" }}
              className={cn(
                "absolute right-0 bottom-0 left-0 h-[2.5px] origin-left",
                t.type === "error"
                  ? "bg-rose-500"
                  : t.type === "info"
                  ? "bg-[var(--gmax-blue)]"
                  : "bg-emerald-500"
              )}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function CommandPalette() {
  const router = useRouter();
  const { currentUser, visibleScreens } = useQa();
  const canAccessQaDashboard = isQaRoleUser(currentUser);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const backdropMouseDownRef = useRef(false);

  const availableSystemPages = useMemo(
    () =>
      CMD_SYSTEM_PAGES.map((p) => {
        if (p.href !== "/" || canAccessQaDashboard) return p;
        return {
          ...p,
          label: "Início",
          subtitle: "Início › QualityMax",
          keywords: "inicio home quality max",
        };
      }),
    [canAccessQaDashboard]
  );

  const closePalette = () => {
    setCmdOpen(false);
    setCmdQuery("");
    setActiveIndex(0);
  };

  useEffect(() => {
    const onOpen = () => setCmdOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => {
          if (v) setCmdQuery("");
          return !v;
        });
      } else if (e.key === "Escape") {
        closePalette();
      }
    };
    window.addEventListener("qa:open-cmd", onOpen);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("qa:open-cmd", onOpen);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const cmdResults = useMemo(() => {
    if (!cmdOpen) return { screens: [], pages: [] };
    if (!cmdQuery.trim()) {
      return {
        screens: visibleScreens.slice(0, 12),
        pages: availableSystemPages,
      };
    }
    const screens = visibleScreens
      .filter((s) =>
        matchesSearchQuery(
          cmdQuery,
          s.label,
          s.screenKey,
          s.moduleName,
          s.breadcrumb.join(" ")
        )
      )
      .slice(0, 18);
    const pages = availableSystemPages.filter((p) =>
      matchesSearchQuery(cmdQuery, p.label, p.subtitle, p.href, p.keywords)
    );
    return { screens, pages };
  }, [cmdOpen, cmdQuery, visibleScreens, availableSystemPages]);

  const totalCmdResults = cmdResults.screens.length + cmdResults.pages.length;

  useEffect(() => {
    setActiveIndex(0);
  }, [cmdQuery, cmdOpen]);

  const cmdFlatItems = useMemo(() => {
    const items: Array<{ href: string }> = [];
    for (const s of cmdResults.screens) {
      items.push({ href: `/tela?key=${encodeURIComponent(s.screenKey)}` });
    }
    for (const p of cmdResults.pages) {
      items.push({ href: p.href });
    }
    return items;
  }, [cmdResults]);

  return (
    <AnimatePresence>
      {cmdOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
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
              closePalette();
            }
            backdropMouseDownRef.current = false;
          }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-4 pt-20"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Busca rápida de telas"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b px-5 py-4">
              <Search className="h-5 w-5 text-[var(--gmax-blue)]" />
              <input
                autoFocus
                type="text"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    if (cmdFlatItems.length > 0) {
                      setActiveIndex((prev) => (prev + 1) % cmdFlatItems.length);
                    }
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    if (cmdFlatItems.length > 0) {
                      setActiveIndex(
                        (prev) => (prev - 1 + cmdFlatItems.length) % cmdFlatItems.length
                      );
                    }
                  } else if (e.key === "Enter") {
                    const target = cmdFlatItems[activeIndex] ?? cmdFlatItems[0];
                    if (target) {
                      e.preventDefault();
                      closePalette();
                      router.push(target.href);
                    }
                  }
                }}
                placeholder="Digite o nome da tela, página ou rota (ex: Veículos, Histórico)..."
                className="min-w-0 flex-1 bg-transparent text-base text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:outline-none"
              />
              {cmdQuery && (
                <button
                  type="button"
                  onClick={() => setCmdQuery("")}
                  aria-label="Limpar busca"
                  className="rounded-lg p-1 text-xs font-semibold text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                >
                  Limpar
                </button>
              )}
              <button
                type="button"
                onClick={closePalette}
                aria-label="Fechar busca"
                className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="qa-scroll max-h-96 overflow-y-auto p-2.5">
              {totalCmdResults === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-[var(--gmax-text-muted)]">
                  Nenhuma tela encontrada para &ldquo;{cmdQuery}&rdquo;.
                </div>
              ) : (
                <>
                  {cmdResults.screens.map((s, idx) => (
                    <Link
                      key={s.screenKey}
                      href={`/tela?key=${encodeURIComponent(s.screenKey)}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={(e) => {
                        if (
                          e.ctrlKey ||
                          e.metaKey ||
                          e.shiftKey ||
                          e.altKey ||
                          e.button !== 0
                        ) {
                          return;
                        }
                        closePalette();
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors",
                        activeIndex === idx
                          ? "bg-[var(--gmax-blue-soft)]"
                          : "hover:bg-[var(--gmax-surface-muted)]"
                      )}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-3">
                        <ErpIcon
                          name={s.icon}
                          className="h-4.5 w-4.5 shrink-0 text-[var(--gmax-blue)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-[var(--gmax-text)]">
                            <HighlightText text={s.label} query={cmdQuery} />
                          </span>
                          <span className="block truncate text-xs text-[var(--gmax-text-muted)]">
                            <HighlightText
                              text={s.breadcrumb.join(" › ")}
                              query={cmdQuery}
                            />
                          </span>
                        </span>
                      </span>
                      <code className="hidden shrink-0 rounded-lg bg-[var(--gmax-bg)] px-2 py-1 text-xs text-[var(--gmax-text-muted)] sm:inline">
                        {s.screenKey}
                      </code>
                    </Link>
                  ))}

                  {cmdResults.pages.map((p, idx) => {
                    const flatIdx = cmdResults.screens.length + idx;
                    return (
                      <Link
                        key={p.href}
                        href={p.href}
                        onMouseEnter={() => setActiveIndex(flatIdx)}
                        onClick={(e) => {
                          if (
                            e.ctrlKey ||
                            e.metaKey ||
                            e.shiftKey ||
                            e.altKey ||
                            e.button !== 0
                          ) {
                            return;
                          }
                          closePalette();
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors",
                          activeIndex === flatIdx
                            ? "bg-[var(--gmax-blue-soft)]"
                            : "hover:bg-[var(--gmax-surface-muted)]"
                        )}
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-3">
                          <History className="h-4.5 w-4.5 shrink-0 text-[var(--gmax-blue)]" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[var(--gmax-text)]">
                              <HighlightText text={p.label} query={cmdQuery} />
                            </span>
                            <span className="block truncate text-xs text-[var(--gmax-text-muted)]">
                              <HighlightText text={p.subtitle} query={cmdQuery} />
                            </span>
                          </span>
                        </span>
                        <code className="hidden shrink-0 rounded-lg bg-[var(--gmax-bg)] px-2 py-1 text-xs text-[var(--gmax-text-muted)] sm:inline">
                          {p.href}
                        </code>
                      </Link>
                    );
                  })}
                </>
              )}
            </div>
            <div className="flex items-center justify-between border-t bg-[var(--gmax-bg)]/60 px-4 py-2 text-[11px] font-medium text-[var(--gmax-text-muted)]">
              <span>↑↓ navegar • Enter abrir • Esc fechar</span>
              <span className="hidden sm:inline">{totalCmdResults} resultado(s)</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginRoute = pathname === "/login";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accentMenuOpen, setAccentMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [compactSearchButton, setCompactSearchButton] = useState(true);
  const [showInlineNav, setShowInlineNav] = useState(false);
  const accentMenuRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const {
    currentUser,
    authLoading,
    logoutUser,
    darkMode,
    toggleDarkMode,
    accentColor,
    setAccentColor,
    refreshAll,
    loading,
    error,
  } = useQa();

  useEffect(() => {
    setMobileMenuOpen(false);
    setAccentMenuOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (authLoading) return;
    if (!currentUser && !isLoginRoute) {
      router.replace("/login");
    } else if (currentUser && isLoginRoute) {
      router.replace("/");
    }
  }, [authLoading, currentUser, isLoginRoute, router]);

  useEffect(() => {
    const checkHeaderSpace = () => {
      const headerEl = headerRef.current;
      const navEl = navRef.current;
      if (!headerEl) return;
      const headerWidth = headerEl.clientWidth;
      const navFits = headerWidth >= 1220;
      setShowInlineNav(navFits);
      if (navFits) {
        setMobileMenuOpen(false);
      }
      const navOverflow = navEl ? navEl.scrollWidth > navEl.clientWidth + 4 : false;
      // Colapsa para ícone de lupa quando a largura do header é apertada ou quando o nav precisaria rolar
      setCompactSearchButton(headerWidth < 1560 || navOverflow);
    };
    checkHeaderSpace();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", checkHeaderSpace);
      return () => window.removeEventListener("resize", checkHeaderSpace);
    }
    const ro = new ResizeObserver(checkHeaderSpace);
    if (headerRef.current) ro.observe(headerRef.current);
    if (navRef.current) ro.observe(navRef.current);
    return () => ro.disconnect();
  }, [authLoading, currentUser]);

  useEffect(() => {
    if (!accentMenuOpen && !userMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        accentMenuOpen &&
        accentMenuRef.current &&
        !accentMenuRef.current.contains(e.target as Node)
      ) {
        setAccentMenuOpen(false);
      }
      if (
        userMenuOpen &&
        userMenuRef.current &&
        !userMenuRef.current.contains(e.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAccentMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [accentMenuOpen, userMenuOpen]);

  const activeAccentMeta = useMemo(
    () =>
      QA_ACCENT_THEMES.find((t) => t.id === accentColor) ?? QA_ACCENT_THEMES[0],
    [accentColor]
  );

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  if (isLoginRoute) {
    return (
      <>
        {children}
        <ToastViewport />
      </>
    );
  }

  if (authLoading || !currentUser) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[var(--gmax-bg)] text-[var(--gmax-text)]">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--gmax-blue)]" />
        <p className="text-xs font-semibold text-[var(--gmax-text-muted)]">
          {authLoading
            ? "Verificando sessão..."
            : "Redirecionando para o login..."}
        </p>
        <ToastViewport />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--gmax-bg)] text-[var(--gmax-text)]">
      <Suspense
        fallback={
          <div className="h-screen w-[64px] shrink-0 bg-[var(--gmax-rail-bg)] sm:w-[84px]" />
        }
      >
        <ErpSidebar />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Topbar responsiva sem sobreposição entre navegação e ações */}
        <header
          ref={headerRef}
          className="no-print relative flex h-[68px] shrink-0 items-center justify-between gap-2 border-b bg-[var(--gmax-surface)] px-3 sm:h-[72px] sm:gap-3 sm:px-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden xl:gap-2">
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(new CustomEvent("qa:toggle-mobile-rail"))
              }
              aria-label="Abrir módulos do ERP"
              title="Módulos do ERP"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-[var(--gmax-bg)] text-[var(--gmax-blue)] transition-colors hover:border-[var(--gmax-blue)] md:hidden"
            >
              <Layers className="h-4 w-4" />
            </button>

            <Link href="/" className="flex shrink-0 items-center py-1">
              <QualityMaxWordmark size="sm" compactMobile />
            </Link>

            <nav
              ref={navRef}
              aria-label="Navegação principal"
              className={cn(
                "qa-rail-scroll min-w-0 flex-1 items-center gap-0.5 overflow-x-auto",
                showInlineNav ? "flex" : "hidden"
              )}
            >
              {TOP_NAV_LINKS.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-1.5 text-[11.5px] font-semibold transition-colors 2xl:h-9 2xl:gap-1.5 2xl:px-2.5 2xl:text-[13px]",
                      active
                        ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                        : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 2xl:h-4 2xl:w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("qa:open-cmd"))}
              title="Buscar tela (Ctrl+K)"
              aria-label="Buscar tela (Ctrl+K)"
              className={cn(
                "inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border bg-[var(--gmax-bg)] text-[13px] text-[var(--gmax-text-muted)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-text)] active:scale-97",
                compactSearchButton ? "w-9 px-0" : "gap-2 px-3"
              )}
            >
              <Search className="h-4 w-4 shrink-0" />
              {!compactSearchButton && (
                <>
                  <span>Buscar tela...</span>
                  <kbd className="rounded border bg-[var(--gmax-surface)] px-1.5 py-0.5 text-[11px] font-semibold">
                    Ctrl+K
                  </kbd>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={refreshAll}
              aria-label="Sincronizar dados"
              title="Sincronizar com Supabase"
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] active:scale-90 sm:flex"
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Alternar tela cheia"
              title="Alternar tela cheia"
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] active:scale-90 lg:flex"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            {/* Seletor de Cor do Sistema */}
            <div ref={accentMenuRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setAccentMenuOpen((v) => !v)}
                aria-expanded={accentMenuOpen}
                aria-haspopup="menu"
                aria-label={`Cor do sistema: ${activeAccentMeta.label}`}
                title={`Cor do sistema: ${activeAccentMeta.label}`}
                className={cn(
                  "flex h-9 items-center gap-1.5 rounded-xl px-2 text-[var(--gmax-text-muted)] transition-colors hover:text-[var(--gmax-text)] focus:outline-none active:scale-95",
                  accentMenuOpen
                    ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                    : "hover:bg-[var(--gmax-surface-muted)]"
                )}
              >
                <Palette className="h-4 w-4 shrink-0" />
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15 dark:ring-white/25"
                  style={{
                    backgroundColor: darkMode
                      ? activeAccentMeta.darkColor
                      : activeAccentMeta.color,
                  }}
                />
              </button>

              {accentMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-1.5 shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
                >
                  <div className="px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-[var(--gmax-text-muted)] uppercase">
                    Cor do Sistema
                  </div>
                  <div className="space-y-0.5">
                    {QA_ACCENT_THEMES.map((theme) => {
                      const active = accentColor === theme.id;
                      const swatch = darkMode ? theme.darkColor : theme.color;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setAccentColor(theme.id as QaAccentColor);
                            setAccentMenuOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                            active
                              ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                              : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-4 w-4 shrink-0 rounded-full ring-2 ring-white shadow-xs dark:ring-black/30"
                              style={{ backgroundColor: swatch }}
                            />
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-bold">
                                {theme.label}
                              </span>
                              <span className="block truncate text-[10.5px] text-[var(--gmax-text-muted)]">
                                {theme.description}
                              </span>
                            </span>
                          </span>
                          {active && <Check className="h-4 w-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? "Ativar tema claro" : "Ativar tema escuro"}
              title={darkMode ? "Ativar tema claro" : "Ativar tema escuro"}
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] active:scale-90 sm:flex"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <NotificationsBell />

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu de navegação"
              title="Menu de navegação"
              className={cn(
                "h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-[var(--gmax-bg)] text-[var(--gmax-text)] hover:border-[var(--gmax-blue)]",
                showInlineNav ? "hidden" : "flex"
              )}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>

            <div ref={userMenuRef} className="relative ml-0.5 border-l pl-1.5 sm:ml-1 sm:pl-3">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-label={`Menu do usuário ${currentUser.full_name}`}
                title={currentUser.full_name}
                className="flex items-center gap-2 rounded-xl p-1 pr-1 transition-colors hover:bg-[var(--gmax-surface-muted)] sm:gap-2.5 sm:pr-2"
              >
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--gmax-border)] text-xs font-bold text-white"
                  style={{
                    background: currentUser.avatar_url
                      ? "var(--gmax-surface-muted)"
                      : `linear-gradient(135deg, ${activeAccentMeta.color}, #06b6d4)`,
                  }}
                >
                  {currentUser.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={currentUser.avatar_url}
                      alt={currentUser.full_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(currentUser.full_name)
                  )}
                </div>
                <div className="hidden text-left leading-tight whitespace-nowrap 2xl:block">
                  <div className="max-w-[140px] truncate text-xs font-bold text-[var(--gmax-text)]">
                    {currentUser.full_name}
                  </div>
                  <div className="max-w-[140px] truncate text-[11px] text-[var(--gmax-text-muted)]">
                    {currentUser.job_title}
                  </div>
                </div>
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-1.5 shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
                >
                  <div className="border-b px-3 py-2">
                    <div className="truncate text-xs font-extrabold text-[var(--gmax-text)]">
                      {currentUser.full_name}
                    </div>
                    <div className="truncate text-[11px] text-[var(--gmax-text-muted)]">
                      {currentUser.email}
                    </div>
                  </div>
                  <div className="space-y-0.5 pt-1">
                    <Link
                      href="/users"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                    >
                      <UserCheck className="h-4 w-4 text-[var(--gmax-blue)]" />
                      <span>Meu Perfil &amp; Users</span>
                    </Link>
                    <Link
                      href="/progressao"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                    >
                      <TrendingUp className="h-4 w-4 text-[var(--gmax-blue)]" />
                      <span>Progressão de telas</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        void logoutUser().then(() => router.replace("/login"));
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sair da conta</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {mobileMenuOpen && !showInlineNav && (
            <div className="absolute top-full right-0 left-0 z-40 border-b bg-[var(--gmax-surface)] p-3 shadow-xl">
              <nav
                aria-label="Navegação do menu"
                className="grid grid-cols-2 gap-1.5 sm:grid-cols-3"
              >
                {MOBILE_NAV_LINKS.map((item) => {
                  const active = pathname === item.href;
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors",
                        active
                          ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                          : "bg-[var(--gmax-bg)]/70 text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 sm:hidden">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void refreshAll();
                      setMobileMenuOpen(false);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-[var(--gmax-bg)] px-3 text-xs font-semibold text-[var(--gmax-text)]"
                  >
                    <RefreshCw
                      className={cn("h-3.5 w-3.5", loading && "animate-spin")}
                    />
                    <span>Sincronizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleDarkMode}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-[var(--gmax-bg)] px-3 text-xs font-semibold text-[var(--gmax-text)]"
                  >
                    {darkMode ? (
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <Moon className="h-3.5 w-3.5" />
                    )}
                    <span>{darkMode ? "Claro" : "Escuro"}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {QA_ACCENT_THEMES.map((theme) => {
                    const active = accentColor === theme.id;
                    const swatch = darkMode ? theme.darkColor : theme.color;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => setAccentColor(theme.id as QaAccentColor)}
                        aria-label={`Usar cor ${theme.label}`}
                        title={theme.label}
                        className={cn(
                          "h-7 w-7 rounded-full border-2 transition-transform",
                          active
                            ? "scale-110 border-[var(--gmax-text)]"
                            : "border-transparent opacity-80"
                        )}
                        style={{ backgroundColor: swatch }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="mt-2 border-t pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logoutUser().then(() => router.replace("/login"));
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sair ({currentUser.full_name})</span>
                </button>
              </div>
            </div>
          )}
        </header>

        {error && (
          <div className="flex items-center justify-between border-b bg-rose-50 px-5 py-2.5 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao conectar no Supabase: {error}</span>
            </span>
            <button
              type="button"
              onClick={refreshAll}
              className="font-semibold underline"
            >
              Tentar novamente
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main
            id="qa-main-scroll"
            className="qa-scroll min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-3.5 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-3"
          >
            <div className="h-full">{children}</div>
          </main>
        </div>
      </div>

      <CommandPalette />

      <ToastViewport />

      <QaSplashLoader />
    </div>
  );
}
