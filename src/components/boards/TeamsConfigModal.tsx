"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Lock,
  MessageSquareShare,
  Monitor,
  Save,
  Send,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import {
  saveTeamsConfig,
  testTeamsConnection,
} from "@/lib/board-api";
import { toTeamsDesktopProtocolUrl } from "@/lib/teams-links";
import type {
  QaTeamsDeliveryMode,
  QaTeamsPayloadMode,
  QaTeamsSettingsPublic,
} from "@/lib/types";
import { cn, formatDateTimeBr } from "@/lib/utils";

interface TeamsConfigModalProps {
  open: boolean;
  config: QaTeamsSettingsPublic | null;
  onClose: () => void;
  onConfigUpdated: (next: QaTeamsSettingsPublic) => void;
}

const POWER_AUTOMATE_SCHEMA = JSON.stringify(
  {
    type: "object",
    properties: {
      subject: { type: "string" },
      devopsNumber: { type: "string" },
      title: { type: "string" },
      workItemType: { type: "string" },
      devopsUrl: { type: "string" },
      qualityMaxUrl: { type: "string" },
      htmlBody: { type: "string" },
      text: { type: "string" },
    },
  },
  null,
  2
);

const PAYLOAD_MODE_OPTIONS: SelectOption[] = [
  {
    value: "unified",
    label: "Unificado (Recomendado — Adaptive Card + Assunto)",
    description:
      "Funciona tanto com o Workflow padrão do Teams quanto com Power Automate personalizado.",
  },
  {
    value: "power_automate",
    label: "Power Automate (Post nativo com Assunto em Canal Privado)",
    description:
      "Envia subject, devopsUrl, qualityMaxUrl e htmlBody para mapear 'Postar como: Usuário'.",
  },
  {
    value: "adaptive_card",
    label: "Adaptive Card (Somente Workflow padrão do Teams)",
    description:
      "Envia exclusivamente o Adaptive Card v1.4 para o gatilho 'Quando uma solicitação de webhook for recebida'.",
  },
];

