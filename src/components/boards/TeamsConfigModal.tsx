"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  MessageSquareShare,
  Monitor,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import {
  lockTeamsConfig,
  saveTeamsConfig,
  testTeamsConnection,
  unlockTeamsConfig,
} from "@/lib/board-api";
import { toTeamsDesktopProtocolUrl } from "@/lib/teams-links";
import type {
  QaTeamsDeliveryMode,
  QaTeamsPayloadMode,
  QaTeamsSettingsPublic,
  QaTeamsSettingsSummary,
} from "@/lib/types";
import { cn, formatDateTimeBr } from "@/lib/utils";

interface TeamsConfigModalProps {
  open: boolean;
  config?: QaTeamsSettingsSummary | QaTeamsSettingsPublic | null;
  onClose: () => void;
  onConfigUpdated: (
    next: QaTeamsSettingsSummary | QaTeamsSettingsPublic
  ) => void;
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

const SMTP_PRESETS = [
  {
    id: "gmail",
    label: "Gmail (Senha de App)",
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
  },
  {
    id: "office365",
    label: "Microsoft 365 / Outlook",
    host: "smtp.office365.com",
    port: 587,
    secure: false,
  },
  {
    id: "brevo",
    label: "Brevo (Grátis 300/dia)",
    host: "smtp-relay.brevo.com",
    port: 587,
    secure: false,
  },
];

export function TeamsConfigModal({
  open,
  onClose,
  onConfigUpdated,
}: TeamsConfigModalProps) {
  const { notify } = useQa();
  const backdropMouseDownRef = useRef(false);

  const [unlockedConfig, setUnlockedConfig] =
    useState<QaTeamsSettingsPublic | null>(null);
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setUnlockedConfig(null);
      setAdminPassword("");
      setShowAdminPassword(false);
      setUnlockError(null);
      setUnlocking(false);
    }
  }, [open]);

  const handleLockAndClose = () => {
    setUnlockedConfig(null);
    setAdminPassword("");
    setShowAdminPassword(false);
    setUnlockError(null);
    void lockTeamsConfig();
    onClose();
  };

  const handleLockOnly = () => {
    setUnlockedConfig(null);
    setAdminPassword("");
    setShowAdminPassword(false);
    setUnlockError(null);
    void lockTeamsConfig();
    notify("Integração Microsoft Teams bloqueada novamente.");
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUnlockedConfig(null);
        setAdminPassword("");
        setShowAdminPassword(false);
        setUnlockError(null);
        void lockTeamsConfig();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword || unlocking) return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      const fullConfig = await unlockTeamsConfig(adminPassword);
      setAdminPassword("");
      setShowAdminPassword(false);
      setUnlockedConfig(fullConfig);
      onConfigUpdated(fullConfig);
    } catch (err) {
      setUnlockError(
        err instanceof Error
          ? err.message
          : "Senha incorreta ou acesso bloqueado."
      );
    } finally {
      setUnlocking(false);
    }
  };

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
              handleLockAndClose();
            }
            backdropMouseDownRef.current = false;
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.14 }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl",
              unlockedConfig ? "max-w-3xl" : "max-w-md"
            )}
          >
            {!unlockedConfig ? (
              <form onSubmit={(e) => void handleUnlockSubmit(e)} className="flex flex-col">
                <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-[var(--gmax-text)]">
                        Integração Microsoft Teams
                      </h2>
                      <p className="text-xs text-[var(--gmax-text-muted)]">
                        Conexão individual protegida pela sua senha
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleLockAndClose}
                    className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="space-y-4 p-6">
                  <div className="rounded-2xl border border-indigo-200/70 bg-indigo-50/70 p-3.5 text-xs leading-relaxed text-indigo-950 dark:border-indigo-800/60 dark:bg-indigo-950/35 dark:text-indigo-100">
                    <div className="mb-1 flex items-center gap-1.5 font-bold">
                      <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />
                      <span>Configuração pessoal isolada no servidor</span>
                    </div>
                    <p className="text-[11.5px] opacity-90">
                      Para visualizar ou alterar seu e-mail de canal, credenciais SMTP, webhook ou link do Teams, informe a senha de segurança do seu botão Teams.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="teams-admin-password"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                      <span>Senha do Teams</span>
                    </label>
                    <div className="relative">
                      <input
                        id="teams-admin-password"
                        name="teams-admin-password"
                        type={showAdminPassword ? "text" : "password"}
                        autoFocus
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        value={adminPassword}
                        onChange={(e) => {
                          setAdminPassword(e.target.value);
                          if (unlockError) setUnlockError(null);
                        }}
                        placeholder="Digite a senha para desbloquear..."
                        className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] py-2 pr-10 pl-3.5 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((v) => !v)}
                        title={showAdminPassword ? "Ocultar senha" : "Mostrar senha"}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                      >
                        {showAdminPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {unlockError && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{unlockError}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 border-t bg-[var(--gmax-bg)]/60 px-6 py-4">
                  <button
                    type="button"
                    onClick={handleLockAndClose}
                    className="rounded-xl border bg-[var(--gmax-surface)] px-4 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={unlocking || !adminPassword}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
                  >
                    {unlocking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    <span>{unlocking ? "Validando..." : "Desbloquear"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <TeamsConfigUnlockedPanel
                config={unlockedConfig}
                onConfigUpdated={(next) => {
                  setUnlockedConfig(next);
                  onConfigUpdated(next);
                }}
                onLock={handleLockOnly}
                onClose={handleLockAndClose}
              />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface TeamsConfigUnlockedPanelProps {
  config: QaTeamsSettingsPublic;
  onConfigUpdated: (next: QaTeamsSettingsPublic) => void;
  onLock: () => void;
  onClose: () => void;
}

function TeamsConfigUnlockedPanel({
  config,
  onConfigUpdated,
  onLock,
  onClose,
}: TeamsConfigUnlockedPanelProps) {
  const { notify } = useQa();

  const [enabled, setEnabled] = useState(config.enabled ?? false);
  const [deliveryMode, setDeliveryMode] = useState<QaTeamsDeliveryMode>(
    config.delivery_mode ?? "desktop"
  );
  const [teamName, setTeamName] = useState(
    config.team_name || "GerenteMax Geral"
  );
  const [channelName, setChannelName] = useState(
    config.channel_name || "Cards"
  );
  const [channelLink, setChannelLink] = useState(config.channel_link || "");

  // Campos de E-mail do Canal (SMTP 100% automático)
  const [channelEmail, setChannelEmail] = useState(config.channel_email || "");
  const [smtpHost, setSmtpHost] = useState(config.smtp_host || "");
  const [smtpPort, setSmtpPort] = useState<number>(config.smtp_port || 587);
  const [smtpSecure, setSmtpSecure] = useState(config.smtp_secure ?? false);
  const [smtpUser, setSmtpUser] = useState(config.smtp_user || "");
  const [smtpPass, setSmtpPass] = useState("");
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [smtpFrom, setSmtpFrom] = useState(config.smtp_from || "");

  // Campos de Webhook
  const [webhookUrl, setWebhookUrl] = useState("");
  const [showWebhook, setShowWebhook] = useState(false);
  const [payloadMode, setPayloadMode] = useState<QaTeamsPayloadMode>(
    config.payload_mode ?? "unified"
  );

  const [appBaseUrl, setAppBaseUrl] = useState(
    config.app_base_url || "https://quality-max.vercel.app"
  );
  const [notifyOnCardCreate, setNotifyOnCardCreate] = useState(
    config.notify_on_card_create ?? true
  );
  const [notifyOnBugCreate, setNotifyOnBugCreate] = useState(
    config.notify_on_bug_create ?? true
  );

  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    mode?: QaTeamsDeliveryMode;
    channelName?: string;
    channelEmail?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    setEnabled(config.enabled);
    setDeliveryMode(config.delivery_mode || "desktop");
    setTeamName(config.team_name || "GerenteMax Geral");
    setChannelName(config.channel_name || "Cards");
    setChannelLink(config.channel_link || "");
    setChannelEmail(config.channel_email || "");
    setSmtpHost(config.smtp_host || "");
    setSmtpPort(config.smtp_port || 587);
    setSmtpSecure(config.smtp_secure ?? false);
    setSmtpUser(config.smtp_user || "");
    setSmtpPass("");
    setSmtpFrom(config.smtp_from || "");
    setWebhookUrl("");
    setPayloadMode(config.payload_mode || "unified");
    setAppBaseUrl(config.app_base_url || "https://quality-max.vercel.app");
    setNotifyOnCardCreate(config.notify_on_card_create ?? true);
    setNotifyOnBugCreate(config.notify_on_bug_create ?? true);
    setTestResult(null);
  }, [config]);

  const handleSave = async (opts?: {
    clearWebhook?: boolean;
    clearSmtpPass?: boolean;
  }): Promise<boolean> => {
    setSaving(true);
    try {
      const saved = await saveTeamsConfig({
        enabled,
        delivery_mode: deliveryMode,
        team_name: teamName,
        channel_name: channelName,
        channel_link: channelLink,
        channel_email: channelEmail,
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        smtp_secure: smtpSecure,
        smtp_user: smtpUser,
        smtp_pass: smtpPass.trim() ? smtpPass.trim() : undefined,
        clear_smtp_pass: opts?.clearSmtpPass,
        smtp_from: smtpFrom,
        webhook_url: webhookUrl.trim() ? webhookUrl.trim() : undefined,
        clear_webhook: opts?.clearWebhook,
        payload_mode: payloadMode,
        app_base_url: appBaseUrl,
        notify_on_card_create: notifyOnCardCreate,
        notify_on_bug_create: notifyOnBugCreate,
      });
      onConfigUpdated(saved);
      if (webhookUrl.trim() || opts?.clearWebhook) {
        setWebhookUrl("");
      }
      if (smtpPass.trim() || opts?.clearSmtpPass) {
        setSmtpPass("");
      }
      notify(
        opts?.clearWebhook
          ? "Webhook do Teams removido com segurança."
          : opts?.clearSmtpPass
          ? "Senha SMTP removida com segurança."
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
        delivery_mode: deliveryMode,
        channel_name: channelName,
        channel_email: channelEmail.trim() || undefined,
        smtp_host: smtpHost.trim() || undefined,
        smtp_port: smtpPort,
        smtp_secure: smtpSecure,
        smtp_user: smtpUser.trim() || undefined,
        smtp_pass: smtpPass.trim() || undefined,
        smtp_from: smtpFrom.trim() || undefined,
        webhook_url: webhookUrl.trim() || undefined,
        payload_mode: payloadMode,
        app_base_url: appBaseUrl,
      });
      setTestResult(res);
      if (res.ok) {
        notify(
          res.mode === "email"
            ? `E-mail de teste enviado para "${res.channelEmail || channelEmail}"! Confira o canal "${res.channelName || channelName}" no Teams.`
            : `Post de teste enviado para o canal "${res.channelName || channelName}" no Teams!`
        );
      } else {
        notify(res.error || "Falha ao enviar teste para o Teams.", "error");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao testar envio no Teams.";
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

  const smtpPassStatusLabel = config?.has_smtp_pass
    ? config.smtp_source === "env"
      ? `Senha SMTP ativa via ambiente (${config.smtp_pass_masked})`
      : `Senha SMTP salva com segurança (${config.smtp_pass_masked})`
    : "Nenhuma senha salva";

  return (
    <>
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
                    Posta no canal{" "}
                    <strong>{channelName || "Cards"}</strong>{" "}
                    <strong>apenas ao criar</strong> um Card ou Bug novo (nunca em edições ou sincronizações).
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onLock}
                  title="Bloquear tela novamente"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Bloquear</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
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

              {/* Modo de Integração (3 modos) */}
              <div>
                <label className="mb-2 block text-xs font-bold text-[var(--gmax-text)]">
                  Modo de Integração
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode("email")}
                    className={cn(
                      "flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors",
                      deliveryMode === "email"
                        ? "border-indigo-500/70 bg-indigo-500/10"
                        : "bg-[var(--gmax-bg)]/60 hover:border-indigo-400/50"
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        deliveryMode === "email"
                          ? "bg-indigo-600 text-white"
                          : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)]"
                      )}
                    >
                      <Mail className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-bold text-[var(--gmax-text)]">
                          E-mail do Canal
                        </span>
                        <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700 dark:text-emerald-300">
                          100% Automático
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--gmax-text-muted)]">
                        Envia direto para <code>@br.teams.ms</code> e vira post automático.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryMode("desktop")}
                    className={cn(
                      "flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors",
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
                      <div className="text-xs font-bold text-[var(--gmax-text)]">
                        Teams Desktop
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--gmax-text-muted)]">
                        Sem login: copia título/links e abre o canal no Teams Desktop.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryMode("webhook")}
                    className={cn(
                      "flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors",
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
                        Webhook
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--gmax-text-muted)]">
                        Post automático via URL do Power Automate / Workflows.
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

              {/* Campos específicos de cada modo */}
              {deliveryMode === "email" && (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                      <Mail className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>E-mail oficial do Canal (@*.teams.ms)</span>
                    </label>
                    <input
                      type="text"
                      value={channelEmail}
                      onChange={(e) => setChannelEmail(e.target.value)}
                      placeholder="canal.empresa@br.teams.ms"
                      className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                    />
                  </div>

                  {/* Presets rápidos de SMTP */}
                  <div>
                    <span className="mb-1.5 block text-[11px] font-bold text-[var(--gmax-text-muted)]">
                      Preenchimento rápido de SMTP:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {SMTP_PRESETS.map((preset) => {
                        const active = smtpHost === preset.host;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setSmtpHost(preset.host);
                              setSmtpPort(preset.port);
                              setSmtpSecure(preset.secure);
                            }}
                            className={cn(
                              "rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition-colors",
                              active
                                ? "border-indigo-500 bg-indigo-500/12 text-indigo-700 dark:text-indigo-200"
                                : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:border-indigo-400 hover:text-[var(--gmax-text)]"
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                        Servidor SMTP
                      </label>
                      <input
                        type="text"
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                        placeholder="smtp.gmail.com ou smtp.office365.com"
                        className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                        Porta
                      </label>
                      <input
                        type="number"
                        value={smtpPort}
                        onChange={(e) => {
                          const p = Number(e.target.value) || 587;
                          setSmtpPort(p);
                          if (p === 465) setSmtpSecure(true);
                          if (p === 587) setSmtpSecure(false);
                        }}
                        className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-end sm:col-span-3">
                      <button
                        type="button"
                        onClick={() => setSmtpSecure((v) => !v)}
                        className={cn(
                          "flex h-[40px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors",
                          smtpSecure
                            ? "border-indigo-500/60 bg-indigo-500/10 text-indigo-700 dark:text-indigo-200"
                            : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)]"
                        )}
                      >
                        <span>SSL (465)</span>
                        <span
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded border",
                            smtpSecure
                              ? "border-indigo-600 bg-indigo-600 text-white"
                              : "border-[var(--gmax-border)]"
                          )}
                        >
                          {smtpSecure && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    </div>

                    <div className="sm:col-span-6">
                      <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                        Usuário SMTP (E-mail remetente)
                      </label>
                      <input
                        type="text"
                        value={smtpUser}
                        onChange={(e) => setSmtpUser(e.target.value)}
                        placeholder="seu-email@gmail.com ou noreply@empresa.com"
                        className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-6">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-[var(--gmax-text)]">
                          Senha / Senha de App
                        </label>
                        <span className="text-[10.5px] text-[var(--gmax-text-muted)]">
                          {smtpPassStatusLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <input
                            name="teams-smtp-password"
                            type={showSmtpPass ? "text" : "password"}
                            autoComplete="new-password"
                            data-lpignore="true"
                            data-1p-ignore="true"
                            value={smtpPass}
                            onChange={(e) => setSmtpPass(e.target.value)}
                            placeholder={
                              config?.has_smtp_pass
                                ? "Manter senha salva..."
                                : "Cole a senha de app..."
                            }
                            className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] py-2 pr-9 pl-3 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSmtpPass((v) => !v)}
                            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                          >
                            {showSmtpPass ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        {config?.has_smtp_pass && config.smtp_source === "db" && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void handleSave({ clearSmtpPass: true })
                            }
                            title="Remover senha SMTP salva"
                            className="inline-flex h-[40px] items-center rounded-xl border border-rose-200 px-2.5 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="sm:col-span-12">
                      <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                        Remetente exibido (From — opcional)
                      </label>
                      <input
                        type="text"
                        value={smtpFrom}
                        onChange={(e) => setSmtpFrom(e.target.value)}
                        placeholder="Quality Max QA <seu-email@dominio.com>"
                        className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3 py-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-[11.5px] leading-relaxed text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-100">
                    <strong>Regra do canal privado Cards 🔒:</strong> no Teams Desktop, clique nos{" "}
                    <strong>3 pontinhos (...)</strong> do canal <strong>Cards 🔒</strong> →{" "}
                    <strong>Obter endereço de email</strong> → <strong>Configurações avançadas</strong> e confira se está marcado{" "}
                    <strong>&ldquo;Qualquer pessoa pode enviar emails para este endereço&rdquo;</strong>{" "}
                    (ou use como Usuário SMTP um e-mail corporativo que seja membro desse canal). Se usar Gmail, crie uma{" "}
                    <strong>Senha de App</strong> em Segurança da Conta Google.
                  </div>
                </div>
              )}

              {deliveryMode === "desktop" && (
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
                      Ao criar um Card ou Bug novo, copia Assunto + 2 links e abre direto o canal{" "}
                      <strong>{channelName || "Cards"}</strong> no Teams Desktop.
                    </p>
                  </div>
                </div>
              )}

              {deliveryMode === "webhook" && (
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
                        name="teams-webhook-url"
                        type={showWebhook ? "text" : "password"}
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore="true"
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
                        onClick={() => void handleSave({ clearWebhook: true })}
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

                <div className={cn(deliveryMode !== "webhook" && "sm:col-span-2")}>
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

              {/* Resultado do teste */}
              {deliveryMode !== "desktop" && testResult && (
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
                        {testResult.mode === "email"
                          ? `E-mail de teste aceito para "${testResult.channelEmail}"! Verifique o canal "${testResult.channelName || channelName}" no Teams.`
                          : `Mensagem de teste aceita pelo Microsoft Teams para o canal "${testResult.channelName || channelName}"!`}
                      </span>
                    </div>
                  ) : (
                    <div className="font-semibold">{testResult.error}</div>
                  )}
                </div>
              )}

              {/* Último envio */}
              {deliveryMode !== "desktop" && config?.last_sent_at && (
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
                  {deliveryMode === "email"
                    ? "Enviar e-mail de teste ao Canal"
                    : deliveryMode === "desktop"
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
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? "Salvando..." : "Salvar"}</span>
                </button>
              </div>
            </div>
    </>
  );
}
