"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import type { MonthlyDayPoint, QaDashboardMetrics } from "@/lib/qa-dashboard";
import { cn } from "@/lib/utils";

interface QaMonthlyProductivityChartProps {
  metrics: QaDashboardMetrics;
  onShiftMonth: (deltaMonths: number) => void;
  onSelectDay: (day: MonthlyDayPoint) => void;
}

export function QaMonthlyProductivityChart({
  metrics,
  onShiftMonth,
  onSelectDay,
}: QaMonthlyProductivityChartProps) {
  const { monthly, monthLabel, todayKey } = metrics;
  const [viewMode, setViewMode] = useState<"daily" | "cumulative">("daily");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 620;
  const height = 270;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 24;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baseY = padTop + plotH;

  const yMax = useMemo(() => {
    if (viewMode === "cumulative") {
      const rawMax = Math.max(monthly.monthTotal, 1);
      return rawMax <= 4 ? 5 : Math.ceil(rawMax * 1.15);
    }
    const rawMax = Math.max(...monthly.days.map((d) => d.total), 0);
    if (rawMax <= 4) return 5;
    return Math.ceil(rawMax * 1.2);
  }, [monthly.days, monthly.monthTotal, viewMode]);

  const yTicks = useMemo(() => {
    const steps = 4;
    const arr: { value: number; y: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const val = Math.round((yMax / steps) * i);
      const y = baseY - (val / yMax) * plotH;
      arr.push({ value: val, y });
    }
    return arr;
  }, [yMax, baseY, plotH]);

  const avgY =
    viewMode === "daily" && monthly.avgPerActiveDay > 0
      ? baseY - (monthly.avgPerActiveDay / yMax) * plotH
      : null;

  const slotW = plotW / Math.max(monthly.days.length, 1);
  const barW = Math.max(5, Math.min(14, slotW * 0.62));

  // Cumulative polyline + smooth path
  const cumPoints = useMemo(() => {
    const stepX = plotW / Math.max(monthly.days.length - 1, 1);
    return monthly.days.map((d, idx) => ({
      x: padLeft + idx * stepX,
      y: baseY - (d.cumulative / yMax) * plotH,
    }));
  }, [monthly.days, plotW, plotH, padLeft, baseY, yMax]);

  const cumLinePath = useMemo(() => {
    if (cumPoints.length === 0) return "";
    return cumPoints
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(" ");
  }, [cumPoints]);

  const cumAreaPath = useMemo(() => {
    if (cumPoints.length === 0) return "";
    const first = cumPoints[0];
    const last = cumPoints[cumPoints.length - 1];
    return `${cumLinePath} L ${last.x.toFixed(2)} ${baseY.toFixed(
      2
    )} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`;
  }, [cumLinePath, cumPoints, baseY]);

  const hoveredDay =
    hoveredIdx !== null ? monthly.days[hoveredIdx] ?? null : null;

  return (
    <section className="@container flex flex-col justify-between rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-xs sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <BarChart3 className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-extrabold text-[var(--gmax-text)] sm:text-base">
              Produtividade do Mês
            </h2>
            <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--gmax-blue)]">
              {monthLabel}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
            Tudo o que foi testado no mês baseado nas demandas diárias de QA ({monthly.currentQueueCount} na fila atual).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border bg-[var(--gmax-bg)] p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setViewMode("daily")}
              className={cn(
                "rounded-lg px-2.5 py-1 transition-colors",
                viewMode === "daily"
                  ? "bg-[var(--gmax-surface)] text-[var(--gmax-blue)] shadow-xs"
                  : "text-[var(--gmax-text-muted)]"
              )}
            >
              Diário
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cumulative")}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors",
                viewMode === "cumulative"
                  ? "bg-[var(--gmax-surface)] text-[var(--gmax-blue)] shadow-xs"
                  : "text-[var(--gmax-text-muted)]"
              )}
            >
              <TrendingUp className="h-3 w-3" />
              <span>Acumulado</span>
            </button>
          </div>

          <div className="flex items-center rounded-xl border bg-[var(--gmax-bg)] p-0.5">
            <button
              type="button"
              onClick={() => onShiftMonth(-1)}
              title="Mês anterior"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-text)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onShiftMonth(1)}
              title="Próximo mês"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-text)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* SVG Chart */}
      <div className="relative mt-4 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full overflow-visible select-none"
        >
          <defs>
            <linearGradient
              id="qaMonthAppBar"
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#14d6c4" />
              <stop offset="100%" stopColor="#3b82f6" />
            </linearGradient>
            <linearGradient
              id="qaMonthCumStroke"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor="#5b3fd9" />
              <stop offset="55%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
            <linearGradient
              id="qaMonthCumFill"
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#14d6c4" stopOpacity="0.06" />
            </linearGradient>
          </defs>

          {yTicks.map((t, idx) => (
            <g key={`my-${idx}`}>
              <line
                x1={padLeft}
                y1={t.y}
                x2={width - padRight}
                y2={t.y}
                stroke="currentColor"
                strokeOpacity={idx === 0 ? 0.25 : 0.09}
                strokeWidth={idx === 0 ? 1.5 : 1}
              />
              <text
                x={padLeft - 10}
                y={t.y + 4}
                textAnchor="end"
                className="fill-[var(--gmax-text-muted)] text-[10.5px] font-semibold"
              >
                {t.value}
              </text>
            </g>
          ))}

          <line
            x1={padLeft}
            y1={padTop}
            x2={padLeft}
            y2={baseY}
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1.5"
          />

          {/* Average line in daily mode */}
          {avgY !== null && (
            <g>
              <line
                x1={padLeft}
                y1={avgY}
                x2={width - padRight}
                y2={avgY}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                strokeWidth="1.4"
              />
              <text
                x={width - padRight}
                y={avgY - 5}
                textAnchor="end"
                className="fill-amber-500 text-[9.5px] font-bold"
              >
                Média ({monthly.avgPerActiveDay}/dia)
              </text>
            </g>
          )}

          {viewMode === "cumulative" ? (
            <>
              <path d={cumAreaPath} fill="url(#qaMonthCumFill)" />
              <path
                d={cumLinePath}
                fill="none"
                stroke="url(#qaMonthCumStroke)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          ) : null}

          {monthly.days.map((day, idx) => {
            const cx =
              viewMode === "daily"
                ? padLeft + idx * slotW + slotW / 2
                : cumPoints[idx]?.x ?? padLeft;
            const totalH = (day.total / yMax) * plotH;
            const appH = (day.approved / yMax) * plotH;
            const rejH = (day.rejected / yMax) * plotH;
            const isHovered = hoveredIdx === idx;
            const isToday = day.dateKey === todayKey;
            const showLabel =
              day.dayNumber === 1 ||
              day.dayNumber % 5 === 0 ||
              day.dayNumber === monthly.days.length;

            return (
              <g key={day.dateKey}>
                {viewMode === "daily" && day.total > 0 && (
                  <>
                    {day.approved > 0 && (
                      <rect
                        x={cx - barW / 2}
                        y={baseY - appH}
                        width={barW}
                        height={Math.max(2, appH)}
                        rx={3}
                        fill="url(#qaMonthAppBar)"
                        opacity={isHovered ? 1 : 0.9}
                      />
                    )}
                    {day.rejected > 0 && (
                      <rect
                        x={cx - barW / 2}
                        y={baseY - totalH}
                        width={barW}
                        height={Math.max(2, rejH)}
                        rx={3}
                        fill="#f43f5e"
                        opacity={isHovered ? 1 : 0.9}
                      />
                    )}
                  </>
                )}

                {viewMode === "cumulative" &&
                  (isHovered || day.total > 0) &&
                  cumPoints[idx] && (
                    <circle
                      cx={cumPoints[idx].x}
                      cy={cumPoints[idx].y}
                      r={isHovered ? 5 : 3.2}
                      fill={day.total > 0 ? "#14d6c4" : "#3b82f6"}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                  )}

                {showLabel && (
                  <text
                    x={cx}
                    y={baseY + 18}
                    textAnchor="middle"
                    className={cn(
                      "text-[10px] font-semibold",
                      isToday
                        ? "fill-[var(--gmax-blue)] font-extrabold"
                        : "fill-[var(--gmax-text-muted)]"
                    )}
                  >
                    {String(day.dayNumber).padStart(2, "0")}
                  </text>
                )}

                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH + 26}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => onSelectDay(day)}
                />
              </g>
            );
          })}
        </svg>

        {hoveredDay && (
          <div
            className="pointer-events-none absolute top-2 z-20 -translate-x-1/2 rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs shadow-xl"
            style={{
              left: `${Math.min(
                85,
                Math.max(
                  15,
                  ((padLeft + hoveredIdx! * slotW + slotW / 2) / width) * 100
                )
              )}%`,
            }}
          >
            <div className="font-extrabold text-[var(--gmax-text)]">
              Dia {hoveredDay.shortDate}
            </div>
            <div className="mt-0.5 flex items-center gap-2.5 text-[11px]">
              <span className="font-bold text-[var(--gmax-blue)]">
                No dia: {hoveredDay.total}
              </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                Aprov: {hoveredDay.approved}
              </span>
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                Reprov: {hoveredDay.rejected}
              </span>
              {viewMode === "cumulative" && (
                <span className="font-semibold text-[var(--gmax-text-muted)]">
                  Acum: {hoveredDay.cumulative}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Legend + 4 KPIs */}
      <div className="mt-3 space-y-3 border-t pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--gmax-text-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-b from-teal-400 to-blue-500" />
              <span>Aprovados</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
              <span>Reprovados</span>
            </span>
          </div>
          <span>{monthly.activeDays} dia(s) com testes no mês</span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs @[420px]:grid-cols-4">
          <div className="rounded-xl bg-[var(--gmax-bg)]/70 px-3 py-2">
            <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
              Total no mês
            </div>
            <div className="text-sm font-extrabold text-[var(--gmax-text)]">
              {monthly.monthTotal}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--gmax-bg)]/70 px-3 py-2">
            <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
              Média / dia ativo
            </div>
            <div className="text-sm font-extrabold text-[var(--gmax-text)]">
              {monthly.avgPerActiveDay}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--gmax-bg)]/70 px-3 py-2">
            <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
              Taxa aprovação
            </div>
            <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
              {monthly.approvalRate}%
            </div>
          </div>
          <div className="rounded-xl bg-[var(--gmax-bg)]/70 px-3 py-2">
            <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
              Melhor dia
            </div>
            <div className="truncate text-sm font-extrabold text-[var(--gmax-text)]">
              {monthly.bestDay
                ? `${monthly.bestDay.shortDate} (${monthly.bestDay.total})`
                : "—"}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
