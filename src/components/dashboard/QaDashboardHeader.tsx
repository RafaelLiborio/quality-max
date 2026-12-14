"use client";

import React from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileDown,
  LayoutDashboard,
  RefreshCw,
  SquareKanban,
} from "lucide-react";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { formatDateKeyBr } from "@/lib/qa-dashboard";
import { cn } from "@/lib/utils";

interface QaDashboardHeaderProps {
  userName?: string;
  selectedDateKey: string;
  todayKey: string;
  onChangeDateKey: (next: string) => void;
  onShiftDay: (delta: number) => void;
  qaFilter: string;
  onChangeQaFilter: (next: string) => void;
  qaOptions: SelectOption[];
  loading: boolean;
  onRefresh: () => void;
}

export function QaDashboardHeader({
  userName,
  selectedDateKey,
  todayKey,
  onChangeDateKey,
  onShiftDay,
  qaFilter,
  onChangeQaFilter,
  qaOptions,
  loading,
  onRefresh,
}: QaDashboardHeaderProps) {
  const isToday = selectedDateKey === todayKey;
  const firstName = userName?.trim().split(/\s+/)[0] || "QA";

  return (
    <section className="@container rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-xs sm:p-6">
      <div className="flex flex-col justify-between gap-4 @3xl:flex-row @3xl:items-center">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)] sm:h-12 sm:w-12">
            <LayoutDashboard className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-[var(--gmax-text)] sm:text-xl">
                Dashboard QA
              </h1>
              <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--gmax-blue)]">
                {isToday
                  ? `Hoje • ${formatDateKeyBr(selectedDateKey)}`
                  : formatDateKeyBr(selectedDateKey)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--gmax-text-muted)]">
              Olá, <strong className="text-[var(--gmax-text)]">{firstName}</strong>. Acompanhe demandas, prazos e produtividade.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Seletor de Data */}
          <div className="flex w-full items-center justify-between rounded-xl border bg-[var(--gmax-bg)] p-0.5 sm:w-auto sm:justify-start">
            <button
              type="button"
              onClick={() => onShiftDay(-1)}
              title="Dia anterior"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-text)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="relative flex items-center px-1.5">
              <Calendar className="pointer-events-none mr-1.5 h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
              <input
                type="date"
                value={selectedDateKey}
                onChange={(e) => {
                  if (e.target.value) onChangeDateKey(e.target.value);
                }}
                aria-label="Data de referência"
                className="bg-transparent text-xs font-bold text-[var(--gmax-text)] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => onShiftDay(1)}
              title="Próximo dia"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-text)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {!isToday && (
            <button
              type="button"
              onClick={() => onChangeDateKey(todayKey)}
              className="h-9 rounded-xl border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-3 text-xs font-bold text-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
            >
              Hoje
            </button>
          )}

          {/* Filtro por QA */}
          <div className="w-full sm:w-48">
            <CustomSelect
              value={qaFilter}
              onChange={onChangeQaFilter}
              options={qaOptions}
              placeholder="Todos os QAs"
            />
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Atualizar"
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3 text-xs font-bold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] disabled:opacity-60 sm:flex-initial"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5 shrink-0", loading && "animate-spin")}
              />
              <span>Atualizar</span>
            </button>

            <Link
              href="/boards"
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3 text-xs font-bold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)] sm:flex-initial"
            >
              <SquareKanban className="h-3.5 w-3.5 shrink-0" />
              <span>Boards</span>
            </Link>

            <a
              href="/docs/Documentacao_Dashboard_QA_Graficos.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-3.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--gmax-blue-hover)] sm:w-auto"
            >
              <FileDown className="h-3.5 w-3.5 shrink-0" />
              <span>Documentação PDF</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
