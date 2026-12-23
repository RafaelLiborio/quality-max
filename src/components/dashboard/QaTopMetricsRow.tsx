"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  AlertOctagon,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FlaskConical,
  XCircle,
} from "lucide-react";
import type { QaDashboardMetrics } from "@/lib/qa-dashboard";
import { cn } from "@/lib/utils";

export type DrilldownTopic = "to_test" | "tested_day" | "critical";

interface QaTopMetricsRowProps {
  metrics: QaDashboardMetrics;
  onOpenDrilldown: (topic: DrilldownTopic) => void;
}

export function QaTopMetricsRow({
  metrics,
  onOpenDrilldown,
}: QaTopMetricsRowProps) {
  const { toTest, testedDay, critical } = metrics;

  // Anel SVG Para Testar: proporção da fila ativa frente ao total do fluxo do dia
  const queueTotal = toTest.count + toTest.inTestCount + testedDay.totalTested;
  const toTestPct =
    queueTotal > 0 ? Math.round((toTest.count / queueTotal) * 100) : 0;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const toTestDash = (toTestPct / 100) * circumference;

  // Donut SVG Testado: Aprovados (esmeralda) + Reprovados (rosa) sobre demanda do dia
  const demandBase = Math.max(testedDay.dailyDemandTotal, testedDay.totalTested, 1);
  const approvedArc =
    testedDay.totalTested > 0
      ? (testedDay.approvedCount / demandBase) * circumference
      : 0;
  const rejectedArc =
    testedDay.totalTested > 0
      ? (testedDay.rejectedCount / demandBase) * circumference
      : 0;

  // Barras de faixa de atraso do Crítico
  const maxBucket = Math.max(
    critical.buckets.d1_2,
    critical.buckets.d3_5,
    critical.buckets.d6_plus,
    1
  );

  return (
    <section className="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @4xl:grid-cols-3">
      {/* 1. PARA TESTAR (Aguardando teste) */}
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ duration: 0.16 }}
        onClick={() => onOpenDrilldown("to_test")}
        role="button"
        tabIndex={0}
        aria-label={`Para Testar: ${toTest.count} cards na fila. Ver cards`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenDrilldown("to_test");
          }
        }}
        className="@container group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs transition-[transform,border-color,box-shadow] duration-150 hover:border-amber-400/70 hover:shadow-md"
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-400" />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <Clock className="h-4 w-4" />
              </span>
              <h2 className="truncate text-sm font-extrabold text-[var(--gmax-text)]">
                Para Testar
              </h2>
            </div>
            <p className="mt-1 text-[11.5px] text-[var(--gmax-text-muted)]">
              Aguardando teste
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--gmax-bg)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--gmax-text-muted)] group-hover:text-[var(--gmax-blue)]">
            <span>Ver cards</span>
            <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>

        <div className="my-4 flex flex-col items-center gap-4 @[285px]:flex-row @[285px]:items-center">
          <div className="relative flex h-26 w-26 shrink-0 items-center justify-center sm:h-28 sm:w-28">
            <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                className="text-[var(--gmax-surface-muted)]"
              />
              <motion.circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke="url(#gradToTest)"
                strokeWidth="10"
                strokeLinecap="round"
                initial={{ strokeDasharray: `0 ${circumference}` }}
                animate={{
                  strokeDasharray: `${toTestDash} ${circumference}`,
                }}
                transition={{ duration: 0.65, ease: "easeOut" }}
              />
              <defs>
                <linearGradient id="gradToTest" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#ea580c" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-extrabold text-[var(--gmax-text)]">
                {toTest.count}
              </span>
              <span className="text-[10px] font-bold tracking-wide text-[var(--gmax-text-muted)] uppercase">
                na fila
              </span>
            </div>
          </div>

          <div className="w-full min-w-0 flex-1 space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-[var(--gmax-bg)]/70 px-3 py-1.5">
              <span className="inline-flex items-center gap-1.5 text-[var(--gmax-text-muted)]">
                <FlaskConical className="h-3.5 w-3.5 text-violet-500" />
                <span>Em teste agora</span>
              </span>
              <span className="font-extrabold text-[var(--gmax-text)]">
                {toTest.inTestCount}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-[var(--gmax-bg)]/70 px-3 py-1.5">
              <span className="inline-flex items-center gap-1.5 text-[var(--gmax-text-muted)]">
                <CalendarClock className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                <span>Com prazo QA</span>
              </span>
              <span className="font-extrabold text-[var(--gmax-text)]">
                {toTest.withQaDeadlineCount}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10.5px] font-semibold text-[var(--gmax-text-muted)]">
              <span className="rounded-md bg-[var(--gmax-surface-muted)] px-2 py-0.5">
                {toTest.byType.tarefa}{" "}
                {toTest.byType.tarefa === 1 ? "Tarefa" : "Tarefas"}
              </span>
              {toTest.byType.alteracao > 0 && (
                <span className="rounded-md bg-amber-500/12 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                  {toTest.byType.alteracao} Alt.
                </span>
              )}
              {toTest.byType.bug > 0 && (
                <span className="rounded-md bg-rose-500/12 px-2 py-0.5 text-rose-700 dark:text-rose-300">
                  {toTest.byType.bug}{" "}
                  {toTest.byType.bug === 1 ? "Bug" : "Bugs"}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t pt-2.5 text-[11px] text-[var(--gmax-text-muted)]">
          <span>Participação no fluxo do dia</span>
          <span className="font-extrabold text-amber-600 dark:text-amber-400">
            {toTestPct}%
          </span>
        </div>
      </motion.div>

      {/* 2. TESTADO (Em teste -> Aprovado | Reprovado no dia) */}
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ duration: 0.16 }}
        onClick={() => onOpenDrilldown("tested_day")}
        role="button"
        tabIndex={0}
        aria-label={`Testado: ${testedDay.totalTested} cards no dia. Ver cards`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenDrilldown("tested_day");
          }
        }}
        className="@container group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs transition-[transform,border-color,box-shadow] duration-150 hover:border-emerald-400/70 hover:shadow-md"
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <h2 className="truncate text-sm font-extrabold text-[var(--gmax-text)]">
                Testado
              </h2>
            </div>
            <p className="mt-1 text-[11.5px] text-[var(--gmax-text-muted)]">
              Aprovados e reprovados no dia
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--gmax-bg)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--gmax-text-muted)] group-hover:text-[var(--gmax-blue)]">
            <span>Ver cards</span>
            <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>

        <div className="my-4 flex flex-col items-center gap-4 @[285px]:flex-row @[285px]:items-center">
          <div className="relative flex h-26 w-26 shrink-0 items-center justify-center sm:h-28 sm:w-28">
            <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                className="text-[var(--gmax-surface-muted)]"
              />
              {approvedArc > 0 && (
                <motion.circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="10"
                  strokeLinecap="round"
                  initial={{ strokeDasharray: `0 ${circumference}` }}
                  animate={{
                    strokeDasharray: `${approvedArc} ${circumference}`,
                  }}
                  transition={{ duration: 0.65, ease: "easeOut" }}
                />
              )}
              {rejectedArc > 0 && (
                <motion.circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="#f43f5e"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDashoffset={-approvedArc}
                  initial={{ strokeDasharray: `0 ${circumference}` }}
                  animate={{
                    strokeDasharray: `${rejectedArc} ${circumference}`,
                  }}
                  transition={{ duration: 0.65, ease: "easeOut", delay: 0.08 }}
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-extrabold text-[var(--gmax-text)]">
                {testedDay.totalTested}
              </span>
              <span className="text-[10px] font-bold tracking-wide text-[var(--gmax-text-muted)] uppercase">
                no dia
              </span>
            </div>
          </div>

          <div className="w-full min-w-0 flex-1 space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 px-3 py-1.5 text-emerald-700 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Aprovados</span>
              </span>
              <span className="font-extrabold">{testedDay.approvedCount}</span>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-rose-500/10 px-3 py-1.5 text-rose-700 dark:text-rose-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <XCircle className="h-3.5 w-3.5" />
                <span>Reprovados</span>
              </span>
              <span className="font-extrabold">{testedDay.rejectedCount}</span>
            </div>

            <div className="flex items-center justify-between px-1 text-[11px] text-[var(--gmax-text-muted)]">
              <span>Taxa de aprovação</span>
              <span className="font-extrabold text-[var(--gmax-text)]">
                {testedDay.approvalRate}%
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t pt-2.5 text-[11px] text-[var(--gmax-text-muted)]">
          <span>
            {testedDay.totalTested} de {testedDay.dailyDemandTotal} demandas do dia
          </span>
          <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
            {testedDay.completionPct}%
          </span>
        </div>
      </motion.div>

      {/* 3. CRÍTICO (Prazo de entrega QA vencido) */}
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ duration: 0.16 }}
        onClick={() => onOpenDrilldown("critical")}
        role="button"
        tabIndex={0}
        aria-label={`Crítico: ${critical.count} prazos QA em atraso. Ver cards`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenDrilldown("critical");
          }
        }}
        className={cn(
          "@container group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs transition-[transform,border-color,box-shadow] duration-150 hover:shadow-md @2xl:col-span-2 @4xl:col-span-1",
          critical.count > 0
            ? "border-rose-300/80 hover:border-rose-500 dark:border-rose-900/70"
            : "hover:border-emerald-400/70"
        )}
      >
        <div
          className={cn(
            "absolute inset-x-0 top-0 h-1",
            critical.count > 0
              ? "bg-gradient-to-r from-rose-600 via-red-500 to-orange-500"
              : "bg-gradient-to-r from-emerald-500 to-teal-400"
          )}
        />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                  critical.count > 0
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                )}
              >
                <AlertOctagon className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-extrabold text-[var(--gmax-text)]">
                Crítico
              </h2>
              <span className="rounded-full border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--gmax-blue)]">
                Prazo QA
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-[var(--gmax-text-muted)]">
              Prazos QA em atraso
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--gmax-bg)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--gmax-text-muted)] group-hover:text-[var(--gmax-blue)]">
            <span>Ver cards</span>
            <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>

        <div className="my-4 flex flex-col items-center gap-4 @[285px]:flex-row @[285px]:items-center">
          <div
            className={cn(
              "flex h-26 w-26 shrink-0 flex-col items-center justify-center rounded-2xl border sm:h-28 sm:w-28",
              critical.count > 0
                ? "border-rose-200 bg-rose-50/70 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300"
                : "border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-300"
            )}
          >
            <span className="text-4xl font-extrabold leading-none">
              {critical.count}
            </span>
            <span className="mt-1.5 text-[10px] font-extrabold tracking-wide uppercase">
              em atraso
            </span>
          </div>

          <div className="w-full min-w-0 flex-1 space-y-2.5 text-[11.5px]">
            {[
              {
                label: "1–2 dias",
                count: critical.buckets.d1_2,
                color: "bg-amber-500",
              },
              {
                label: "3–5 dias",
                count: critical.buckets.d3_5,
                color: "bg-orange-500",
              },
              {
                label: "6+ dias",
                count: critical.buckets.d6_plus,
                color: "bg-rose-600",
              },
            ].map((b) => (
              <div key={b.label} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--gmax-text-muted)]">
                    {b.label}
                  </span>
                  <span className="font-extrabold text-[var(--gmax-text)]">
                    {b.count}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--gmax-surface-muted)]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{
                      width:
                        b.count > 0
                          ? `${Math.max(12, Math.round((b.count / maxBucket) * 100))}%`
                          : "0%",
                    }}
                    transition={{ duration: 0.45 }}
                    className={cn("h-full rounded-full", b.color)}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t pt-2.5 text-[11px] text-[var(--gmax-text-muted)]">
          <span>Prazos marcados como Dev são ignorados</span>
          <span
            className={cn(
              "font-extrabold",
              critical.dueTodayCards.length > 0
                ? "text-amber-600 dark:text-amber-400"
                : "text-[var(--gmax-text)]"
            )}
          >
            {critical.dueTodayCards.length === 1
              ? "1 vence hoje"
              : `${critical.dueTodayCards.length} vencem hoje`}
          </span>
        </div>
      </motion.div>
    </section>
  );
}
