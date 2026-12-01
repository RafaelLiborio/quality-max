"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  FileText,
  Home,
  Info,
  Layers,
  Maximize2,
  Moon,
  RefreshCw,
  Search,
  SquareKanban,
  Sun,
  Users,
  X,
} from "lucide-react";
import { ErpSidebar } from "./ErpSidebar";
import { ReportCornerPanel } from "./ReportCornerPanel";
import { QualityMaxWordmark } from "@/components/brand/QualityMaxLogo";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { useQa, useToasts } from "@/context/QaContext";
import { cn } from "@/lib/utils";

const TOP_NAV_LINKS = [
  { href: "/", label: "Início", icon: Home },
  { href: "/checklists", label: "Checklists", icon: ClipboardList },
  { href: "/boards", label: "Boards", icon: SquareKanban },
  { href: "/desenvolvedores", label: "Desenvolvedores", icon: Users },
  { href: "/modulos", label: "Telas & Módulos", icon: Layers },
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
              "pointer-events-auto relative w-full cursor-grab overflow-hidden rounded-xl border bg-[var(--gmax-surface)]/95 px-3.5 py-2.5 text-[13px] font-semibold text-[var(--gmax-text)] shadow-lg backdrop-blur-md active:cursor-grabbing",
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

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    allScreens,
    darkMode,
    toggleDarkMode,
    reportOpen,
    setReportOpen,
    refreshAll,
    loading,
    error,
  } = useQa();

  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const cmdResults = useMemo(() => {
    if (!cmdOpen) return [];
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return allScreens.slice(0, 12);
    return allScreens
      .filter(
        (s) =>
          s.label.toLowerCase().includes(q) ||
          s.screenKey.toLowerCase().includes(q) ||
          s.moduleName.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [cmdOpen, cmdQuery, allScreens]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--gmax-bg)] text-[var(--gmax-text)]">
      <Suspense
        fallback={
          <div className="h-screen w-[84px] shrink-0 bg-[var(--gmax-rail-bg)]" />
        }
      >
        <ErpSidebar />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Topbar responsiva em linha única no padrão GerenteMax */}
        <header className="no-print flex h-16 shrink-0 items-center justify-between gap-3 border-b bg-[var(--gmax-surface)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 lg:gap-5">
            <Link href="/" className="flex shrink-0 items-center">
              <QualityMaxWordmark size="sm" />
            </Link>

            <nav className="hidden items-center gap-1 md:flex">
              {TOP_NAV_LINKS.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "relative inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-[13px] font-semibold transition-colors lg:px-3",
                      active
                        ? "text-[var(--gmax-blue)]"
                        : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="topbar-active-pill"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-xl bg-[var(--gmax-blue-soft)]"
                      />
                    )}
                    <Icon className="relative z-10 h-4 w-4 shrink-0" />
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              title="Buscar tela (Ctrl+K)"
              className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border bg-[var(--gmax-bg)] px-3 text-[13px] text-[var(--gmax-text-muted)] transition-all hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-text)] active:scale-97"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="hidden xl:inline">Buscar tela...</span>
              <kbd className="hidden rounded border bg-[var(--gmax-surface)] px-1.5 py-0.5 text-[11px] font-semibold 2xl:inline">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={refreshAll}
              title="Sincronizar com Supabase"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--gmax-text-muted)] transition-transform hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] active:scale-90"
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Alternar tela cheia"
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--gmax-text-muted)] transition-transform hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] active:scale-90 sm:flex"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? "Ativar tema claro" : "Ativar tema escuro"}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--gmax-text-muted)] transition-transform hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] active:scale-90"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setReportOpen(!reportOpen)}
              title="Alternar painel de relatório"
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[13px] font-semibold transition-all active:scale-96",
                reportOpen
                  ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                  : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              )}
            >
              <FileText className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Relatório</span>
            </button>

            <div className="ml-1 hidden shrink-0 items-center gap-2.5 border-l pl-3 2xl:flex">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--gmax-blue-soft)] text-xs font-bold text-[var(--gmax-blue)]">
                QA
              </div>
              <div className="leading-tight whitespace-nowrap">
                <div className="text-xs font-semibold text-[var(--gmax-text)]">
                  Quality Max
                </div>
                <div className="text-[11px] text-[var(--gmax-text-muted)]">
                  Plataforma QA
                </div>
              </div>
            </div>
          </div>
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
          <main className="qa-scroll min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="h-full"
            >
              {children}
            </motion.div>
          </main>
          <ReportCornerPanel />
        </div>
      </div>

      {/* Modal de Pesquisa Rápida Ctrl+K */}
      <AnimatePresence>
        {cmdOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCmdOpen(false)}
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-4 pt-20 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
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
                  placeholder="Digite o nome da tela ou rota do ERP (ex: Veículos, Frete, Fluxos)..."
                  className="flex-1 bg-transparent text-base text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCmdOpen(false)}
                  className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="qa-scroll max-h-96 overflow-y-auto p-2.5">
                {cmdResults.map((s) => (
                  <button
                    key={s.screenKey}
                    type="button"
                    onClick={() => {
                      setCmdOpen(false);
                      setCmdQuery("");
                      router.push(`/tela?key=${encodeURIComponent(s.screenKey)}`);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--gmax-surface-muted)]"
                  >
                    <span className="flex items-center gap-3">
                      <ErpIcon
                        name={s.icon}
                        className="h-4.5 w-4.5 text-[var(--gmax-blue)]"
                      />
                      <span>
                        <span className="block text-sm font-semibold text-[var(--gmax-text)]">
                          {s.label}
                        </span>
                        <span className="block text-xs text-[var(--gmax-text-muted)]">
                          {s.breadcrumb.join(" › ")}
                        </span>
                      </span>
                    </span>
                    <code className="rounded-lg bg-[var(--gmax-bg)] px-2 py-1 text-xs text-[var(--gmax-text-muted)]">
                      {s.screenKey}
                    </code>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ToastViewport />
    </div>
  );
}
