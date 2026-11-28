"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  Filter,
  GitCommitHorizontal,
  Paperclip,
  Printer,
  Search,
  UserCog,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { getAllErpScreens } from "@/data/erp-navigation";
import { QA_STATUS_META, type QaScreenStatus } from "@/lib/types";
import { cn, formatShortDateBr } from "@/lib/utils";

export function ReportCornerPanel() {
  const {
    screenReviews,
    developers,
    runs,
    attachments,
    reportOpen,
    setReportOpen,
    notify,
  } = useQa();

  const [search, setSearch] = useState("");
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [devFilter, setDevFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const totalErpScreens = useMemo(() => getAllErpScreens().length, []);

  const devMap = useMemo(() => {
    const map = new Map<string, (typeof developers)[number]>();
    for (const d of developers) map.set(d.id, d);
    return map;
  }, [developers]);

  const runsByScreen = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of runs) {
      map.set(r.screen_key, (map.get(r.screen_key) ?? 0) + 1);
    }
    return map;
  }, [runs]);

  const attachmentsByScreen = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of attachments) {
      map.set(a.screen_key, (map.get(a.screen_key) ?? 0) + 1);
    }
    return map;
  }, [attachments]);

  const stats = useMemo(() => {
    const verified = screenReviews.filter((r) => r.status !== "pendente");
    const approved = screenReviews.filter((r) => r.status === "aprovada");
    const changed = screenReviews.filter((r) => r.has_changes);
    const rejected = screenReviews.filter((r) => r.status === "reprovada");
    return {
      verifiedCount: verified.length,
      approvedCount: approved.length,
      changedCount: changed.length,
      rejectedCount: rejected.length,
      coveragePct: totalErpScreens
        ? Math.round((verified.length / totalErpScreens) * 100)
        : 0,
    };
  }, [screenReviews, totalErpScreens]);

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return screenReviews.filter((r) => {
      if (onlyChanged && !r.has_changes) return false;
      if (devFilter === "none" && r.developer_id !== null) return false;
      if (devFilter !== "all" && devFilter !== "none" && r.developer_id !== devFilter)
        return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q) {
        const devName = r.developer_id
          ? devMap.get(r.developer_id)?.name.toLowerCase() ?? ""
          : "";
        return (
          r.screen_name.toLowerCase().includes(q) ||
          r.module_name.toLowerCase().includes(q) ||
          r.screen_key.toLowerCase().includes(q) ||
          devName.includes(q)
        );
      }
      return true;
    });
  }, [screenReviews, onlyChanged, devFilter, statusFilter, search, devMap]);

  const handleExportCsv = () => {
    const header = [
      "Tela",
      "Modulo",
      "Rota",
      "Status",
      "Teve Alteracao",
      "Dev Responsavel",
      "Checklists",
      "Anexos",
      "Observacoes",
      "Verificado Em",
    ];
    const lines = filteredReviews.map((r) => {
      const dev = r.developer_id ? devMap.get(r.developer_id)?.name ?? "" : "";
      const st = QA_STATUS_META[r.status as QaScreenStatus]?.label ?? r.status;
      return [
        r.screen_name,
        r.module_name,
        r.screen_key,
        st,
        r.has_changes ? "Sim" : "Não",
        dev || "Não atribuído",
        String(runsByScreen.get(r.screen_key) ?? 0),
        String(attachmentsByScreen.get(r.screen_key) ?? 0),
        r.notes.replace(/[\r\n]+/g, " "),
        r.verified_at ? formatShortDateBr(r.verified_at) : "",
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(";");
    });

    const csv = "\uFEFF" + [header.join(";"), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quality-max-relatorio-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Relatório CSV exportado!");
  };

  const handleCopyMarkdown = async () => {
    const mdLines = [
      `# Relatório Quality Max QA (${new Date().toLocaleDateString("pt-BR")})`,
      `- **Telas verificadas**: ${stats.verifiedCount} / ${totalErpScreens} (${stats.coveragePct}%)`,
      `- **Aprovadas**: ${stats.approvedCount} | **Com alteração**: ${stats.changedCount} | **Reprovadas**: ${stats.rejectedCount}`,
      "",
      "| Tela | Módulo | Status | Alteração | Dev Responsável | Notas |",
      "|---|---|---|---|---|---|",
      ...filteredReviews.map((r) => {
        const dev = r.developer_id
          ? devMap.get(r.developer_id)?.name ?? "—"
          : "—";
        const st = QA_STATUS_META[r.status]?.label ?? r.status;
        return `| ${r.screen_name} | ${r.module_name} | ${st} | ${
          r.has_changes ? "Sim" : "Não"
        } | ${dev} | ${r.notes.replace(/[\r\n|]+/g, " ").slice(0, 80)} |`;
      }),
    ];
    await navigator.clipboard.writeText(mdLines.join("\n"));
    notify("Relatório copiado em Markdown!");
  };

  if (!reportOpen) {
    return (
      <button
        type="button"
        onClick={() => setReportOpen(true)}
        className="no-print fixed right-5 bottom-5 z-30 flex items-center gap-2.5 rounded-full border bg-[var(--gmax-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--gmax-text)] shadow-lg transition-transform hover:scale-[1.02] hover:border-[var(--gmax-blue)]"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--gmax-blue)] text-white">
          <FileText className="h-3.5 w-3.5" />
        </span>
        <span>Relatório QA</span>
        <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--gmax-blue)]">
          {stats.verifiedCount}/{totalErpScreens}
        </span>
        {stats.changedCount > 0 && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            {stats.changedCount} alt.
          </span>
        )}
      </button>
    );
  }

  return (
    <AnimatePresence>
      <motion.aside
        initial={{ width: 0, opacity: 0 }}
        animate={{ width: 350, opacity: 1 }}
        exit={{ width: 0, opacity: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="print-only-panel flex h-full w-[350px] shrink-0 flex-col border-l bg-[var(--gmax-surface)]"
      >
        {/* Cabeçalho do Relatório */}
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[13.5px] font-bold leading-tight text-[var(--gmax-text)]">
                Relatório de Verificação
              </h2>
              <p className="text-[11px] text-[var(--gmax-text-muted)]">
                Telas verificadas, alterações e Devs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReportOpen(false)}
            title="Minimizar relatório"
            className="no-print rounded-lg p-1 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mini Resumo + Barra de Progresso */}
        <div className="border-b bg-[var(--gmax-bg)]/60 px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--gmax-text-muted)]">
              Cobertura do ERP
            </span>
            <span className="font-bold text-[var(--gmax-text)]">
              {stats.verifiedCount} / {totalErpScreens} ({stats.coveragePct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--gmax-border)]">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${stats.coveragePct}%` }}
              transition={{ duration: 0.4 }}
              className="h-full rounded-full bg-[var(--gmax-blue)]"
            />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1.5 text-center">
              <div className="text-[10px] font-medium text-[var(--gmax-text-muted)]">
                Aprovadas
              </div>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {stats.approvedCount}
              </div>
            </div>
            <div className="rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1.5 text-center">
              <div className="text-[10px] font-medium text-[var(--gmax-text-muted)]">
                Alterações
              </div>
              <div className="text-sm font-bold text-amber-600 dark:text-amber-400">
                {stats.changedCount}
              </div>
            </div>
            <div className="rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1.5 text-center">
              <div className="text-[10px] font-medium text-[var(--gmax-text-muted)]">
                Reprovadas
              </div>
              <div className="text-sm font-bold text-rose-600 dark:text-rose-400">
                {stats.rejectedCount}
              </div>
            </div>
          </div>
        </div>

        {/* Filtros */}
        <div className="no-print space-y-2 border-b px-3.5 py-2.5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--gmax-text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar tela, módulo ou dev..."
              className="w-full rounded-lg border bg-[var(--gmax-bg)] py-1.5 pl-8 pr-3 text-xs text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <select
              value={devFilter}
              onChange={(e) => setDevFilter(e.target.value)}
              className="flex-1 rounded-lg border bg-[var(--gmax-bg)] px-2 py-1 text-[11.5px] text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            >
              <option value="all">Todos os Devs</option>
              {developers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
              <option value="none">Sem Dev atribuído</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="flex-1 rounded-lg border bg-[var(--gmax-bg)] px-2 py-1 text-[11.5px] text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            >
              <option value="all">Todos os Status</option>
              <option value="aprovada">Aprovada</option>
              <option value="com_alteracao">Com alteração</option>
              <option value="em_teste">Em teste</option>
              <option value="reprovada">Reprovada</option>
              <option value="pendente">Pendente</option>
            </select>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setOnlyChanged((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                onlyChanged
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              )}
            >
              <Filter className="h-3 w-3" />
              <span>Só com alterações</span>
            </button>

            <Link
              href="/desenvolvedores"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--gmax-blue)] hover:underline"
            >
              <UserCog className="h-3.5 w-3.5" />
              <span>Cadastrar Dev</span>
            </Link>
          </div>
        </div>

        {/* Lista de Telas Verificadas */}
        <div className="qa-scroll flex-1 space-y-2 overflow-y-auto p-3">
          {filteredReviews.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-10 text-center">
              <CheckCircle2 className="mb-2 h-7 w-7 text-[var(--gmax-text-muted)]/60" />
              <p className="text-xs font-medium text-[var(--gmax-text)]">
                Nenhuma tela verificada neste filtro
              </p>
              <p className="mt-1 text-[11px] text-[var(--gmax-text-muted)]">
                Selecione uma tela na sidebar esquerda para registrar status, alterações e o Dev responsável.
              </p>
            </div>
          ) : (
            filteredReviews.map((rev) => {
              const dev = rev.developer_id
                ? devMap.get(rev.developer_id)
                : null;
              const statusMeta = QA_STATUS_META[rev.status];
              const runCount = runsByScreen.get(rev.screen_key) ?? 0;
              const attCount = attachmentsByScreen.get(rev.screen_key) ?? 0;

              return (
                <Link
                  key={rev.id}
                  href={`/tela?key=${encodeURIComponent(rev.screen_key)}`}
                  className="block rounded-xl border bg-[var(--gmax-surface)] p-3 transition-all hover:border-[var(--gmax-blue)] hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold text-[var(--gmax-text)]">
                        {rev.screen_name}
                      </div>
                      <div className="truncate text-[10.5px] text-[var(--gmax-text-muted)]">
                        {rev.module_name} • {rev.screen_key}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        statusMeta.badgeClass
                      )}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {dev ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gmax-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--gmax-text)]">
                          <span
                            className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                            style={{ backgroundColor: dev.avatar_color }}
                          >
                            {dev.name.slice(0, 1).toUpperCase()}
                          </span>
                          <span>{dev.name}</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--gmax-text-muted)]">
                          Sem dev
                        </span>
                      )}

                      {rev.has_changes && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                          <GitCommitHorizontal className="h-3 w-3" />
                          <span>Teve alteração</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-[10.5px] text-[var(--gmax-text-muted)]">
                      {runCount > 0 && (
                        <span className="inline-flex items-center gap-0.5" title="Checklists">
                          <ClipboardCheck className="h-3 w-3" />
                          {runCount}
                        </span>
                      )}
                      {attCount > 0 && (
                        <span className="inline-flex items-center gap-0.5" title="Anexos">
                          <Paperclip className="h-3 w-3" />
                          {attCount}
                        </span>
                      )}
                    </div>
                  </div>

                  {rev.notes && (
                    <p className="mt-2 line-clamp-2 rounded-md bg-[var(--gmax-bg)] px-2 py-1 text-[11px] text-[var(--gmax-text-muted)]">
                      {rev.notes}
                    </p>
                  )}
                </Link>
              );
            })
          )}
        </div>

        {/* Rodapé de Exportação */}
        <div className="no-print grid grid-cols-3 gap-1.5 border-t bg-[var(--gmax-bg)]/50 p-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2 py-1.5 text-[11px] font-medium text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="flex items-center justify-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2 py-1.5 text-[11px] font-medium text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copiar</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center justify-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2 py-1.5 text-[11px] font-medium text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir</span>
          </button>
        </div>
      </motion.aside>
    </AnimatePresence>
  );
}
