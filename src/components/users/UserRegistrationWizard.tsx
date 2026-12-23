"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BellRing,
  Briefcase,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  Monitor,
  Moon,
  Palette,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  UserPlus,
  Webhook,
  X,
} from "lucide-react";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { QA_ACCENT_THEMES, useQa } from "@/context/QaContext";
import {
  DEFAULT_PINNED_SCREEN_KEYS,
  buildMergedNavigation,
} from "@/data/erp-navigation";
import {
  QA_USER_ROLE_OPTIONS,
  type QaTeamsDeliveryMode,
  type QaTeamsPayloadMode,
  type QaUserAccentColor,
  type QaUserPublic,
  type QaUserThemeMode,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { AvatarUploader, getInitials } from "./AvatarUploader";
import { UserSidebarAccessSelector } from "./UserSidebarAccessSelector";

interface UserRegistrationWizardProps {
  open: boolean;
  autoLogin?: boolean;
  onClose: () => void;
  onSuccess: (result: {
    user: QaUserPublic;
    pendingApproval: boolean;
    credentials?: { email: string; password: string };
  }) => void;
}

const ROLE_SELECT_OPTIONS: SelectOption[] = QA_USER_ROLE_OPTIONS.map((role) => ({
  value: role,
  label: role,
}));

type TeamsChoice = "email" | "desktop" | "webhook" | "later";

const STEPS = [
  { id: 1, label: "Perfil", short: "Perfil" },
  { id: 2, label: "Aparência", short: "Visual" },
  { id: 3, label: "Teams", short: "Teams" },
  { id: 4, label: "Segurança", short: "Senha" },
] as const;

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

function computePasswordStrength(pwd: string): {
  score: number;
  label: string;
  barClass: string;
} {
  if (!pwd) return { score: 0, label: "", barClass: "bg-slate-300" };
  let score = 0;
  if (pwd.length >= 6) score++;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd) || /[^A-Za-z0-9]/.test(pwd)) score++;

  if (score <= 1) return { score: 1, label: "Fraca", barClass: "bg-rose-500" };
  if (score === 2) return { score: 2, label: "Média", barClass: "bg-amber-500" };
  if (score === 3) return { score: 3, label: "Boa", barClass: "bg-sky-500" };
  return { score: 4, label: "Forte", barClass: "bg-emerald-500" };
}

