"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { QualityMaxWordmark } from "@/components/brand/QualityMaxLogo";
import {
  DashboardCardsDrilldownModal,
  type DrilldownModalState,
} from "@/components/dashboard/DashboardCardsDrilldownModal";
import { QaDashboardHeader } from "@/components/dashboard/QaDashboardHeader";
import { QaMonthlyProductivityChart } from "@/components/dashboard/QaMonthlyProductivityChart";
import { QaSplineAreaChart } from "@/components/dashboard/QaSplineAreaChart";
import {
  QaTopMetricsRow,
  type DrilldownTopic,
} from "@/components/dashboard/QaTopMetricsRow";
import type { SelectOption } from "@/components/ui/CustomSelect";
import { useQa } from "@/context/QaContext";
import {
  fetchDashboardBoardData,
  getDashboardMemoryCache,
  isDashboardCacheFresh,
  setDashboardMemoryCache,
} from "@/lib/board-api";
import {
  addDaysToDateKey,
  computeQaDashboardMetrics,
  formatDateKeyBr,
  getBrDateKey,
  shiftMonthKey,
} from "@/lib/qa-dashboard";
import { isQaRoleUser, type QaBoardCard, type QaBoardColumn } from "@/lib/types";

function StandardHomeView() {
  return (
    <div className="flex min-h-full w-full items-center justify-center px-4 py-12">
      <QualityMaxWordmark
        size="xl"
        className="max-w-full justify-center"
      />
    </div>
  );
}

function DashboardQaContent() {
  const { currentUser, notify } = useQa();
  const initialCache = getDashboardMemoryCache();

  const todayKey = useMemo(() => getBrDateKey(new Date()), []);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [weekRefDateKey, setWeekRefDateKey] = useState(todayKey);
  const [monthKey, setMonthKey] = useState(() => todayKey.slice(0, 7));
  const [qaFilter, setQaFilter] = useState("all");

  const [loading, setLoading] = useState(!initialCache);
  const [columns, setColumns] = useState<QaBoardColumn[]>(
    initialCache?.columns ?? []
  );
  const [cards, setCards] = useState<QaBoardCard[]>(initialCache?.cards ?? []);
  const [drilldown, setDrilldown] = useState<DrilldownModalState | null>(null);

  const loadBoard = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const data = await fetchDashboardBoardData();
        setDashboardMemoryCache(data);
        setColumns(data.columns);
        setCards(data.cards);
      } catch (err) {
        notify(
          err instanceof Error
            ? err.message
            : "Erro ao carregar dados do Dashboard QA.",
          "error"
        );
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (isDashboardCacheFresh(30000)) return;
    void loadBoard(Boolean(getDashboardMemoryCache()));
  }, [loadBoard]);

  const qaOptions: SelectOption[] = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of cards) {
      const email = (c.qa_responsible_email || "").trim().toLowerCase();
      const name = (c.qa_responsible_name || "").trim();
      const key = email || name.toLowerCase();
      if (!key) continue;
      if (!seen.has(key)) {
        seen.set(key, name || email);
      }
    }
    const items: SelectOption[] = [{ value: "all", label: "Todos os QAs" }];
    for (const [val, label] of seen.entries()) {
      items.push({ value: val, label });
    }
    items.push({ value: "__none__", label: "Sem QA atribuído" });
    return items;
  }, [cards]);

  const metrics = useMemo(
    () =>
      computeQaDashboardMetrics({
        columns,
        cards,
        selectedDateKey,
        weekRefDateKey,
        monthKey,
        qaFilterEmail: qaFilter,
      }),
    [columns, cards, selectedDateKey, weekRefDateKey, monthKey, qaFilter]
  );

  const handleChangeDateKey = (next: string) => {
    setSelectedDateKey(next);
    setWeekRefDateKey(next);
    setMonthKey(next.slice(0, 7));
  };

  const handleShiftDay = (delta: number) => {
    const next = addDaysToDateKey(selectedDateKey, delta);
    handleChangeDateKey(next);
  };

  const handleOpenTopDrilldown = (topic: DrilldownTopic) => {
    if (topic === "to_test") {
      setDrilldown({
        title: `Para Testar (${metrics.toTest.count})`,
        subtitle:
          "Cards atualmente na coluna Aguardando teste prontos para validação.",
        mode: "cards",
        cards: metrics.toTest.cards,
      });
    } else if (topic === "tested_day") {
      setDrilldown({
        title: `Testado em ${formatDateKeyBr(metrics.selectedDateKey)} (${metrics.testedDay.totalTested})`,
        subtitle:
          "Cards que saíram de Em teste para Aprovado ou Reprovado na data selecionada.",
        mode: "tested",
        testedItems: metrics.testedDay.items,
      });
    } else {
      setDrilldown({
        title: `Crítico — Prazo QA em Atraso (${metrics.critical.count})`,
        subtitle:
          "Cards cujo Prazo de entrega está marcado como QA e venceu antes da conclusão.",
        mode: "critical",
        criticalItems: metrics.critical.cards,
      });
    }
  };

  return (
    <div className="@container mx-auto w-full max-w-7xl space-y-5 pb-8">
      <QaDashboardHeader
        userName={currentUser?.full_name}
        selectedDateKey={selectedDateKey}
        todayKey={todayKey}
        onChangeDateKey={handleChangeDateKey}
        onShiftDay={handleShiftDay}
        qaFilter={qaFilter}
        onChangeQaFilter={setQaFilter}
        qaOptions={qaOptions}
        loading={loading}
        onRefresh={() => void loadBoard(false)}
      />

      {/* Linha superior: 3 gráficos principais (Para Testar, Testado, Crítico) */}
      <QaTopMetricsRow
        metrics={metrics}
        onOpenDrilldown={handleOpenTopDrilldown}
      />

      {/* Linha inferior: Produtividade Semanal (spline estriado) + Produtividade do Mês */}
      <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-2">
        <QaSplineAreaChart
          metrics={metrics}
          onShiftWeek={(delta) =>
            setWeekRefDateKey((prev) => addDaysToDateKey(prev, delta * 7))
          }
          onSelectDay={(day) =>
            setDrilldown({
              title: `Testados na ${day.weekdayFull} (${day.shortDate}) — ${day.total}`,
              subtitle:
                "Itens que saíram de Em teste para Aprovado ou Reprovado neste dia.",
              mode: "tested",
              testedItems: day.items,
            })
          }
        />

        <QaMonthlyProductivityChart
          metrics={metrics}
          onShiftMonth={(delta) =>
            setMonthKey((prev) => shiftMonthKey(prev, delta))
          }
          onSelectDay={(day) =>
            setDrilldown({
              title: `Produtividade em ${day.shortDate} — ${day.total} item(ns)`,
              subtitle:
                "Demandas testadas (Em teste → Aprovado ou Reprovado) neste dia.",
              mode: "tested",
              testedItems: day.items,
            })
          }
        />
      </div>

      <DashboardCardsDrilldownModal
        data={drilldown}
        onClose={() => setDrilldown(null)}
      />
    </div>
  );
}

export default function DashboardQaHomePage() {
  const { currentUser } = useQa();
  if (!isQaRoleUser(currentUser)) {
    return <StandardHomeView />;
  }
  return <DashboardQaContent />;
}
