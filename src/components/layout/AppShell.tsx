"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  Home,
  Maximize2,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Users,
  X,
  AlertCircle,
} from "lucide-react";
import { ErpSidebar } from "./ErpSidebar";
import { ReportCornerPanel } from "./ReportCornerPanel";
import { QualityMaxWordmark } from "@/components/brand/QualityMaxLogo";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { useQa } from "@/context/QaContext";
import { getAllErpScreens } from "@/data/erp-navigation";
import { ERP_HOMOLOG_BASE_URL } from "@/lib/supabase";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    darkMode,
    toggleDarkMode,
    reportOpen,
    setReportOpen,
    refreshAll,
    loading,
    error,
    toasts,
    dismissToast,
  } = useQa();

  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const allScreens = useMemo(() => getAllErpScreens(), []);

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
  }, [cmdQuery, allScreens]);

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
          <div className="h-screen w-[76px] shrink-0 bg-[var(--gmax-rail-bg)]" />
        }
      >
        <ErpSidebar />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Topbar no padrão GerenteMax */}
        <header className="no-print flex h-14 shrink-0 items-center justify-between border-b bg-[var(--gmax-surface)] px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2.5">
              <QualityMaxWordmark size="sm" />
            </Link>

            <nav className="hidden items-center gap-1 md:flex">
              <Link
                href="/"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  pathname === "/"
                    ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                    : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                <Home className="h-3.5 w-3.5" />
                <span>Início</span>
              </Link>
              <Link
                href="/checklists"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  pathname === "/checklists"
                    ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                    : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                <span>Checklists</span>
              </Link>
              <Link
                href="/desenvolvedores"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  pathname === "/desenvolvedores"
                    ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                    : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Desenvolvedores</span>
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              title="Abrir pesquisa (Ctrl+K)"
              className="inline-flex items-center gap-2 rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1.5 text-xs text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-text)]"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Buscar tela...</span>
              <kbd className="hidden rounded border bg-[var(--gmax-surface)] px-1 text-[10px] font-semibold sm:inline">
                Ctrl+K
              </kbd>
            </button>

            <a
              href={ERP_HOMOLOG_BASE_URL}
              target="_blank"
              rel="noreferrer"
              title="Abrir ERP Homologação"
              className="hidden items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)] lg:inline-flex"
            >
              <span>ERP Homolog</span>
              <ExternalLink className="h-3 w-3" />
            </a>

            <button
              type="button"
              onClick={refreshAll}
              title="Sincronizar com Supabase"
              className="rounded-lg p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Alternar tela cheia"
              className="hidden rounded-lg p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)] sm:inline-flex"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? "Ativar tema claro" : "Ativar tema escuro"}
              className="rounded-lg p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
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
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                reportOpen
                  ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                  : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Relatório</span>
            </button>

            <div className="ml-1 hidden items-center gap-2 border-l pl-3 xl:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--gmax-blue-soft)] text-xs font-bold text-[var(--gmax-blue)]">
                QA
              </div>
              <div className="leading-tight">
                <div className="text-xs font-semibold text-[var(--gmax-text)]">
                  Quality Max
                </div>
                <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
                  Homologação - Frota
                </div>
              </div>
            </div>
          </div>
        </header>

        {error && (
          <div className="flex items-center justify-between border-b bg-rose-50 px-4 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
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
            {children}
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
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
            >
              <div className="flex items-center gap-2.5 border-b px-4 py-3">
                <Search className="h-4 w-4 text-[var(--gmax-blue)]" />
                <input
                  autoFocus
                  type="text"
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  placeholder="Digite o nome da tela ou rota do ERP (ex: Veículos, Frete, Fluxos)..."
                  className="flex-1 bg-transparent text-sm text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCmdOpen(false)}
                  className="rounded p-1 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="qa-scroll max-h-80 overflow-y-auto p-2">
                {cmdResults.map((s) => (
                  <button
                    key={s.screenKey}
                    type="button"
                    onClick={() => {
                      setCmdOpen(false);
                      setCmdQuery("");
                      router.push(`/tela?key=${encodeURIComponent(s.screenKey)}`);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-[var(--gmax-surface-muted)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <ErpIcon
                        name={s.icon}
                        className="h-4 w-4 text-[var(--gmax-blue)]"
                      />
                      <span>
                        <span className="block text-xs font-semibold text-[var(--gmax-text)]">
                          {s.label}
                        </span>
                        <span className="block text-[11px] text-[var(--gmax-text-muted)]">
                          {s.breadcrumb.join(" › ")}
                        </span>
                      </span>
                    </span>
                    <code className="rounded bg-[var(--gmax-bg)] px-1.5 py-0.5 text-[10.5px] text-[var(--gmax-text-muted)]">
                      {s.screenKey}
                    </code>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toasts */}
      <div className="no-print fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-lg",
                t.type === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200"
                  : "border-emerald-200 bg-[var(--gmax-surface)] text-[var(--gmax-text)] dark:border-emerald-800"
              )}
            >
              {t.type === "error" ? (
                <AlertCircle className="h-4 w-4 text-rose-500" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              )}
              <span>{t.title}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="ml-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