export function UserRegistrationWizard({
  open,
  autoLogin = false,
  onClose,
  onSuccess,
}: UserRegistrationWizardProps) {
  const {
    currentUser,
    allSystemRailModules: contextRailModules,
    notify,
  } = useQa();
  const backdropMouseDownRef = useRef(false);

  const fallbackNav = useMemo(() => buildMergedNavigation([]), []);
  const catalogRailModules =
    contextRailModules.length > 0
      ? contextRailModules
      : fallbackNav.railModules;
  const canContractSidebar = !autoLogin && Boolean(currentUser?.is_admin);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingApprovalResult, setPendingApprovalResult] = useState<{
    email: string;
    fullName: string;
    emailSent: boolean;
    emailError?: string;
  } | null>(null);

  // Passo 1 — Perfil
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [jobTitle, setJobTitle] = useState<string>("QA");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Passo 2 — Tema & Contratação de Sidebar (Admin)
  const [themeMode, setThemeMode] = useState<QaUserThemeMode>("light");
  const [accentColor, setAccentColor] = useState<QaUserAccentColor>("purple");
  const [allowedModules, setAllowedModules] = useState<string[] | null>(null);
  const [allowedScreens, setAllowedScreens] = useState<string[] | null>(null);

  // Passo 3 — Conexão Teams individual (sem atrito: padrão "Configurar depois")
  const [teamsChoice, setTeamsChoice] = useState<TeamsChoice>("later");
  const [teamName, setTeamName] = useState("GerenteMax Geral");
  const [channelName, setChannelName] = useState("Cards");
  const [channelLink, setChannelLink] = useState("");
  const [channelEmail, setChannelEmail] = useState("");
  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [smtpFrom, setSmtpFrom] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [payloadMode, setPayloadMode] =
    useState<QaTeamsPayloadMode>("unified");
  const [notifyOnCardCreate, setNotifyOnCardCreate] = useState(true);
  const [notifyOnBugCreate, setNotifyOnBugCreate] = useState(true);

  // Passo 4 — Senha do botão Teams
  const [teamsPassword, setTeamsPassword] = useState("");
  const [confirmTeamsPassword, setConfirmTeamsPassword] = useState("");
  const [showTeamsPassword, setShowTeamsPassword] = useState(false);

  // Evita que o gerenciador de senhas do navegador preencha e-mail/senha do usuário logado
  const [unlockedFields, setUnlockedFields] = useState<Record<string, boolean>>({});

  const unlockField = (field: string, el?: HTMLInputElement | null) => {
    if (el && el.readOnly) {
      el.readOnly = false;
    }
    setUnlockedFields((prev) =>
      prev[field] ? prev : { ...prev, [field]: true }
    );
  };

  useEffect(() => {
    if (open) {
      setStep(1);
      setStepError(null);
      setSubmitting(false);
      setPendingApprovalResult(null);
      setAvatarUrl(null);
      setFullName("");
      setJobTitle("QA");
      setEmail("");
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setThemeMode("light");
      setAccentColor("purple");
      setAllowedModules(null);
      setAllowedScreens(null);
      setTeamsChoice("later");
      setTeamName("GerenteMax Geral");
      setChannelName("Cards");
      setChannelLink("");
      setChannelEmail("");
      setSmtpHost("smtp.gmail.com");
      setSmtpPort(465);
      setSmtpSecure(true);
      setSmtpUser("");
      setSmtpPass("");
      setSmtpFrom("");
      setWebhookUrl("");
      setPayloadMode("unified");
      setNotifyOnCardCreate(true);
      setNotifyOnBugCreate(true);
      setTeamsPassword("");
      setConfirmTeamsPassword("");
      setShowTeamsPassword(false);
      setUnlockedFields({});
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  const activeAccentMeta =
    QA_ACCENT_THEMES.find((t) => t.id === accentColor) ?? QA_ACCENT_THEMES[0];

  const pwdStrength = computePasswordStrength(password);
  const teamsPwdStrength = computePasswordStrength(teamsPassword);

  const validateCurrentStep = (): boolean => {
    setStepError(null);
    if (step === 1) {
      if (fullName.trim().length < 2) {
        setStepError("Informe seu nome completo (mínimo 2 caracteres).");
        return false;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setStepError("Informe um endereço de e-mail válido.");
        return false;
      }
      if (password.length < 6) {
        setStepError("A senha de acesso deve ter pelo menos 6 caracteres.");
        return false;
      }
      if (password !== confirmPassword) {
        setStepError("As senhas de acesso não coincidem.");
        return false;
      }
      return true;
    }

    if (step === 3) {
      if (teamsChoice === "desktop" && !channelLink.trim()) {
        setStepError(
          "Cole o link do seu canal do Microsoft Teams ou escolha 'Configurar depois'."
        );
        return false;
      }
      if (teamsChoice === "email") {
        if (!channelEmail.trim() || !/@[^\s@<>]+\.teams\.ms/i.test(channelEmail)) {
          setStepError(
            "Informe um e-mail de canal válido do Teams terminando em @*.teams.ms."
          );
          return false;
        }
        if (!smtpHost.trim() || !smtpUser.trim() || !smtpPass.trim()) {
          setStepError(
            "Informe Servidor SMTP, Usuário e Senha/App Password para envio automático."
          );
          return false;
        }
      }
      if (teamsChoice === "webhook" && !webhookUrl.trim().startsWith("https://")) {
        setStepError(
          "Informe uma URL HTTPS válida do Webhook do Teams Workflows / Power Automate."
        );
        return false;
      }
      return true;
    }

    if (step === 4) {
      if (teamsPassword.trim().length < 4) {
        setStepError(
          "Crie a senha de segurança do botão Teams (mínimo 4 caracteres)."
        );
        return false;
      }
      if (teamsPassword !== confirmTeamsPassword) {
        setStepError("As senhas do botão Teams não coincidem.");
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : prev));
  };

  const handleBack = () => {
    setStepError(null);
    setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 4) {
      handleNext();
      return;
    }
    if (!validateCurrentStep() || submitting) return;
    setSubmitting(true);
    setStepError(null);

    try {
      const deliveryMode: QaTeamsDeliveryMode =
        teamsChoice === "later" ? "desktop" : teamsChoice;

      const res = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          job_title: jobTitle || "QA",
          email: email.trim().toLowerCase(),
          password,
          avatar_url: avatarUrl,
          theme_mode: themeMode,
          accent_color: accentColor,
          pinned_screens: DEFAULT_PINNED_SCREEN_KEYS,
          ...(canContractSidebar
            ? {
                allowed_modules: allowedModules,
                allowed_screens: allowedScreens,
              }
            : {}),
          teams_enabled: teamsChoice !== "later",
          teams_delivery_mode: deliveryMode,
          teams_team_name: teamName.trim() || "GerenteMax Geral",
          teams_channel_name: channelName.trim() || "Cards",
          teams_channel_link:
            teamsChoice === "desktop" ? channelLink.trim() : "",
          teams_channel_email:
            teamsChoice === "email" ? channelEmail.trim() : "",
          teams_smtp_host: teamsChoice === "email" ? smtpHost.trim() : "",
          teams_smtp_port: teamsChoice === "email" ? smtpPort : 587,
          teams_smtp_secure: teamsChoice === "email" ? smtpSecure : false,
          teams_smtp_user: teamsChoice === "email" ? smtpUser.trim() : "",
          teams_smtp_pass: teamsChoice === "email" ? smtpPass.trim() : "",
          teams_smtp_from: teamsChoice === "email" ? smtpFrom.trim() : "",
          teams_webhook_url:
            teamsChoice === "webhook" ? webhookUrl.trim() : "",
          teams_payload_mode: payloadMode,
          teams_notify_on_card_create: notifyOnCardCreate,
          teams_notify_on_bug_create: notifyOnBugCreate,
          teams_security_password: teamsPassword.trim(),
          auto_login: autoLogin,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        pending_approval?: boolean;
        email_sent?: boolean;
        email_error?: string;
        user?: QaUserPublic;
        error?: string;
      };

      if (!res.ok || !data?.ok || !data.user) {
        throw new Error(data?.error || "Não foi possível concluir o cadastro.");
      }

      const pendingApproval = Boolean(data.pending_approval);
      if (pendingApproval) {
        const cleanEmail = data.user.email;
        setPendingApprovalResult({
          email: cleanEmail,
          fullName: data.user.full_name,
          emailSent: Boolean(data.email_sent),
          emailError: data.email_error,
        });
        onSuccess({
          user: data.user,
          pendingApproval: true,
          credentials: { email: cleanEmail, password },
        });
        return;
      }

      notify(`Usuário ${data.user.full_name} cadastrado com sucesso!`);
      onSuccess({ user: data.user, pendingApproval: false });
      onClose();
    } catch (err) {
      setStepError(
        err instanceof Error ? err.message : "Erro ao cadastrar usuário."
      );
    } finally {
      setSubmitting(false);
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
              !e.metaKey &&
              !submitting
            ) {
              onClose();
            }
            backdropMouseDownRef.current = false;
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 backdrop-blur-xs sm:p-5"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wizard-register-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            {/* Header + Stepper */}
            <div className="border-b bg-[var(--gmax-bg)]/50 px-4 py-3.5 sm:px-7 sm:py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm sm:h-11 sm:w-11"
                    style={{
                      background: `linear-gradient(135deg, ${activeAccentMeta.color}, #06b6d4)`,
                    }}
                  >
                    {pendingApprovalResult ? (
                      <Mail className="h-5 w-5" />
                    ) : (
                      <UserPlus className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <h2
                      id="wizard-register-title"
                      className="text-base font-extrabold text-[var(--gmax-text)] sm:text-lg"
                    >
                      {pendingApprovalResult
                        ? "Solicitação enviada"
                        : autoLogin
                        ? "Criar conta"
                        : "Novo usuário"}
                    </h2>
                    <p className="text-xs text-[var(--gmax-text-muted)]">
                      {pendingApprovalResult
                        ? "Aguardando aprovação do administrador."
                        : "Preencha os dados para concluir o cadastro."}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  aria-label="Fechar cadastro"
                  className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Stepper visual */}
              {!pendingApprovalResult && (
                <>
                  <div className="mt-3.5 grid grid-cols-4 gap-1.5 sm:mt-4 sm:gap-2">
                    {STEPS.map((s) => {
                      const done = step > s.id;
                      const active = step === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-current={active ? "step" : undefined}
                          onClick={() => {
                            if (s.id < step) {
                              setStepError(null);
                              setStep(s.id as 1 | 2 | 3 | 4);
                            }
                          }}
                          disabled={s.id > step}
                          className={cn(
                            "flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-center transition-colors sm:flex-row sm:justify-start sm:gap-2 sm:px-2.5 sm:text-left",
                            active
                              ? "border-[var(--gmax-blue)] bg-[var(--gmax-surface)] shadow-xs"
                              : done
                              ? "border-emerald-300/70 bg-emerald-50/70 dark:border-emerald-800/60 dark:bg-emerald-950/30"
                              : "border-transparent bg-[var(--gmax-surface-muted)]/60 opacity-65"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold",
                              active
                                ? "bg-[var(--gmax-blue)] text-white"
                                : done
                                ? "bg-emerald-500 text-white"
                                : "bg-[var(--gmax-border)] text-[var(--gmax-text-muted)]"
                            )}
                          >
                            {done ? <Check className="h-3.5 w-3.5" /> : s.id}
                          </span>
                          <div className="min-w-0 max-w-full">
                            <div className="truncate text-[10.5px] font-bold text-[var(--gmax-text)] sm:text-[11.5px]">
                              <span className="hidden sm:inline">{s.label}</span>
                              <span className="sm:hidden">{s.short}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--gmax-surface-muted)]">
                    <motion.div
                      initial={false}
                      animate={{ width: `${(step / STEPS.length) * 100}%` }}
                      transition={{ duration: 0.24, ease: "easeOut" }}
                      className="h-full rounded-full bg-[var(--gmax-blue)]"
                    />
                  </div>
                </>
              )}
            </div>

            {pendingApprovalResult ? (
              <div className="flex flex-col items-center justify-center p-6 text-center sm:p-10">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-[var(--gmax-text)]">
                  Cadastro aguardando aprovação
                </h3>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-[var(--gmax-text-muted)] sm:text-sm">
                  {pendingApprovalResult.emailSent ? (
                    <>
                      Um e-mail de aprovação foi enviado para{" "}
                      <strong className="text-[var(--gmax-text)]">
                        qualitymax010@gmail.com
                      </strong>
                      . Seus dados já foram preenchidos nos campos de login e,
                      assim que sua solicitação for aprovada,{" "}
                      <strong className="text-[var(--gmax-text)]">
                        {pendingApprovalResult.email}
                      </strong>{" "}
                      receberá um e-mail confirmando a liberação do acesso.
                    </>
                  ) : (
                    <>
                      Sua conta foi registrada como pendente para{" "}
                      <strong className="text-[var(--gmax-text)]">
                        {pendingApprovalResult.email}
                      </strong>
                      , mas houve falha no envio do e-mail automático (
                      {pendingApprovalResult.emailError || "SMTP"}). Solicite ao
                      administrador a aprovação em <strong>Users</strong>.
                    </>
                  )}
                </p>

                <button
                  type="button"
                  onClick={onClose}
                  className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[var(--gmax-blue)] px-6 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)]"
                >
                  {autoLogin ? "Ir para o login" : "Entendi"}
                </button>
              </div>
            ) : (
            /* Body: Left Step Content + Right Live Profile Card */
            <form
              onSubmit={(e) => void handleSubmit(e)}
              autoComplete="off"
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
                {/* Main form column */}
                <div className="qa-scroll overflow-y-auto p-4 sm:p-6 lg:col-span-8 lg:p-7">
                  <AnimatePresence mode="wait">
                    {step === 1 && (
                      <motion.div
                        key="step-1"
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -10 }}
                        transition={{ duration: 0.14 }}
                        className="space-y-5"
                      >
                        <div className="rounded-2xl border bg-[var(--gmax-bg)]/50 p-4">
                          <AvatarUploader
                            value={avatarUrl}
                            name={fullName}
                            accentColor={activeAccentMeta.color}
                            onChange={setAvatarUrl}
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="reg-fullname"
                              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]"
                            >
                              <User className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                              <span>Nome completo *</span>
                            </label>
                            <input
                              id="reg-fullname"
                              type="text"
                              name="qa_register_fullname"
                              autoComplete="off"
                              data-lpignore="true"
                              data-1p-ignore="true"
                              data-bwignore="true"
                              data-form-type="other"
                              value={fullName}
                              onChange={(e) => {
                                setFullName(e.target.value);
                                if (stepError) setStepError(null);
                              }}
                              placeholder="Ex: Mariana Costa"
                              className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                              <Briefcase className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                              <span>Cargo</span>
                            </label>
                            <CustomSelect
                              value={jobTitle}
                              onChange={setJobTitle}
                              options={ROLE_SELECT_OPTIONS}
                              placeholder="Selecione..."
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="reg-email"
                            className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]"
                          >
                            <Mail className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                            <span>E-mail *</span>
                          </label>
                          <input
                            id="reg-email"
                            type="text"
                            inputMode="email"
                            name="qa_register_contact_address"
                            autoComplete="off"
                            readOnly={!unlockedFields.email}
                            onPointerDown={(e) => unlockField("email", e.currentTarget)}
                            onFocus={(e) => unlockField("email", e.currentTarget)}
                            data-lpignore="true"
                            data-1p-ignore="true"
                            data-bwignore="true"
                            data-form-type="other"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (stepError) setStepError(null);
                            }}
                            placeholder="nome@empresa.com"
                            className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="reg-password"
                              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]"
                            >
                              <Lock className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                              <span>Senha *</span>
                            </label>
                            <div className="relative">
                              <input
                                id="reg-password"
                                type={showPassword ? "text" : "password"}
                                name="qa_register_access_secret"
                                autoComplete="new-password"
                                readOnly={!unlockedFields.password}
                                onPointerDown={(e) =>
                                  unlockField("password", e.currentTarget)
                                }
                                onFocus={(e) =>
                                  unlockField("password", e.currentTarget)
                                }
                                data-lpignore="true"
                                data-1p-ignore="true"
                                data-bwignore="true"
                                data-form-type="other"
                                value={password}
                                onChange={(e) => {
                                  setPassword(e.target.value);
                                  if (stepError) setStepError(null);
                                }}
                                placeholder="Mínimo 6 caracteres"
                                className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] py-2 pr-10 pl-3.5 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                                className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                              >
                                {showPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                            {pwdStrength.score > 0 && (
                              <div className="mt-1.5 flex items-center gap-2">
                                <div className="grid flex-1 grid-cols-4 gap-1">
                                  {[1, 2, 3, 4].map((lvl) => (
                                    <div
                                      key={lvl}
                                      className={cn(
                                        "h-1.5 rounded-full transition-colors",
                                        pwdStrength.score >= lvl
                                          ? pwdStrength.barClass
                                          : "bg-[var(--gmax-border)]"
                                      )}
                                    />
                                  ))}
                                </div>
                                <span className="text-[10.5px] font-bold text-[var(--gmax-text-muted)]">
                                  {pwdStrength.label}
                                </span>
                              </div>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor="reg-password-confirm"
                              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                              <span>Confirmar senha *</span>
                            </label>
                            <input
                              id="reg-password-confirm"
                              type={showPassword ? "text" : "password"}
                              name="qa_register_access_secret_confirm"
                              autoComplete="new-password"
                              readOnly={!unlockedFields.confirmPassword}
                              onPointerDown={(e) =>
                                unlockField("confirmPassword", e.currentTarget)
                              }
                              onFocus={(e) =>
                                unlockField("confirmPassword", e.currentTarget)
                              }
                              data-lpignore="true"
                              data-1p-ignore="true"
                              data-bwignore="true"
                              data-form-type="other"
                              value={confirmPassword}
                              onChange={(e) => {
                                setConfirmPassword(e.target.value);
                                if (stepError) setStepError(null);
                              }}
                              placeholder="Repita a senha"
                              className={cn(
                                "min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none",
                                confirmPassword.length > 0 &&
                                  (password === confirmPassword
                                    ? "border-emerald-400 dark:border-emerald-700"
                                    : "border-rose-400 dark:border-rose-700")
                              )}
                            />
                            {confirmPassword.length > 0 && (
                              <p
                                className={cn(
                                  "mt-1 text-[11px] font-semibold",
                                  password === confirmPassword
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                                )}
                              >
                                {password === confirmPassword
                                  ? "Senhas conferem"
                                  : "As senhas não coincidem"}
                              </p>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {step === 2 && (
                      <motion.div
                        key="step-2"
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -10 }}
                        transition={{ duration: 0.14 }}
                        className="space-y-5"
                      >
                        <div>
                          <label className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-[var(--gmax-text)]">
                            <Sun className="h-3.5 w-3.5 text-amber-500" />
                            <span>Tema</span>
                          </label>
                          <div className="grid grid-cols-2 gap-3">
                            {(
                              [
                                {
                                  id: "light" as const,
                                  label: "Claro",
                                  desc: "Fundo claro",
                                  icon: Sun,
                                  previewBg: "bg-slate-100 border-slate-200",
                                  previewCard: "bg-white border-slate-200",
                                },
                                {
                                  id: "dark" as const,
                                  label: "Escuro",
                                  desc: "Fundo escuro",
                                  icon: Moon,
                                  previewBg: "bg-slate-900 border-slate-700",
                                  previewCard: "bg-slate-800 border-slate-700",
                                },
                              ] as const
                            ).map((item) => {
                              const Icon = item.icon;
                              const selected = themeMode === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setThemeMode(item.id)}
                                  className={cn(
                                    "rounded-2xl border p-3.5 text-left transition-all",
                                    selected
                                      ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] ring-1 ring-[var(--gmax-blue)]"
                                      : "bg-[var(--gmax-bg)]/60 hover:border-[var(--gmax-blue)]/40"
                                  )}
                                >
                                  <div
                                    className={cn(
                                      "mb-2.5 flex h-12 items-center gap-2 rounded-xl border p-2",
                                      item.previewBg
                                    )}
                                  >
                                    <div
                                      className="h-7 w-3 rounded-md"
                                      style={{
                                        backgroundColor: activeAccentMeta.color,
                                      }}
                                    />
                                    <div
                                      className={cn(
                                        "h-7 flex-1 rounded-md border",
                                        item.previewCard
                                      )}
                                    />
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--gmax-text)]">
                                      <Icon className="h-3.5 w-3.5" />
                                      <span>{item.label}</span>
                                    </span>
                                    {selected && (
                                      <CheckCircle2 className="h-4 w-4 text-[var(--gmax-blue)]" />
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-[var(--gmax-text-muted)]">
                                    {item.desc}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <label className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-[var(--gmax-text)]">
                            <Palette className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                            <span>Cor</span>
                          </label>
                          <div className="grid grid-cols-2 gap-2.5">
                            {QA_ACCENT_THEMES.map((theme) => {
                              const selected = accentColor === theme.id;
                              return (
                                <button
                                  key={theme.id}
                                  type="button"
                                  onClick={() => setAccentColor(theme.id)}
                                  className={cn(
                                    "flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all",
                                    selected
                                      ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)]"
                                      : "bg-[var(--gmax-bg)]/50 hover:border-[var(--gmax-blue)]/40"
                                  )}
                                >
                                  <span
                                    className="h-5 w-5 shrink-0 rounded-full ring-2 ring-white shadow-xs dark:ring-slate-900"
                                    style={{ backgroundColor: theme.color }}
                                  />
                                  <span className="min-w-0 truncate text-xs font-bold text-[var(--gmax-text)]">
                                    {theme.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {canContractSidebar && (
                          <div className="rounded-2xl border bg-[var(--gmax-bg)]/45 p-4">
                            <UserSidebarAccessSelector
                              railModules={catalogRailModules}
                              allowedModules={allowedModules}
                              allowedScreens={allowedScreens}
                              onChange={({
                                allowedModules: nextMod,
                                allowedScreens: nextScr,
                              }) => {
                                setAllowedModules(nextMod);
                                setAllowedScreens(nextScr);
                              }}
                              maxHeightClass="max-h-56"
                            />
                          </div>
                        )}
                      </motion.div>
                    )}

                    {step === 3 && (
                      <motion.div
                        key="step-3"
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -10 }}
                        transition={{ duration: 0.14 }}
                        className="space-y-4"
                      >
                        <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-3.5 text-xs text-indigo-950 dark:border-indigo-800/60 dark:bg-indigo-950/35 dark:text-indigo-100">
                          <div className="flex items-center gap-1.5 font-extrabold">
                            <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />
                            <span>Conexão Microsoft Teams</span>
                          </div>
                          <p className="mt-1 text-[11.5px] opacity-90">
                            Configure sua conexão individual com o Microsoft Teams.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {(
                            [
                              {
                                id: "desktop" as const,
                                title: "Teams Desktop",
                                desc: "Link direto do canal",
                                icon: Monitor,
                              },
                              {
                                id: "email" as const,
                                title: "E-mail do canal",
                                desc: "Envio automático via SMTP",
                                icon: Mail,
                              },
                              {
                                id: "webhook" as const,
                                title: "Webhook",
                                desc: "Power Automate / Workflows",
                                icon: Webhook,
                              },
                              {
                                id: "later" as const,
                                title: "Configurar depois",
                                desc: "Definir mais tarde",
                                icon: Sparkles,
                              },
                            ] as const
                          ).map((opt) => {
                            const Icon = opt.icon;
                            const active = teamsChoice === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setTeamsChoice(opt.id)}
                                className={cn(
                                  "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all",
                                  active
                                    ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] ring-1 ring-[var(--gmax-blue)]"
                                    : "bg-[var(--gmax-bg)]/50 hover:border-[var(--gmax-blue)]/40"
                                )}
                              >
                                <div
                                  className={cn(
                                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                                    active
                                      ? "bg-[var(--gmax-blue)] text-white"
                                      : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)]"
                                  )}
                                >
                                  <Icon className="h-4.5 w-4.5" />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-[var(--gmax-text)]">
                                    {opt.title}
                                  </div>
                                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--gmax-text-muted)]">
                                    {opt.desc}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {teamsChoice !== "later" && (
                          <div className="space-y-3 rounded-2xl border bg-[var(--gmax-bg)]/50 p-4">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                                  Equipe
                                </label>
                                <input
                                  type="text"
                                  value={teamName}
                                  onChange={(e) => setTeamName(e.target.value)}
                                  className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                                  Canal
                                </label>
                                <input
                                  type="text"
                                  value={channelName}
                                  onChange={(e) => setChannelName(e.target.value)}
                                  className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                />
                              </div>
                            </div>

                            {teamsChoice === "desktop" && (
                              <div>
                                <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                                  <Link2 className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                                  <span>Link do canal *</span>
                                </label>
                                <input
                                  type="url"
                                  value={channelLink}
                                  onChange={(e) => setChannelLink(e.target.value)}
                                  placeholder="https://teams.microsoft.com/l/channel/..."
                                  className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                />
                              </div>
                            )}

                            {teamsChoice === "email" && (
                              <div className="space-y-3">
                                <div>
                                  <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                                    E-mail do canal *
                                  </label>
                                  <input
                                    type="text"
                                    value={channelEmail}
                                    onChange={(e) =>
                                      setChannelEmail(e.target.value)
                                    }
                                    placeholder="xxxxxxxx.gerentemax.onmicrosoft.com@br.teams.ms"
                                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                  />
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                                    Predefinições SMTP:
                                  </span>
                                  {SMTP_PRESETS.map((p) => (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() => {
                                        setSmtpHost(p.host);
                                        setSmtpPort(p.port);
                                        setSmtpSecure(p.secure);
                                      }}
                                      className="rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--gmax-blue)]"
                                    >
                                      {p.label}
                                    </button>
                                  ))}
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                  <div className="sm:col-span-2">
                                    <label className="mb-1 block text-[11px] font-bold">
                                      Servidor SMTP *
                                    </label>
                                    <input
                                      type="text"
                                      value={smtpHost}
                                      onChange={(e) => setSmtpHost(e.target.value)}
                                      className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold">
                                      Porta
                                    </label>
                                    <input
                                      type="number"
                                      value={smtpPort}
                                      onChange={(e) =>
                                        setSmtpPort(Number(e.target.value) || 587)
                                      }
                                      className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold">
                                      Usuário SMTP *
                                    </label>
                                    <input
                                      type="text"
                                      name="qa_register_smtp_account"
                                      autoComplete="off"
                                      readOnly={!unlockedFields.smtpUser}
                                      onPointerDown={(e) =>
                                        unlockField("smtpUser", e.currentTarget)
                                      }
                                      onFocus={(e) =>
                                        unlockField("smtpUser", e.currentTarget)
                                      }
                                      data-lpignore="true"
                                      data-1p-ignore="true"
                                      data-bwignore="true"
                                      data-form-type="other"
                                      value={smtpUser}
                                      onChange={(e) => setSmtpUser(e.target.value)}
                                      placeholder="seuemail@gmail.com"
                                      className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold">
                                      Senha SMTP *
                                    </label>
                                    <input
                                      type="password"
                                      name="qa_register_smtp_secret"
                                      autoComplete="new-password"
                                      readOnly={!unlockedFields.smtpPass}
                                      onPointerDown={(e) =>
                                        unlockField("smtpPass", e.currentTarget)
                                      }
                                      onFocus={(e) =>
                                        unlockField("smtpPass", e.currentTarget)
                                      }
                                      data-lpignore="true"
                                      data-1p-ignore="true"
                                      data-bwignore="true"
                                      data-form-type="other"
                                      value={smtpPass}
                                      onChange={(e) => setSmtpPass(e.target.value)}
                                      placeholder="Senha de aplicativo"
                                      className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                    />
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label className="inline-flex items-center gap-2 text-xs font-medium">
                                    <input
                                      type="checkbox"
                                      checked={smtpSecure}
                                      onChange={(e) =>
                                        setSmtpSecure(e.target.checked)
                                      }
                                      className="h-4 w-4 rounded accent-[var(--gmax-blue)]"
                                    />
                                    <span>Usar SSL/TLS direto (porta 465)</span>
                                  </label>
                                  <input
                                    type="text"
                                    value={smtpFrom}
                                    onChange={(e) => setSmtpFrom(e.target.value)}
                                    placeholder="Remetente opcional (From)"
                                    className="min-h-[34px] flex-1 rounded-xl border bg-[var(--gmax-surface)] px-3 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                  />
                                </div>
                              </div>
                            )}

                            {teamsChoice === "webhook" && (
                              <div className="space-y-3">
                                <div>
                                  <label className="mb-1 block text-xs font-bold text-[var(--gmax-text)]">
                                    URL do Webhook *
                                  </label>
                                  <input
                                    type="url"
                                    value={webhookUrl}
                                    onChange={(e) => setWebhookUrl(e.target.value)}
                                    placeholder="https://prod-xx.brazilsouth.logic.azure.com/..."
                                    className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                                  />
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {(
                                    [
                                      { id: "unified", label: "Unificado" },
                                      { id: "power_automate", label: "Power Automate" },
                                      { id: "adaptive_card", label: "Adaptive Card" },
                                    ] as const
                                  ).map((m) => (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => setPayloadMode(m.id)}
                                      className={cn(
                                        "rounded-lg border px-2.5 py-1 text-xs font-semibold",
                                        payloadMode === m.id
                                          ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                                          : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)]"
                                      )}
                                    >
                                      {m.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div className="flex flex-wrap gap-4 border-t pt-3 text-xs">
                              <label className="inline-flex items-center gap-2 font-medium">
                                <input
                                  type="checkbox"
                                  checked={notifyOnCardCreate}
                                  onChange={(e) =>
                                    setNotifyOnCardCreate(e.target.checked)
                                  }
                                  className="h-4 w-4 rounded accent-[var(--gmax-blue)]"
                                />
                                <BellRing className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                                <span>Notificar ao criar card</span>
                              </label>
                              <label className="inline-flex items-center gap-2 font-medium">
                                <input
                                  type="checkbox"
                                  checked={notifyOnBugCreate}
                                  onChange={(e) =>
                                    setNotifyOnBugCreate(e.target.checked)
                                  }
                                  className="h-4 w-4 rounded accent-[var(--gmax-blue)]"
                                />
                                <span>Notificar ao lançar bug</span>
                              </label>
                            </div>
                          </div>
                        )}
                      </motion.div>
                    )}

                    {step === 4 && (
                      <motion.div
                        key="step-4"
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -10 }}
                        transition={{ duration: 0.14 }}
                        className="space-y-5"
                      >
                        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-100">
                          <div className="flex items-center gap-2 font-extrabold">
                            <KeyRound className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                            <span>Senha do botão Teams</span>
                          </div>
                          <p className="mt-1 text-[11.5px] opacity-90">
                            {teamsChoice === "later"
                              ? "Esta senha (PIN) ficará salva para proteger sua configuração individual do Teams quando você decidir ativá-la nos Boards."
                              : "Solicitada ao abrir sua configuração do Teams nos Boards."}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="reg-teams-password"
                              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]"
                            >
                              <KeyRound className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                              <span>Senha do Teams *</span>
                            </label>
                            <div className="relative">
                              <input
                                id="reg-teams-password"
                                type={showTeamsPassword ? "text" : "password"}
                                name="qa_register_teams_pin"
                                autoComplete="new-password"
                                readOnly={!unlockedFields.teamsPassword}
                                onPointerDown={(e) =>
                                  unlockField("teamsPassword", e.currentTarget)
                                }
                                onFocus={(e) =>
                                  unlockField("teamsPassword", e.currentTarget)
                                }
                                data-lpignore="true"
                                data-1p-ignore="true"
                                data-bwignore="true"
                                data-form-type="other"
                                value={teamsPassword}
                                onChange={(e) => {
                                  setTeamsPassword(e.target.value);
                                  if (stepError) setStepError(null);
                                }}
                                placeholder="Mínimo 4 caracteres"
                                className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] py-2 pr-10 pl-3.5 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                              />
                              <button
                                type="button"
                                aria-label={
                                  showTeamsPassword
                                    ? "Ocultar senha do Teams"
                                    : "Mostrar senha do Teams"
                                }
                                onClick={() =>
                                  setShowTeamsPassword((v) => !v)
                                }
                                className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                              >
                                {showTeamsPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                            {teamsPwdStrength.score > 0 && (
                              <div className="mt-1.5 flex items-center gap-2">
                                <div className="grid flex-1 grid-cols-4 gap-1">
                                  {[1, 2, 3, 4].map((lvl) => (
                                    <div
                                      key={lvl}
                                      className={cn(
                                        "h-1.5 rounded-full transition-colors",
                                        teamsPwdStrength.score >= lvl
                                          ? teamsPwdStrength.barClass
                                          : "bg-[var(--gmax-border)]"
                                      )}
                                    />
                                  ))}
                                </div>
                                <span className="text-[10.5px] font-bold text-[var(--gmax-text-muted)]">
                                  {teamsPwdStrength.label}
                                </span>
                              </div>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor="reg-teams-password-confirm"
                              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                              <span>Confirmar senha *</span>
                            </label>
                            <input
                              id="reg-teams-password-confirm"
                              type={showTeamsPassword ? "text" : "password"}
                              name="qa_register_teams_pin_confirm"
                              autoComplete="new-password"
                              readOnly={!unlockedFields.confirmTeamsPassword}
                              onPointerDown={(e) =>
                                unlockField("confirmTeamsPassword", e.currentTarget)
                              }
                              onFocus={(e) =>
                                unlockField("confirmTeamsPassword", e.currentTarget)
                              }
                              data-lpignore="true"
                              data-1p-ignore="true"
                              data-bwignore="true"
                              data-form-type="other"
                              value={confirmTeamsPassword}
                              onChange={(e) => {
                                setConfirmTeamsPassword(e.target.value);
                                if (stepError) setStepError(null);
                              }}
                              placeholder="Repita a senha"
                              className={cn(
                                "min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none",
                                confirmTeamsPassword.length > 0 &&
                                  (teamsPassword === confirmTeamsPassword
                                    ? "border-emerald-400 dark:border-emerald-700"
                                    : "border-rose-400 dark:border-rose-700")
                              )}
                            />
                            {confirmTeamsPassword.length > 0 && (
                              <p
                                className={cn(
                                  "mt-1 text-[11px] font-semibold",
                                  teamsPassword === confirmTeamsPassword
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                                )}
                              >
                                {teamsPassword === confirmTeamsPassword
                                  ? "Senhas conferem"
                                  : "As senhas do Teams não coincidem"}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="rounded-2xl border bg-[var(--gmax-bg)]/50 p-4">
                          <div className="mb-2.5 text-xs font-extrabold text-[var(--gmax-text)] uppercase tracking-wide">
                            Resumo do Cadastro
                          </div>
                          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                            <div className="min-w-0 break-words">
                              <span className="text-[var(--gmax-text-muted)]">
                                Nome:{" "}
                              </span>
                              <span className="font-bold text-[var(--gmax-text)]">
                                {fullName || "—"}
                              </span>
                            </div>
                            <div className="min-w-0 break-all">
                              <span className="text-[var(--gmax-text-muted)]">
                                E-mail:{" "}
                              </span>
                              <span className="font-bold text-[var(--gmax-text)]">
                                {email || "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[var(--gmax-text-muted)]">
                                Tema &amp; Cor:{" "}
                              </span>
                              <span className="font-bold text-[var(--gmax-text)]">
                                {themeMode === "dark" ? "Escuro" : "Claro"} •{" "}
                                {activeAccentMeta.label}
                              </span>
                            </div>
                            {canContractSidebar && (
                              <div>
                                <span className="text-[var(--gmax-text-muted)]">
                                  Sidebar contratada:{" "}
                                </span>
                                <span className="font-bold text-[var(--gmax-text)]">
                                  {allowedModules === null &&
                                  allowedScreens === null
                                    ? "Acesso completo"
                                    : `${allowedModules?.length ?? 0} módulo(s) • ${allowedScreens?.length ?? 0} tela(s)`}
                                </span>
                              </div>
                            )}
                            <div className="min-w-0 break-all sm:col-span-2">
                              <span className="text-[var(--gmax-text-muted)]">
                                Teams pessoal:{" "}
                              </span>
                              <span className="font-bold text-[var(--gmax-text)]">
                                {teamsChoice === "later"
                                  ? "Configurar depois no botão Teams"
                                  : teamsChoice === "email"
                                  ? `E-mail do canal (${channelEmail})`
                                  : teamsChoice === "webhook"
                                  ? `Webhook (${channelName})`
                                  : `Teams Desktop (${channelName})`}
                              </span>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {stepError && (
                    <div
                      role="alert"
                      className="mt-4 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{stepError}</span>
                    </div>
                  )}
                </div>

                {/* Live Preview Card on Desktop */}
                <div className="hidden border-l bg-[var(--gmax-bg)]/45 p-6 lg:col-span-4 lg:flex lg:flex-col lg:justify-between">
                  <div className="space-y-4">
                    <div className="text-[11px] font-extrabold tracking-wider text-[var(--gmax-text-muted)] uppercase">
                      Prévia do Cartão do Usuário
                    </div>

                    <div
                      className={cn(
                        "overflow-hidden rounded-2xl border p-4 shadow-md transition-colors",
                        themeMode === "dark"
                          ? "border-slate-700 bg-[#1b1e27] text-slate-100"
                          : "border-slate-200 bg-white text-slate-900"
                      )}
                    >
                      <div
                        className="mb-3 h-1.5 w-full rounded-full"
                        style={{ backgroundColor: activeAccentMeta.color }}
                      />
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-sm font-extrabold text-white"
                          style={{
                            background: avatarUrl
                              ? "#1e293b"
                              : `linear-gradient(135deg, ${activeAccentMeta.color}, #06b6d4)`,
                          }}
                        >
                          {avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={avatarUrl}
                              alt="Avatar"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            getInitials(fullName)
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-extrabold">
                            {fullName.trim() || "Novo Usuário QA"}
                          </div>
                          <div className="truncate text-xs opacity-75">
                            {jobTitle || "QA"}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2 border-t border-current/10 pt-3 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="opacity-70">Tema:</span>
                          <span className="font-bold">
                            {themeMode === "dark" ? "Escuro" : "Claro"} •{" "}
                            {activeAccentMeta.label}
                          </span>
                        </div>
                        {canContractSidebar && (
                          <div className="flex items-center justify-between">
                            <span className="opacity-70">Sidebar:</span>
                            <span className="font-bold">
                              {allowedModules === null &&
                              allowedScreens === null
                                ? "Acesso completo"
                                : `${allowedModules?.length ?? 0} mód. • ${allowedScreens?.length ?? 0} tela(s)`}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="opacity-70">Azure DevOps:</span>
                          <span className="font-bold text-emerald-500">
                            Compartilhado
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="opacity-70">Teams:</span>
                          <span className="font-bold">
                            {teamsChoice === "later"
                              ? "Depois"
                              : teamsChoice === "email"
                              ? "SMTP Canal"
                              : teamsChoice === "webhook"
                              ? "Webhook"
                              : "Desktop"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-dashed bg-[var(--gmax-surface)]/70 p-3 text-[11px] leading-relaxed text-[var(--gmax-text-muted)]">
                    {canContractSidebar
                      ? `Passo ${step} de 4 — Tema, módulos contratados e Teams ficam salvos na conta do usuário.`
                      : `Passo ${step} de 4 — Suas preferências visuais e conexão Teams ficam salvos na sua conta individual.`}
                  </div>
                </div>
              </div>

              {/* Footer buttons */}
              <div className="flex items-center justify-between gap-3 border-t bg-[var(--gmax-bg)]/60 px-4 py-3.5 sm:px-7 sm:py-4">
                <div>
                  {step > 1 ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleBack}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-4 py-2 text-xs font-bold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Voltar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={onClose}
                      className="min-h-[40px] rounded-xl border bg-[var(--gmax-surface)] px-4 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                    >
                      Cancelar
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {step < 4 ? (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)]"
                    >
                      <span>Próximo passo</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      <span>
                        {submitting
                          ? "Salvando..."
                          : autoLogin
                          ? "Criar conta"
                          : "Cadastrar"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
