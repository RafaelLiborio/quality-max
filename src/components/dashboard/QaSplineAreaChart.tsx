"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  TrendingUp,
} from "lucide-react";
import type { QaDashboardMetrics, WeeklyDayPoint } from "@/lib/qa-dashboard";
import { formatShortDateKeyBr } from "@/lib/qa-dashboard";
import { cn } from "@/lib/utils";

interface QaSplineAreaChartProps {
  metrics: QaDashboardMetrics;
  onShiftWeek: (deltaWeeks: number) => void;
  onSelectDay: (day: WeeklyDayPoint) => void;
}

interface Pt {
  x: number;
  y: number;
}

/**
 * Fritsch-Carlson monotone cubic spline interpolation so curves stay smooth
 * like the reference chart without dipping below the X-axis baseline.
 */
function buildMonotoneSplinePath(points: Pt[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const n = points.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const ddx = points[i + 1].x - points[i].x;
    const ddy = points[i + 1].y - points[i].y;
    dx.push(ddx);
    dy.push(ddy);
    slopes.push(ddx !== 0 ? ddy / ddx : 0);
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i]);
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const segDx = dx[i] / 3;
    const cp1x = points[i].x + segDx;
    const cp1y = points[i].y + tangents[i] * segDx;
    const cp2x = points[i + 1].x - segDx;
    const cp2y = points[i + 1].y - tangents[i + 1] * segDx;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(
      2
    )} ${cp2y.toFixed(2)}, ${points[i + 1].x.toFixed(2)} ${points[
      i + 1
    ].y.toFixed(2)}`;
  }
  return d;
}

export function QaSplineAreaChart({
  metrics,
  onShiftWeek,
  onSelectDay,
}: QaSplineAreaChartProps) {
  const { weekly, weekStartKey, weekEndKey, todayKey } = metrics;
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 620;
  const height = 270;
  const padLeft = 42;
  const padRight = 24;
  const padTop = 26;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baseY = padTop + plotH;

  const yMax = useMemo(() => {
    const rawMax = Math.max(...weekly.days.map((d) => d.total), 0);
    if (rawMax <= 4) return 5;
    return Math.ceil(rawMax * 1.2);
  }, [weekly.days]);

  const points: Pt[] = useMemo(() => {
    const stepX = plotW / Math.max(weekly.days.length - 1, 1);
    return weekly.days.map((day, idx) => {
      const x = padLeft + idx * stepX;
      const y = baseY - (day.total / yMax) * plotH;
      return { x, y };
    });
  }, [weekly.days, plotW, plotH, padLeft, baseY, yMax]);

  const linePath = useMemo(() => buildMonotoneSplinePath(points), [points]);
  const areaPath = useMemo(() => {
    if (points.length === 0) return "";
    const first = points[0];
    const last = points[points.length - 1];
    return `${linePath} L ${last.x.toFixed(2)} ${baseY.toFixed(
      2
    )} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`;
  }, [linePath, points, baseY]);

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

  const peakLabel =
    weekly.peakDays.length > 0
      ? `${weekly.peakDays.map((d) => d.weekdayShort).join(", ")} (${
          weekly.peakCount
        } ${weekly.peakCount === 1 ? "item" : "itens"})`
      : "Sem testes na semana";

  const hoveredDay =
    hoveredIdx !== null ? weekly.days[hoveredIdx] ?? null : null;
  const hoveredPt = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

  return (
    <section className="@container flex flex-col justify-between rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-xs sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <TrendingUp className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-extrabold text-[var(--gmax-text)] sm:text-base">
              Produtividade Semanal
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/60 bg-cyan-500/10 px-2.5 py-0.5 text-[10.5px] font-bold text-cyan-700 dark:border-cyan-800 dark:text-cyan-300">
              <Flame className="h-3 w-3" />
              <span>Pico: {peakLabel}</span>
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
            Itens testados por dia da semana ({formatShortDateKeyBr(weekStartKey)} –{" "}
            {formatShortDateKeyBr(weekEndKey)}). Clique em um dia para listar os cards.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border bg-[var(--gmax-bg)] p-0.5">
          <button
            type="button"
            onClick={() => onShiftWeek(-1)}
            title="Semana anterior"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-text)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-2 text-[11px] font-bold text-[var(--gmax-text)]">
            {formatShortDateKeyBr(weekStartKey)}–{formatShortDateKeyBr(weekEndKey)}
          </span>
          <button
            type="button"
            onClick={() => onShiftWeek(1)}
            title="Próxima semana"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-text)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* SVG Spline Area Chart matching Reference Style */}
      <div className="relative mt-4 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full overflow-visible select-none"
        >
          <defs>
            <linearGradient
              id="qaWeekStrokeGrad"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor="#5b3fd9" />
              <stop offset="48%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#14d6c4" />
            </linearGradient>

            <linearGradient
              id="qaWeekFillGrad"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor="#5b3fd9" stopOpacity="0.82" />
              <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#14d6c4" stopOpacity="0.62" />
            </linearGradient>

            <linearGradient
              id="qaWeekFadeVert"
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.24" />
            </linearGradient>

            <pattern
              id="qaWeekVerticalStripes"
              width="7"
              height="10"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="10"
                stroke="#ffffff"
                strokeOpacity="0.22"
                strokeWidth="1.2"
              />
            </pattern>

            <mask id="qaWeekAlphaMask">
              <rect
                x="0"
                y="0"
                width={width}
                height={height}
                fill="url(#qaWeekFadeVert)"
              />
            </mask>

            <filter
              id="qaWeekGlow"
              x="-30%"
              y="-30%"
              width="160%"
              height="160%"
            >
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <clipPath id="qaWeekAreaClip">
              <path d={areaPath} />
            </clipPath>
          </defs>

          {/* Horizontal + Vertical Grid lines */}
          {yTicks.map((t, idx) => (
            <g key={`y-${idx}`}>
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

          {points.map((p, idx) => (
            <line
              key={`vx-${idx}`}
              x1={p.x}
              y1={padTop}
              x2={p.x}
              y2={baseY}
              stroke="currentColor"
              strokeOpacity="0.07"
              strokeWidth="1"
            />
          ))}

          {/* Left Y-axis & Bottom X-axis */}
          <line
            x1={padLeft}
            y1={padTop}
            x2={padLeft}
            y2={baseY}
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1.5"
          />

          {/* Gradient Area Fill + Vertical Stripe Overlay */}
          <g mask="url(#qaWeekAlphaMask)">
            <path d={areaPath} fill="url(#qaWeekFillGrad)" />
            <rect
              x={padLeft}
              y={padTop}
              width={plotW}
              height={plotH}
              fill="url(#qaWeekVerticalStripes)"
              clipPath="url(#qaWeekAreaClip)"
            />
          </g>

          {/* Smooth Gradient Spline Line */}
          <path
            d={linePath}
            fill="none"
            stroke="url(#qaWeekStrokeGrad)"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#qaWeekGlow)"
          />

          {/* X-axis tick marks, labels, peak markers & interactive hit zones */}
          {weekly.days.map((day, idx) => {
            const p = points[idx];
            const isPeak =
              weekly.peakCount > 0 && day.total === weekly.peakCount;
            const isHovered = hoveredIdx === idx;
            const isToday = day.dateKey === todayKey;

            return (
              <g key={day.dateKey}>
                <line
                  x1={p.x}
                  y1={baseY}
                  x2={p.x}
                  y2={baseY + 5}
                  stroke="currentColor"
                  strokeOpacity="0.35"
                  strokeWidth="1.5"
                />

                <text
                  x={p.x}
                  y={baseY + 20}
                  textAnchor="middle"
                  className={cn(
                    "text-[11px] font-bold",
                    isPeak || isToday
                      ? "fill-[var(--gmax-blue)]"
                      : "fill-[var(--gmax-text)]"
                  )}
                >
                  {day.weekdayShort}
                </text>
                <text
                  x={p.x}
                  y={baseY + 34}
                  textAnchor="middle"
                  className="fill-[var(--gmax-text-muted)] text-[9.5px] font-medium"
                >
                  {day.shortDate}
                </text>

                {(isPeak || isHovered) && (
                  <>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isHovered ? 11 : 9}
                      fill="#5b3fd9"
                      fillOpacity="0.22"
                    />
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isHovered ? 6 : 5.5}
                      fill={isPeak ? "#5b3fd9" : "#14d6c4"}
                      stroke="#ffffff"
                      strokeWidth="2.2"
                    />
                  </>
                )}

                {day.total > 0 && (
                  <text
                    x={p.x}
                    y={Math.max(14, p.y - 12)}
                    textAnchor="middle"
                    className="fill-[var(--gmax-text)] text-[10.5px] font-extrabold"
                  >
                    {day.total}
                  </text>
                )}

                {/* Invisible wide hit column */}
                <rect
                  x={p.x - plotW / 14}
                  y={padTop}
                  width={plotW / 7}
                  height={plotH + 36}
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

        {/* Floating Tooltip */}
        {hoveredDay && hoveredPt && (
          <div
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs shadow-xl"
            style={{
              left: `${Math.min(82, Math.max(18, (hoveredPt.x / width) * 100))}%`,
              top: `${Math.max(18, (hoveredPt.y / height) * 100 - 4)}%`,
            }}
          >
            <div className="font-extrabold text-[var(--gmax-text)]">
              {hoveredDay.weekdayFull} ({hoveredDay.shortDate})
            </div>
            <div className="mt-0.5 flex items-center gap-3 text-[11px]">
              <span className="font-bold text-[var(--gmax-blue)]">
                Total: {hoveredDay.total}
              </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                Aprov: {hoveredDay.approved}
              </span>
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                Reprov: {hoveredDay.rejected}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Footer KPIs */}
      <div className="mt-3 grid grid-cols-1 gap-2 border-t pt-3 text-xs @[340px]:grid-cols-3">
        <div className="rounded-xl bg-[var(--gmax-bg)]/70 px-3 py-2">
          <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
            Total na semana
          </div>
          <div className="text-sm font-extrabold text-[var(--gmax-text)]">
            {weekly.weekTotal}
          </div>
        </div>
        <div className="rounded-xl bg-[var(--gmax-bg)]/70 px-3 py-2">
          <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
            Aprov. / Reprov.
          </div>
          <div className="text-sm font-extrabold text-[var(--gmax-text)]">
            <span className="text-emerald-600 dark:text-emerald-400">
              {weekly.weekApproved}
            </span>{" "}
            /{" "}
            <span className="text-rose-600 dark:text-rose-400">
              {weekly.weekRejected}
            </span>
          </div>
        </div>
        <div className="rounded-xl bg-[var(--gmax-bg)]/70 px-3 py-2">
          <div className="text-[10.5px] text-[var(--gmax-text-muted)]">
            Média / dia ativo
          </div>
          <div className="text-sm font-extrabold text-[var(--gmax-text)]">
            {weekly.avgPerActiveDay}
          </div>
        </div>
      </div>
    </section>
  );
}