export function TeamsConfigModal({
  open,
  config,
  onClose,
  onConfigUpdated,
}: TeamsConfigModalProps) {
  const { notify } = useQa();
  const backdropMouseDownRef = useRef(false);

  const [enabled, setEnabled] = useState(config?.enabled ?? false);
  const [deliveryMode, setDeliveryMode] = useState<QaTeamsDeliveryMode>(
    config?.delivery_mode ?? "desktop"
  );
  const [teamName, setTeamName] = useState(
    config?.team_name || "GerenteMax Geral"
  );
  const [channelName, setChannelName] = useState(
    config?.channel_name || "Cards"
  );
  const [channelLink, setChannelLink] = useState(config?.channel_link || "");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [showWebhook, setShowWebhook] = useState(false);
  const [payloadMode, setPayloadMode] = useState<QaTeamsPayloadMode>(
    config?.payload_mode ?? "unified"
  );
  const [appBaseUrl, setAppBaseUrl] = useState(
    config?.app_base_url || "https://quality-max.vercel.app"
  );
  const [notifyOnCardCreate, setNotifyOnCardCreate] = useState(
    config?.notify_on_card_create ?? true
  );
  const [notifyOnBugCreate, setNotifyOnBugCreate] = useState(
    config?.notify_on_bug_create ?? true
  );

  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    channelName?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!open || !config) return;
    setEnabled(config.enabled);
    setDeliveryMode(config.delivery_mode || "desktop");
    setTeamName(config.team_name || "GerenteMax Geral");
    setChannelName(config.channel_name || "Cards");
    setChannelLink(config.channel_link || "");
    setWebhookUrl("");
    setPayloadMode(config.payload_mode || "unified");
    setAppBaseUrl(config.app_base_url || "https://quality-max.vercel.app");
    setNotifyOnCardCreate(config.notify_on_card_create ?? true);
    setNotifyOnBugCreate(config.notify_on_bug_create ?? true);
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

  const handleSave = async (clearWebhook = false): Promise<boolean> => {
    setSaving(true);
    try {
      const saved = await saveTeamsConfig({
        enabled,
        delivery_mode: deliveryMode,
        team_name: teamName,
        channel_name: channelName,
        channel_link: channelLink,
        webhook_url: webhookUrl.trim() ? webhookUrl.trim() : undefined,
        clear_webhook: clearWebhook,
        payload_mode: payloadMode,
        app_base_url: appBaseUrl,
        notify_on_card_create: notifyOnCardCreate,
        notify_on_bug_create: notifyOnBugCreate,
      });
      onConfigUpdated(saved);
      if (webhookUrl.trim() || clearWebhook) {
        setWebhookUrl("");
      }
      notify(
        clearWebhook
          ? "Webhook do Teams removido com segurança."
          : "Configurações do Microsoft Teams salvas!"
      );
      return true;
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "Erro ao salvar configurações do Teams.",
        "error"
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const cleanPreviewBase = (appBaseUrl || "https://quality-max.vercel.app")
    .trim()
    .replace(/\/+$/, "");

  const handleTest = async () => {
    if (deliveryMode === "desktop") {
      const sampleText = [
        "4647 - [TESTE] Integração Quality Max ↔ Microsoft Teams",
        "https://dev.azure.com/gerentemax-dev/GerenteMax/_boards/board/t/Front/Stories?workitem=4647",
        `${cleanPreviewBase}/boards`,
      ].join("\n");
      try {
        await navigator.clipboard.writeText(sampleText);
      } catch {
        // segue abrindo o Teams Desktop mesmo sem foco no clipboard
      }
      const targetUrl = toTeamsDesktopProtocolUrl(channelLink);
      window.location.href = targetUrl;
      notify(
        `Texto de teste copiado e abrindo "${channelName || "Cards"}" no Teams Desktop!`
      );
      return;
    }

    setTesting(true);
    setTestResult(null);
    try {
      const res = await testTeamsConnection({
        webhook_url: webhookUrl.trim() || undefined,
        channel_name: channelName,
        payload_mode: payloadMode,
        app_base_url: appBaseUrl,
      });
      setTestResult(res);
      if (res.ok) {
        notify(
          `Post de teste enviado para o canal "${res.channelName || channelName}" no Teams!`
        );
      } else {
        notify(res.error || "Falha ao enviar teste para o Teams.", "error");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao testar webhook do Teams.";
      setTestResult({ ok: false, error: msg });
      notify(msg, "error");
    } finally {
      setTesting(false);
    }
  };

  const handleCopySchema = async () => {
    try {
      await navigator.clipboard.writeText(POWER_AUTOMATE_SCHEMA);
      setCopiedSchema(true);
      notify("Schema JSON copiado para a área de transferência!");
      setTimeout(() => setCopiedSchema(false), 2000);
    } catch {
      notify("Não foi possível copiar automaticamente.", "error");
    }
  };

  const webhookStatusLabel = config?.has_webhook
    ? config.webhook_source === "env"
      ? `Ativo via variável de ambiente (${config.webhook_masked})`
      : `Webhook salvo com segurança (${config.webhook_masked})`
    : "Nenhum webhook configurado ainda";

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
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-300">
                  <MessageSquareShare className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[var(--gmax-text)] sm:text-lg">
                    Integração Microsoft Teams
                  </h2>
                  <p className="text-xs text-[var(--gmax-text-muted)]">
                    Prepara ou posta no canal{" "}
                    <strong>{channelName || "Cards"}</strong>{" "}
                    <strong>apenas ao criar</strong> um Card ou Bug novo (nunca em edições ou sincronizações).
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
            <div className="qa-scroll flex-1 space-y-5 overflow-y-auto p-6">
              {/* Preview exato do post */}
              <div className="rounded-2xl border border-indigo-200/70 bg-slate-900 p-4 text-slate-100 shadow-xs dark:border-indigo-800/60">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-indigo-300 uppercase">
                    <Lock className="h-3 w-3" />
                    <span>
                      Pré-visualização do post no canal &ldquo;{channelName || "Cards"}&rdquo;
                    </span>
                  </span>
                  <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-200">
                    Somente na criação
                  </span>
                </div>
                <div className="rounded-xl border border-slate-700/80 bg-slate-800/85 px-4 py-3 text-xs leading-relaxed">
                  <div className="text-sm font-bold text-white">
                    4647 - [GERENCIAL COMERCIAL] Criar a tela do Dashboard gerencial comercial
                  </div>
                  <div className="mt-1.5 space-y-0.5 break-all">
                    <div className="text-sky-400 underline">
                      https://dev.azure.com/gerentemax-dev/GerenteMax/_boards/board/t/Front/Stories?workitem=4647
                    </div>
                    <div className="text-sky-400 underline">
                      {cleanPreviewBase}/boards?card=id-do-card
                    </div>
                  </div>
                </div>
              </div>

              {/* Modo de Integração */}
              <div>
                <label className="mb-2 block text-xs font-bold text-[var(--gmax-text)]">
                  Modo de Integração
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode("desktop")}
                    className={cn(
                      "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                      deliveryMode === "desktop"
                        ? "border-indigo-500/70 bg-indigo-500/10"
                        : "bg-[var(--gmax-bg)]/60 hover:border-indigo-400/50"
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        deliveryMode === "desktop"
                          ? "bg-indigo-600 text-white"
                          : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)]"
                      )}
                    >
                      <Monitor className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-[var(--gmax-text)]">
                          Teams Desktop (Sem login)
                        </span>
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          Recomendado
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--gmax-text-muted)]">
                        Prepara título e links prontos e abre o canal direto no Teams Desktop. Não conecta sua conta.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryMode("webhook")}
                    className={cn(
                      "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                      deliveryMode === "webhook"
                        ? "border-indigo-500/70 bg-indigo-500/10"
                        : "bg-[var(--gmax-bg)]/60 hover:border-indigo-400/50"
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        deliveryMode === "webhook"
                          ? "bg-indigo-600 text-white"
                          : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)]"
                      )}
                    >
                      <Webhook className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[var(--gmax-text)]">
                        Webhook Automático
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--gmax-text-muted)]">
                        Envia direto por HTTP via URL do Power Automate / Workflows (opcional).
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setEnabled((v) => !v)}
                  className={cn(
                    "flex items-center justify-between gap-2.5 rounded-2xl border p-3.5 text-left transition-colors",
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
                      Habilita ao criar itens
                    </div>
                  </div>
                  <span
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full transition-colors",
                      enabled ? "bg-[var(--gmax-blue)]" : "bg-slate-300 dark:bg-slate-600"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-2xs transition-transform",
                        enabled && "translate-x-4"
                      )}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setNotifyOnCardCreate((v) => !v)}
                  className={cn(
                    "flex items-center justify-between gap-2.5 rounded-2xl border p-3.5 text-left transition-colors",
                    notifyOnCardCreate
                      ? "border-[var(--gmax-blue)]/50 bg-[var(--gmax-blue-soft)]"
                      : "bg-[var(--gmax-bg)]/60"
                  )}
                >
                  <div>
                    <div className="text-xs font-bold text-[var(--gmax-text)]">
                      Ao criar Card
                    </div>
                    <div className="text-[11px] text-[var(--gmax-text-muted)]">
                      Novos cards raiz
                    </div>
                  </div>
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                      notifyOnCardCreate
                        ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white"
                        : "border-[var(--gmax-border)] bg-[var(--gmax-surface)]"
                    )}
                  >
                    {notifyOnCardCreate && <Check className="h-3.5 w-3.5" />}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setNotifyOnBugCreate((v) => !v)}
                  className={cn(
                    "flex items-center justify-between gap-2.5 rounded-2xl border p-3.5 text-left transition-colors",
                    notifyOnBugCreate
                      ? "border-[var(--gmax-blue)]/50 bg-[var(--gmax-blue-soft)]"
                      : "bg-[var(--gmax-bg)]/60"
                  )}
                >
                  <div>
                    <div className="text-xs font-bold text-[var(--gmax-text)]">
                      Ao criar Bug
                    </div>
                    <div className="text-[11px] text-[var(--gmax-text-muted)]">
                      Novos bugs filhos
                    </div>
                  </div>
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                      notifyOnBugCreate
                        ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white"
                        : "border-[var(--gmax-border)] bg-[var(--gmax-surface)]"
                    )}
                  >
                    {notifyOnBugCreate && <Check className="h-3.5 w-3.5" />}
                  </span>
                </button>
              </div>

              {deliveryMode === "desktop" ? (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                      <Link2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Link do Canal no Teams Desktop</span>
                    </label>
                    <input
                      type="url"
                      value={channelLink}
                      onChange={(e) => setChannelLink(e.target.value)}
                      placeholder="https://teams.microsoft.com/l/channel/..."
                      className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                    />
                    <p className="mt-1.5 text-[11px] text-[var(--gmax-text-muted)]">
                      Opcional, mas recomendado: sem ele abre apenas o Teams Desktop; com o link do canal, abre direto dentro de{" "}
                      <strong>{channelName || "Cards"} 🔒</strong>.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-indigo-200/70 bg-indigo-50/60 p-4 text-xs text-indigo-950 dark:border-indigo-800/60 dark:bg-indigo-950/35 dark:text-indigo-100">
                    <div className="mb-1.5 font-bold">
                      Como pegar o link em 10 segundos no Teams Desktop (sem login):
                    </div>
                    <ol className="list-decimal space-y-1 pl-4 text-[11.5px] leading-relaxed opacity-95">
                      <li>
                        No seu <strong>Teams Desktop</strong>, clique nos{" "}
                        <strong>3 pontinhos (...)</strong> ao lado do canal{" "}
                        <strong>Cards 🔒</strong> → <strong>Copiar link do canal</strong>{" "}
                        (<em>Obter link do canal</em>).
                      </li>
                      <li>
                        Cole esse link no campo acima, ative{" "}
                        <strong>Integração Ativa</strong> e clique em <strong>Salvar</strong>.
                      </li>
                      <li>
                        Sempre que você criar um Card ou Bug novo no Quality Max, o sistema copia os textos no padrão exato e abre direto o canal no Teams Desktop para você colar e postar.
                      </li>
                    </ol>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[var(--gmax-text)]">
                      URL do Webhook (Teams Workflows / Power Automate)
                    </label>
                    <span className="text-[11px] font-medium text-[var(--gmax-text-muted)]">
                      {webhookStatusLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showWebhook ? "text" : "password"}
                        value={webhookUrl}
                        onChange={(e) => setWebhookUrl(e.target.value)}
                        placeholder={
                          config?.has_webhook
                            ? "Deixe em branco para manter o webhook atual ou cole um novo..."
                            : "https://prod-xx.brazilsouth.logic.azure.com/workflows/..."
                        }
                        className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] py-2 pr-10 pl-3.5 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowWebhook((v) => !v)}
                        title={showWebhook ? "Ocultar URL" : "Mostrar URL"}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                      >
                        {showWebhook ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {config?.has_webhook && config.webhook_source === "db" && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSave(true)}
                        title="Remover webhook salvo"
                        className="inline-flex h-[42px] items-center gap-1.5 rounded-xl border border-rose-200 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-800 dark:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Limpar</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Equipe, Canal, URL Base & Formato */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[var(--gmax-text)]">
                    Equipe no Teams
                  </label>
                  <input
                    type="text"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="GerenteMax Geral"
                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[var(--gmax-text)]">
                    Nome do Canal
                  </label>
                  <input
                    type="text"
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    placeholder="Cards"
                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>

                <div className={cn(deliveryMode === "desktop" && "sm:col-span-2")}>
                  <label className="mb-1.5 block text-xs font-bold text-[var(--gmax-text)]">
                    URL pública do Quality Max
                  </label>
                  <input
                    type="url"
                    value={appBaseUrl}
                    onChange={(e) => setAppBaseUrl(e.target.value)}
                    placeholder="https://quality-max.vercel.app"
                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                </div>

                {deliveryMode === "webhook" && (
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[var(--gmax-text)]">
                      Formato do Payload
                    </label>
                    <CustomSelect
                      value={payloadMode}
                      onChange={(v) => setPayloadMode(v as QaTeamsPayloadMode)}
                      options={PAYLOAD_MODE_OPTIONS}
                    />
                  </div>
                )}
              </div>

              {/* Guia passo a passo para Webhook (modo webhook) */}
              {deliveryMode === "webhook" && (
                <div className="rounded-2xl border bg-[var(--gmax-bg)]/55">
                  <button
                    type="button"
                    onClick={() => setGuideOpen((v) => !v)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <BellRing className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      <span className="text-xs font-bold text-[var(--gmax-text)]">
                        Passo a passo para Webhook no canal privado &ldquo;Cards 🔒&rdquo; (Power Automate)
                      </span>
                    </div>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 text-[var(--gmax-text-muted)] transition-transform",
                        guideOpen && "rotate-180"
                      )}
                    />
                  </button>

                  <AnimatedCollapse open={guideOpen}>
                    <div className="space-y-3 border-t px-4 py-3.5 text-xs text-[var(--gmax-text-muted)]">
                      <ol className="list-decimal space-y-2 pl-4 leading-relaxed">
                        <li>
                          No Power Automate (<code>make.powerautomate.com</code>), crie um fluxo com gatilho{" "}
                          <strong>&ldquo;Quando uma solicitação HTTP for recebida&rdquo;</strong> e ação{" "}
                          <strong>&ldquo;Postar mensagem em um chat ou canal&rdquo;</strong>.
                        </li>
                        <li>
                          <strong className="text-amber-700 dark:text-amber-300">
                            Importante para canal privado (cadeado 🔒):
                          </strong>{" "}
                          altere <strong>Postar como</strong> para <strong>Usuário (User)</strong> e mapeie{" "}
                          <strong>Assunto = <code>subject</code></strong> e{" "}
                          <strong>Mensagem = <code>htmlBody</code></strong>.
                        </li>
                        <li>
                          Salve o fluxo, copie a <strong>URL HTTP POST</strong> gerada, cole acima e clique em{" "}
                          <strong>Testar envio no Teams</strong>.
                        </li>
                      </ol>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3 py-2">
                        <span className="text-[11px] font-semibold text-[var(--gmax-text)]">
                          Schema JSON para o gatilho HTTP do Power Automate
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopySchema()}
                          className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--gmax-blue)] hover:border-[var(--gmax-blue)]"
                        >
                          {copiedSchema ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedSchema ? "Copiado!" : "Copiar Schema JSON"}</span>
                        </button>
                      </div>
                    </div>
                  </AnimatedCollapse>
                </div>
              )}

              {/* Resultado do teste (webhook) */}
              {deliveryMode === "webhook" && testResult && (
                <div
                  className={cn(
                    "rounded-2xl border p-4 text-xs",
                    testResult.ok
                      ? "border-emerald-300 bg-emerald-50/75 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                      : "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                  )}
                >
                  {testResult.ok ? (
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        Mensagem de teste aceita pelo Microsoft Teams para o canal &ldquo;
                        {testResult.channelName || channelName}&rdquo;!
                      </span>
                    </div>
                  ) : (
                    <div className="font-semibold">{testResult.error}</div>
                  )}
                </div>
              )}

              {/* Último envio */}
              {deliveryMode === "webhook" && config?.last_sent_at && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-bg)]/50 px-3.5 py-2.5 text-xs text-[var(--gmax-text-muted)]">
                  <span>
                    Último envio ao Teams:{" "}
                    <strong className="text-[var(--gmax-text)]">
                      {formatDateTimeBr(config.last_sent_at)}
                    </strong>
                  </span>
                  {config.last_status === "error" && config.last_error && (
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      {config.last_error}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t bg-[var(--gmax-bg)]/60 px-6 py-4">
              <button
                type="button"
                disabled={testing || saving}
                onClick={() => void handleTest()}
                className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-xs font-bold text-[var(--gmax-text)] hover:border-indigo-500 hover:text-indigo-600 disabled:opacity-60 dark:hover:text-indigo-300"
              >
                {testing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : deliveryMode === "desktop" ? (
                  <ExternalLink className="h-3.5 w-3.5" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>
                  {deliveryMode === "desktop"
                    ? "Testar no Teams Desktop"
                    : "Testar envio no Teams"}
                </span>
              </button>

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
