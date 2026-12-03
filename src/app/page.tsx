"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Layers,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { QualityMaxWordmark } from "@/components/brand/QualityMaxLogo";
import { ErpIcon } from "@/components/ui/ErpIcon";
import { ProgressionStatusManagerModal } from "@/components/qa/ProgressionStatusManagerModal";
import { ProgressionScreensModal } from "@/components/qa/ProgressionScreensModal";
import { useQa } from "@/context/QaContext";
import { collectScreenKeysInModule } from "@/data/erp-navigation";
import { QA_STATUS_META, type QaProgressionStatus } from "@/lib/types";
import { cn, formatShortDateBr } from "@/lib/utils";

export default function DashboardHomePage() {
  const {
    railModules,
    allScreens,
    screenReviews,
    developers,
    runs,
    reviewsByKey,
    progressionStatuses,
    getScreenProgressionStatus,
  } = useQa();

  const [statusManagerOpen, setStatusManagerOpen] = useState(false);
  const [selectedModalStatus, setSelectedModalStatus] = useState<{
    status: QaProgressionStatus | null;
    unassignedMode?: boolean;
  } | null>(null);

  const progressionStats = useMemo(() => {
    const countsById = new Map<string, number>();
    let unassignedCount = 0;
    let readyCount = 0;

    for (const scr of allScreens) {
      const st = getScreenProgressionStatus(scr.screenKey);
      if (st) {
        countsById.set(st.id, (countsById.get(st.id) ?? 0) + 1);
        if (st.is_ready) readyCount++;
      } else {
        unassignedCount++;
      }
    }

    const totalScreens = allScreens.length;
    const readyPct = totalScreens
      ? Math.round((readyCount / totalScreens) * 100)
      : 0;

    return {
      totalScreens,
      countsById,
      unassignedCount,
      readyCount,
      readyPct,
    };
  }, [allScreens, getScreenProgressionStatus]);

  const moduleProgress = useMemo(() => {
    return railModules
      .filter((m) => m.children.length > 0)
      .map((mod) => {
        const keys = collectScreenKeysInModule(mod);
        let ready = 0;
        let changed = 0;
        for (const k of keys) {
          const prog = getScreenProgressionStatus(k);
          if (prog?.is_ready) ready++;
          const rev = reviewsByKey.get(k);
          if (rev?.has_changes) changed++;
        }
        return {
          id: mod.id,
          label: mod.label,
          icon: mod.icon,
          total: keys.length,
          ready,
          changed,
          firstKey: keys[0] ?? "/inicio",
          pct: keys.length > 0 ? Math.round((ready / keys.length) * 100) : 0,
        };
      });
  }, [railModules, reviewsByKey, getScreenProgressionStatus]);

  const devStats = useMemo(() => {
    return developers.map((dev) => {
      const assigned = screenReviews.filter((r) => r.developer_id === dev.id);
      const changed = assigned.filter((r) => r.has_changes);
      return {
        dev,
        total: assigned.length,
        changed: changed.length,
      };
    });
  }, [developers, screenReviews]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Hero Banner no padrão GerenteMax */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="relative overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-7 shadow-xs sm:p-9"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[var(--gmax-blue-soft)] blur-2xl" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <QualityMaxWordmark size="md" />
            <h1 className="mt-4 text-xl font-extrabold text-[var(--gmax-text)] sm:text-2xl">
              Central de Quality Assurance do ERP GerenteMax
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--gmax-text-muted)]">
              Navegue pela árvore oficial da sidebar do ERP, vincule checklists
              personalizados a cada tela, cole prints/vídeos direto com{" "}
              <kbd className="rounded border bg-[var(--gmax-bg)] px-1.5 py-0.5 text-xs font-bold">
                Ctrl+V
              </kbd>{" "}
              e acompanhe as alterações por desenvolvedor no relatório lateral.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
              <Link
                href="/checklists"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--gmax-blue-hover)]"
              >
                <ClipboardList className="h-4.5 w-4.5" />
                <span>Criar & Lançar Checklist</span>
              </Link>
            </motion.div>
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
              <Link
                href="/desenvolvedores"
                className="inline-flex items-center gap-2 rounded-xl border bg-[var(--gmax-surface)] px-5 py-3 text-sm font-semibold text-[var(--gmax-text)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
              >
                <Users className="h-4.5 w-4.5" />
                <span>Cadastro de Devs ({developers.length})</span>
              </Link>
            </motion.div>
          </div>
        </div>
      </motion.section>

      {/* Progressão das Telas (Status configuráveis + Modal de filtros) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-[var(--gmax-surface)] px-5 py-4 shadow-xs">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-extrabold text-[var(--gmax-text)]">
                Progressão das Telas
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {progressionStats.readyCount} de{" "}
                  {progressionStats.totalScreens} telas prontas (
                  {progressionStats.readyPct}%)
                </span>
              </span>
            </div>
            <p className="text-xs text-[var(--gmax-text-muted)]">
              Acompanhe o estágio de prontidão de cada tela. Clique em um card para visualizar e filtrar todas as telas daquele status.
            </p>
            <div className="h-2 max-w-md overflow-hidden rounded-full bg-[var(--gmax-surface-muted)]">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progressionStats.readyPct}%` }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="h-full rounded-full bg-emerald-500"
              />
            </div>
          </div>

          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => setStatusManagerOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-4 py-2.5 text-xs font-bold text-[var(--gmax-blue)] transition-colors hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Criar / Gerenciar Status</span>
          </motion.button>
        </div>

        {progressionStatuses.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-[var(--gmax-surface)] py-12 text-center">
            <Layers className="mb-2.5 h-8 w-8 text-[var(--gmax-text-muted)]/60" />
            <p className="text-sm font-bold text-[var(--gmax-text)]">
              Nenhum status de progressão cadastrado ainda
            </p>
            <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
              Crie um status de progressão para gerar cards automáticos neste painel.
            </p>
            <button
              type="button"
              onClick={() => setStatusManagerOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--gmax-blue-hover)]"
            >
              <Plus className="h-4 w-4" />
              <span>Criar primeiro status</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {progressionStatuses.map((st) => {
              const count = progressionStats.countsById.get(st.id) ?? 0;
              const pct = progressionStats.totalScreens
                ? Math.round((count / progressionStats.totalScreens) * 100)
                : 0;

              return (
                <motion.button
                  key={st.id}
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{ type: "spring", stiffness: 360, damping: 26 }}
                  onClick={() => setSelectedModalStatus({ status: st })}
                  className="group relative overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-5 text-left shadow-xs transition-[border-color,box-shadow] hover:border-[var(--gmax-blue)]/60 hover:shadow-md"
                >
                  <div
                    className="absolute inset-x-0 top-0 h-1"
                    style={{ backgroundColor: st.color }}
                  />

                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white dark:ring-slate-900"
                        style={{ backgroundColor: st.color }}
                      />
                      <span className="truncate text-[13.5px] font-bold text-[var(--gmax-text)] group-hover:text-[var(--gmax-blue)]">
                        {st.name}
                      </span>
                    </div>

                    {st.is_ready ? (
                      <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Pronta
                      </span>
                    ) : st.is_default ? (
                      <span className="shrink-0 rounded-full border bg-[var(--gmax-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-text-muted)]">
                        Padrão
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-[var(--gmax-text)]">
                      {count}
                    </span>
                    <span className="text-xs font-medium text-[var(--gmax-text-muted)]">
                      de {progressionStats.totalScreens} telas ({pct}%)
                    </span>
                  </div>

                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--gmax-surface-muted)]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.45, ease: "easeOut" }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: st.color }}
                    />
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[var(--gmax-text-muted)]">
                    <span className="truncate">
                      {st.description || "Clique para ver e filtrar as telas"}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--gmax-blue)] opacity-80 transition-opacity group-hover:opacity-100">
                      <span>Filtrar</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </motion.button>
              );
            })}

            {progressionStats.unassignedCount > 0 && (
              <motion.button
                type="button"
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.99 }}
                transition={{ type: "spring", stiffness: 360, damping: 26 }}
                onClick={() =>
                  setSelectedModalStatus({ status: null, unassignedMode: true })
                }
                className="group relative overflow-hidden rounded-2xl border border-dashed bg-[var(--gmax-surface)] p-5 text-left shadow-xs transition-[border-color,box-shadow] hover:border-[var(--gmax-blue)]/60 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 shrink-0 rounded-full bg-slate-400" />
                    <span className="text-[13.5px] font-bold text-[var(--gmax-text)]">
                      Sem Status Definido
                    </span>
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-[var(--gmax-text)]">
                    {progressionStats.unassignedCount}
                  </span>
                  <span className="text-xs font-medium text-[var(--gmax-text-muted)]">
                    de {progressionStats.totalScreens} telas
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-[var(--gmax-text-muted)]">
                  <span>Telas sem progressão definida</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--gmax-blue)]">
                    <span>Filtrar</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </motion.button>
            )}
          </div>
        )}
      </section>

      {/* Cobertura por Módulo do ERP */}
      <section className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--gmax-text)]">
              Módulos da Sidebar ERP
            </h2>
            <p className="text-xs text-[var(--gmax-text-muted)]">
              Clique em um módulo para iniciar ou acompanhar a progressão QA das telas.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {moduleProgress.map((mod) => (
            <motion.div
              key={mod.id}
              whileHover={{ y: -2 }}
              transition={{ duration: 0.15 }}
            >
              <Link
                href={`/tela?key=${encodeURIComponent(mod.firstKey)}`}
                className="group block rounded-2xl border bg-[var(--gmax-bg)]/50 p-4 transition-all hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-surface)] hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                      <ErpIcon name={mod.icon} className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[var(--gmax-text)]">
                        {mod.label}
                      </div>
                      <div className="text-xs text-[var(--gmax-text-muted)]">
                        {mod.ready}/{mod.total} telas prontas
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4.5 w-4.5 text-[var(--gmax-text-muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--gmax-blue)]" />
                </div>

                <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[var(--gmax-border)]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${mod.pct}%` }}
                    transition={{ duration: 0.45 }}
                    className="h-full rounded-full bg-emerald-500"
                  />
                </div>
                {mod.changed > 0 && (
                  <div className="mt-2.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    {mod.changed} tela(s) com alteração
                  </div>
                )}
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Devs + Últimos Checklists Lançados */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[var(--gmax-text)]">
                Desenvolvedores Responsáveis
              </h2>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                Equipe vinculada às alterações das telas.
              </p>
            </div>
            <Link
              href="/desenvolvedores"
              className="text-xs font-semibold text-[var(--gmax-blue)] hover:underline"
            >
              Gerenciar Devs →
            </Link>
          </div>

          <div className="space-y-3">
            {devStats.map(({ dev, total, changed }) => (
              <div
                key={dev.id}
                className="flex items-center justify-between rounded-xl border bg-[var(--gmax-bg)]/50 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: dev.avatar_color }}
                  >
                    {dev.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[var(--gmax-text)]">
                      {dev.name}
                    </div>
                    <div className="text-xs text-[var(--gmax-text-muted)]">
                      {dev.role}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-lg bg-[var(--gmax-surface)] px-2.5 py-1 font-semibold text-[var(--gmax-text)]">
                    {total} telas
                  </span>
                  {changed > 0 && (
                    <span className="rounded-lg bg-amber-100 px-2.5 py-1 font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      {changed} alt.
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[var(--gmax-text)]">
                Últimas Atividades & Lançamentos
              </h2>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                Checklists recentes vinculados às telas.
              </p>
            </div>
            <Link
              href="/checklists"
              className="text-xs font-semibold text-[var(--gmax-blue)] hover:underline"
            >
              Ver todos →
            </Link>
          </div>

          {runs.length === 0 && screenReviews.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-12 text-center">
              <ShieldAlert className="mb-2.5 h-8 w-8 text-[var(--gmax-text-muted)]/60" />
              <p className="text-sm font-semibold text-[var(--gmax-text)]">
                Nenhum checklist lançado ainda
              </p>
              <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
                Escolha uma tela na sidebar ou vá em Checklists para lançar seu primeiro teste.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {runs.slice(0, 5).map((r) => (
                <Link
                  key={r.id}
                  href={`/tela?key=${encodeURIComponent(r.screen_key)}`}
                  className="flex items-center justify-between rounded-xl border bg-[var(--gmax-bg)]/50 px-4 py-3 transition-colors hover:border-[var(--gmax-blue)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[var(--gmax-text)]">
                      {r.title}
                    </div>
                    <div className="truncate text-xs text-[var(--gmax-text-muted)]">
                      {r.screen_name} ({r.module_name}) •{" "}
                      {formatShortDateBr(r.launched_at)}
                    </div>
                  </div>
                  <span
                    className={cn(
                      "ml-3 shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      r.status === "concluido"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : r.status === "reprovado"
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-sky-200 bg-sky-50 text-sky-700"
                    )}
                  >
                    {r.status === "concluido"
                      ? "Concluído"
                      : r.status === "reprovado"
                      ? "Reprovado"
                      : "Em andamento"}
                  </span>
                </Link>
              ))}

              {runs.length === 0 &&
                screenReviews.slice(0, 5).map((rev) => (
                  <Link
                    key={rev.id}
                    href={`/tela?key=${encodeURIComponent(rev.screen_key)}`}
                    className="flex items-center justify-between rounded-xl border bg-[var(--gmax-bg)]/50 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[var(--gmax-text)]">
                        {rev.screen_name}
                      </div>
                      <div className="truncate text-xs text-[var(--gmax-text-muted)]">
                        {rev.module_name}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                        QA_STATUS_META[rev.status].badgeClass
                      )}
                    >
                      {QA_STATUS_META[rev.status].label}
                    </span>
                  </Link>
                ))}
            </div>
          )}
        </section>
      </div>

      <ProgressionStatusManagerModal
        open={statusManagerOpen}
        onClose={() => setStatusManagerOpen(false)}
      />

      <ProgressionScreensModal
        open={Boolean(selectedModalStatus)}
        status={
          selectedModalStatus?.status
            ? progressionStatuses.find(
                (s) => s.id === selectedModalStatus.status?.id
              ) ?? selectedModalStatus.status
            : null
        }
        unassignedMode={selectedModalStatus?.unassignedMode}
        onClose={() => setSelectedModalStatus(null)}
      />
    </div>
  );
}
