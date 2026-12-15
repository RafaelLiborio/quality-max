"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  CloudCog,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import {
  fetchAzureDevOpsConfig,
  saveAzureDevOpsConfig,
  syncAzureDevOpsBoardClient,
  testAzureDevOpsConnection,
} from "@/lib/board-api";
import { parseAzureDevOpsBoardUrl } from "@/lib/board-card-template";
import type { QaAzureDevOpsSettingsPublic } from "@/lib/types";
import { cn, formatDateTimeBr } from "@/lib/utils";

interface AzureDevOpsConfigModalProps {
  open: boolean;
  config: QaAzureDevOpsSettingsPublic | null;
  pendingLocalCount: number;
  onClose: () => void;
  onConfigUpdated: (next: QaAzureDevOpsSettingsPublic) => void;
  onSynced: () => Promise<void>;
}

export function AzureDevOpsConfigModal({
  open,
  config,
  pendingLocalCount,
  onClose,
  onConfigUpdated,
  onSynced,
}: AzureDevOpsConfigModalProps) {
  const { notify } = useQa();
  const backdropMouseDownRef = useRef(false);

  const [enabled, setEnabled] = useState(config?.enabled ?? false);
  const [organization, setOrganization] = useState(
    config?.organization || "gerentemax-dev"
  );
  const [project, setProject] = useState(config?.project || "GerenteMax");
  const [team, setTeam] = useState(config?.team || "Front");
  const [boardName, setBoardName] = useState(config?.board_name || "Stories");
  const [defaultWorkItemType, setDefaultWorkItemType] = useState(
    config?.default_work_item_type || "User Story"
  );
  const [bugWorkItemType, setBugWorkItemType] = useState(
    config?.bug_work_item_type || "Bug"
  );
  const [autoPushNewCards, setAutoPushNewCards] = useState(
    config?.auto_push_new_cards ?? true
  );
  const [patToken, setPatToken] = useState("");
  const [patEditable, setPatEditable] = useState(false);
  const [showPat, setShowPat] = useState(false);
  const [quickUrl, setQuickUrl] = useState("");

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pushingPending, setPushingPending] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    boardName?: string;
    columns?: string[];
    workItemTypes?: string[];
    areaPath?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!open || !config) return;
    setEnabled(config.enabled);
    setOrganization(config.organization || "gerentemax-dev");
    setProject(config.project || "GerenteMax");
    setTeam(config.team || "Front");
    setBoardName(config.board_name || "Stories");
    setDefaultWorkItemType(config.default_work_item_type || "User Story");
    setBugWorkItemType(config.bug_work_item_type || "Bug");
    setAutoPushNewCards(config.auto_push_new_cards);
    setPatToken("");
    setPatEditable(false);
    setTestResult(null);
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const handleParseQuickUrl = (raw: string) => {
    setQuickUrl(raw);
    const parsed = parseAzureDevOpsBoardUrl(raw);
    if (parsed) {
      setOrganization(parsed.organization);
      setProject(parsed.project);
      setTeam(parsed.team);
      setBoardName(parsed.board_name);
      notify("Link do Azure DevOps interpretado automaticamente!");
    }
  };

  const handleSave = async (silent = false) => {
    setSaving(true);
    try {
      const saved = await saveAzureDevOpsConfig({
        enabled,
        organization,
        project,
        team,
        board_name: boardName,
        default_work_item_type: defaultWorkItemType,
        bug_work_item_type: bugWorkItemType,
        pat_token: patEditable && patToken.trim() ? patToken.trim() : undefined,
        auto_push_new_cards: autoPushNewCards,
      });
      onConfigUpdated(saved);
      setPatToken("");
      if (!silent) {
        notify("Configurações do Azure DevOps salvas!");
      }
      return saved;
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar configuração.",
        "error"
      );
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAzureDevOpsConnection({
        organization,
        project,
        team,
        board_name: boardName,
        pat_token: patEditable && patToken.trim() ? patToken.trim() : undefined,
      });
      setTestResult(res);
      if (res.ok) {
        notify(`Conexão confirmada com o board "${res.boardName}"!`);
      } else {
        notify(res.error || "Falha ao conectar no Azure DevOps.", "error");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao testar conexão.";
      setTestResult({ ok: false, error: msg });
      notify(msg, "error");
    } finally {
      setTesting(false);
    }
  };

  const handleSyncNow = async (pushLocalPending = false) => {
    if (pushLocalPending) setPushingPending(true);
    else setSyncing(true);
    try {
      const saved = await handleSave(true);
      if (!saved) return;
      const result = await syncAzureDevOpsBoardClient({ pushLocalPending });
      await onSynced();
      fetchAzureDevOpsConfig().then(onConfigUpdated).catch(() => {});
      notify(
        `Sincronizado "${result.boardName}": ${result.cardsImported} importado(s), ${result.cardsUpdated} atualizado(s)${
          (result.screensLinked ?? 0) > 0
            ? `, ${result.screensLinked} tela(s) vinculada(s)`
            : ""
        }${
          result.cardsPushed > 0
            ? `, ${result.cardsPushed} enviado(s)/atualizado(s) no DevOps`
            : ""
        }${
          (result.cardsUnlinked ?? 0) > 0
            ? `, ${result.cardsUnlinked} vínculo(s) excluído(s) no DevOps limpo(s)`
            : ""
        }.`
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "Erro ao sincronizar com o Azure DevOps.",
        "error"
      );
    } finally {
      setSyncing(false);
      setPushingPending(false);
    }
  };

  const tokenStatusLabel = config?.has_token
    ? config.token_source === "env"
      ? `Ativo via variável de ambiente (${config.pat_masked})`
      : `PAT salvo com segurança (${config.pat_masked})`
    : "Nenhum token PAT configurado";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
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
              onClose();
            }
            backdropMouseDownRef.current = false;
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.14 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                  <CloudCog className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[var(--gmax-text)] sm:text-lg">
                    Integração Azure DevOps Boards
                  </h2>
                  <p className="text-xs text-[var(--gmax-text-muted)]">
                    Sincronize colunas e cards do board do DevOps para o Quality Max e lance novos cards automaticamente.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <form
              autoComplete="off"
              onSubmit={(e) => e.preventDefault()}
              className="qa-scroll flex-1 space-y-5 overflow-y-auto p-6"
            >
              {/* Modo Seguro */}
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="space-y-1">
                  <div className="font-bold">
                    Proteção Não-Destrutiva Ativada
                  </div>
                  <p className="leading-relaxed opacity-90">
                    Colunas e cards do Azure DevOps são espelhados para cá, e suas criações, edições, movimentações e anexos sincronizam com o DevOps de forma não-destrutiva: o Quality Max{" "}
                    <strong>nunca apaga</strong> cards, anexos ou colunas no Azure DevOps.
                  </p>
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setEnabled((v) => !v)}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                    enabled
                      ? "border-[var(--gmax-blue)]/50 bg-[var(--gmax-blue-soft)]"
                      : "bg-[var(--gmax-bg)]/60"
                  )}
                >
                  <div>
                    <div className="text-xs font-bold text-[var(--gmax-text)]">
                      Integração Ativa
                    </div>
                    <div className="text-[11px] text-[var(--gmax-text-muted)]">
                      Habilita sincronização com o DevOps
                    </div>
                  </div>
                  <span
                    className={cn(
                      "inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors",
                      enabled ? "bg-[var(--gmax-blue)]" : "bg-[var(--gmax-border)]"
                    )}
                  >
                    <span
                      className={cn(
                        "h-5 w-5 rounded-full bg-white shadow-xs transition-transform",
                        enabled ? "translate-x-5" : "translate-x-0"
                      )}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setAutoPushNewCards((v) => !v)}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                    autoPushNewCards
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "bg-[var(--gmax-bg)]/60"
                  )}
                >
                  <div>
                    <div className="text-xs font-bold text-[var(--gmax-text)]">
                      Lançar Novos Cards no DevOps
                    </div>
                    <div className="text-[11px] text-[var(--gmax-text-muted)]">
                      Envia novos cards automaticamente ao criar
                    </div>
                  </div>
                  <span
                    className={cn(
                      "inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors",
                      autoPushNewCards
                        ? "bg-emerald-500"
                        : "bg-[var(--gmax-border)]"
                    )}
                  >
                    <span
                      className={cn(
                        "h-5 w-5 rounded-full bg-white shadow-xs transition-transform",
                        autoPushNewCards ? "translate-x-5" : "translate-x-0"
                      )}
                    />
                  </span>
                </button>
              </div>

              {/* Link rápido do board */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                  <Link2 className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                  <span>Colar URL do Board Azure DevOps (opcional)</span>
                </label>
                <input
                  name="azure-quick-url"
                  type="text"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={quickUrl}
                  onChange={(e) => handleParseQuickUrl(e.target.value)}
                  placeholder="https://dev.azure.com/gerentemax-dev/GerenteMax/_boards/board/t/Front/Stories"
                  className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                />
              </div>

              {/* Campos do Board */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                    Organização
                  </label>
                  <input
                    name="azure-org"
                    type="text"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                    Projeto
                  </label>
                  <input
                    name="azure-project"
                    type="text"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={project}
                    onChange={(e) => setProject(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                    Time (Team)
                  </label>
                  <input
                    name="azure-team"
                    type="text"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={team}
                    onChange={(e) => setTeam(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                    Board
                  </label>
                  <input
                    name="azure-board"
                    type="text"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={boardName}
                    onChange={(e) => setBoardName(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                    Tipo Padrão no DevOps (Alteração / Melhoria / Tarefa)
                  </label>
                  <input
                    name="azure-default-type"
                    type="text"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={defaultWorkItemType}
                    onChange={(e) => setDefaultWorkItemType(e.target.value)}
                    placeholder="User Story"
                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                    Tipo para Bugs no DevOps
                  </label>
                  <input
                    name="azure-bug-type"
                    type="text"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={bugWorkItemType}
                    onChange={(e) => setBugWorkItemType(e.target.value)}
                    placeholder="Bug"
                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>
              </div>

              {/* PAT Token */}
              <div className="space-y-2 rounded-2xl border bg-[var(--gmax-bg)]/55 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[var(--gmax-text)]">
                    Personal Access Token (PAT) do Azure DevOps
                  </label>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                      config?.has_token
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    )}
                  >
                    {tokenStatusLabel}
                  </span>
                </div>

                <div className="relative flex items-center">
                  <input
                    name="azure-devops-pat-token"
                    type="text"
                    style={
                      !showPat
                        ? ({ WebkitTextSecurity: "disc" } as React.CSSProperties)
                        : undefined
                    }
                    autoComplete="off"
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    readOnly={!patEditable}
                    onFocus={() => setPatEditable(true)}
                    onMouseDown={() => setPatEditable(true)}
                    value={patToken}
                    onChange={(e) => setPatToken(e.target.value)}
                    placeholder={
                      config?.has_token
                        ? "Deixe em branco para manter o PAT atual ou cole um novo..."
                        : "Cole seu PAT do Azure DevOps aqui..."
                    }
                    className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-surface)] py-2 pr-10 pl-3.5 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPat((v) => !v)}
                    className="absolute right-2.5 rounded-lg p-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                    title={showPat ? "Ocultar token" : "Mostrar token"}
                  >
                    {showPat ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--gmax-text-muted)]">
                  <span>
                    Escopos necessários: <strong>Work Items (Read &amp; Write)</strong> e{" "}
                    <strong>Work (Read)</strong>.
                  </span>
                  <a
                    href={`https://dev.azure.com/${encodeURIComponent(
                      organization || "gerentemax-dev"
                    )}/_usersSettings/tokens`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[var(--gmax-blue)] hover:underline"
                  >
                    <span>Gerar PAT no Azure DevOps</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              {/* Resultado do Teste */}
              {testResult && (
                <div
                  className={cn(
                    "rounded-2xl border p-4 text-xs",
                    testResult.ok
                      ? "border-emerald-300 bg-emerald-50/75 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                      : "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                  )}
                >
                  {testResult.ok ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span>
                          Conectado ao board &ldquo;{testResult.boardName}&rdquo;!
                        </span>
                      </div>
                      <div>
                        <strong>Colunas encontradas:</strong>{" "}
                        {testResult.columns?.join(" › ") || "—"}
                      </div>
                      <div>
                        <strong>Tipos no board:</strong>{" "}
                        {testResult.workItemTypes?.join(", ") || "—"}
                      </div>
                      {testResult.areaPath && (
                        <div>
                          <strong>Area Path padrão:</strong> {testResult.areaPath}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="font-semibold">{testResult.error}</div>
                  )}
                </div>
              )}

              {/* Sincronização automática */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-sky-50/60 px-3.5 py-2.5 text-xs dark:border-sky-900/60 dark:bg-sky-950/25">
                <div className="flex items-center gap-2 text-[var(--gmax-text)]">
                  <Clock className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  <span>
                    <strong>Sincronização automática:</strong> todo dia às{" "}
                    <strong>00:00</strong> e às <strong>12:00</strong> (Horário de Brasília)
                  </span>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10.5px] font-bold",
                    enabled && config?.has_token
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  )}
                >
                  {enabled && config?.has_token ? "Ativa" : "Aguardando ativação"}
                </span>
              </div>

              {/* Última sincronização */}
              {config?.last_synced_at && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-bg)]/50 px-3.5 py-2.5 text-xs text-[var(--gmax-text-muted)]">
                  <span>
                    Última sincronização:{" "}
                    <strong className="text-[var(--gmax-text)]">
                      {formatDateTimeBr(config.last_synced_at)}
                    </strong>
                  </span>
                  {config.last_sync_status === "error" && config.last_sync_error && (
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      {config.last_sync_error}
                    </span>
                  )}
                </div>
              )}
            </form>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t bg-[var(--gmax-bg)]/60 px-6 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={testing || saving}
                  onClick={() => void handleTest()}
                  className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-xs font-bold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)] disabled:opacity-60"
                >
                  {testing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Testar Conexão</span>
                </button>

                <button
                  type="button"
                  disabled={syncing || pushingPending || saving}
                  onClick={() => void handleSyncNow(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gmax-blue)]/35 bg-[var(--gmax-blue-soft)] px-3.5 py-2 text-xs font-bold text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white disabled:opacity-60"
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", syncing && "animate-spin")}
                  />
                  <span>Sincronizar Agora</span>
                </button>

                {pendingLocalCount > 0 && (
                  <button
                    type="button"
                    disabled={syncing || pushingPending || saving}
                    onClick={() => void handleSyncNow(true)}
                    title="Enviar cards criados localmente que ainda não estão no Azure DevOps"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white disabled:opacity-60 dark:text-emerald-300"
                  >
                    {pushingPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="h-3.5 w-3.5" />
                    )}
                    <span>Enviar Pendentes ({pendingLocalCount})</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border bg-[var(--gmax-surface)] px-4 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? "Salvando..." : "Salvar"}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
