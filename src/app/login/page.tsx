"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  MessageSquareShare,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
} from "lucide-react";
import { QualityMaxWordmark } from "@/components/brand/QualityMaxLogo";
import { UserRegistrationWizard } from "@/components/users/UserRegistrationWizard";
import { useQa } from "@/context/QaContext";
import { cn } from "@/lib/utils";

export default function LoginPage() {
  const router = useRouter();
  const {
    currentUser,
    authLoading,
    loginUser,
    refreshCurrentUser,
    refreshAll,
    darkMode,
    toggleDarkMode,
  } = useQa();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && currentUser) {
      router.replace("/");
    }
  }, [authLoading, currentUser, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await loginUser(email.trim().toLowerCase(), password, rememberMe);
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "E-mail ou senha incorretos."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegistered = async (result: {
    pendingApproval: boolean;
    credentials?: { email: string; password: string };
  }) => {
    if (result.pendingApproval) {
      if (result.credentials) {
        setEmail(result.credentials.email);
        setPassword(result.credentials.password);
        setError(null);
        setPendingNotice(
          "Solicitação enviada! Seus dados já foram preenchidos abaixo. Assim que receber o e-mail de aprovação, clique em Entrar."
        );
      }
      return;
    }
    await refreshCurrentUser();
    await refreshAll();
    router.replace("/");
  };

  return (
    <div className="qa-scroll relative h-screen w-screen overflow-x-hidden overflow-y-auto bg-gradient-to-br from-[#ece9fc] via-[#f4f7fe] to-[#e2eefb] dark:from-[#070914] dark:via-[#0d1124] dark:to-[#120e28]">
      <button
        type="button"
        onClick={toggleDarkMode}
        aria-label={darkMode ? "Ativar tema claro" : "Ativar tema escuro"}
        title={darkMode ? "Ativar tema claro" : "Ativar tema escuro"}
        className="fixed top-4 right-4 z-30 flex h-10 w-10 items-center justify-center rounded-xl border border-white/60 bg-white/70 text-[var(--gmax-text)] shadow-sm backdrop-blur-md transition-colors hover:bg-white/90 dark:border-white/15 dark:bg-[#131726]/75 dark:hover:bg-[#1b2033]"
      >
        {darkMode ? (
          <Sun className="h-4 w-4 text-amber-400" />
        ) : (
          <Moon className="h-4 w-4 text-[var(--gmax-blue)]" />
        )}
      </button>

      {/* Fundo Aurora Liquid Glass (orbes luminosos + reflexo vítreo suave) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="qa-aurora-orb absolute -top-32 -left-24 h-[460px] w-[460px] rounded-full bg-[#6d56f1]/30 blur-3xl dark:bg-[#7c66ff]/30" />
        <div className="qa-aurora-orb-slow absolute top-[18%] -right-28 h-[520px] w-[520px] rounded-full bg-[#38bdf8]/25 blur-3xl dark:bg-[#0ea5e9]/22" />
        <div className="qa-aurora-orb absolute -bottom-36 left-[18%] h-[440px] w-[440px] rounded-full bg-[#c084fc]/24 blur-3xl dark:bg-[#a855f7]/22" />
        <div className="qa-aurora-orb-slow absolute right-[24%] -bottom-24 h-[340px] w-[340px] rounded-full bg-[#4c38ab]/20 blur-3xl dark:bg-[#4c38ab]/28" />

        {/* Textura sutil de grade luminosa */}
        <div
          className="absolute inset-0 opacity-35 dark:opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(color-mix(in oklab, var(--gmax-blue) 28%, transparent) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />
      </div>

      <div className="relative z-10 flex min-h-full w-full items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="relative grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-[30px] border border-white/75 bg-white/72 shadow-[0_28px_80px_-20px_rgba(38,30,96,0.28)] backdrop-blur-2xl lg:grid-cols-12 dark:border-white/15 dark:bg-[#131726]/74 dark:shadow-[0_32px_90px_-18px_rgba(0,0,0,0.72)]"
        >
          {/* Reflexo especular superior estilo Liquid Glass */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 z-20 h-px bg-gradient-to-r from-transparent via-white/95 to-transparent dark:via-white/30"
          />

          {/* Painel esquerdo de apresentação em vidro translúcido */}
          <div
            className="relative hidden flex-col justify-between overflow-hidden p-10 text-white lg:col-span-6 lg:flex"
            style={{
              background:
                "linear-gradient(148deg, color-mix(in oklab, var(--gmax-rail-bg) 94%, #0f172a) 0%, #37278c 48%, #0c6b8a 100%)",
            }}
          >
            {/* Orbes e brilho diagonal interno */}
            <div className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-white/14 blur-2xl" />
            <div className="pointer-events-none absolute top-1/2 -left-20 h-56 w-56 rounded-full bg-violet-400/20 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-20 right-4 h-64 w-64 rounded-full bg-cyan-300/22 blur-2xl" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/12 via-transparent to-black/15" />

            <div className="relative">
              <div className="inline-flex rounded-2xl border border-white/50 bg-white/95 px-3.5 py-2 shadow-lg">
                <QualityMaxWordmark size="sm" forceTheme="light" />
              </div>

              <h1 className="mt-7 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
                QualityMax — Plataforma de QA
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-white/85">
                Central de qualidade do ERP GerenteMax.
              </p>
            </div>

            <div className="relative mt-8 space-y-2.5">
              {[
                {
                  icon: BarChart3,
                  title: "Dashboard QA",
                  desc: "Demandas para testar, testadas, prazos críticos e produtividade.",
                },
                {
                  icon: ShieldCheck,
                  title: "Azure DevOps",
                  desc: "Board sincronizado em tempo real para toda a equipe.",
                },
                {
                  icon: MessageSquare,
                  title: "Chat com Áudio nos Cards",
                  desc: "Converse por texto ou mensagem de voz direto nos cards Web e Mobile.",
                },
                {
                  icon: MessageSquareShare,
                  title: "Microsoft Teams",
                  desc: "Integração individual protegida por senha.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 rounded-2xl border border-white/20 bg-white/10 p-3 shadow-xs backdrop-blur-md transition-colors hover:bg-white/14"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/15">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold">{item.title}</div>
                      <div className="text-[11px] text-white/80">{item.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Formulário direito em vidro fosco */}
          <div className="relative flex flex-col justify-center p-6 sm:p-10 lg:col-span-6">
            <div className="mx-auto w-full max-w-md space-y-6">
              <div className="flex justify-center lg:hidden">
                <QualityMaxWordmark size="sm" />
              </div>

              <div>
                <h2 className="text-xl font-extrabold text-[var(--gmax-text)] sm:text-2xl">
                  Entrar
                </h2>
                <p className="mt-1 text-xs text-[var(--gmax-text-muted)]">
                  Acesse sua conta QualityMax.
                </p>
              </div>

              <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]"
                  >
                    <Mail className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                    <span>E-mail</span>
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                      if (pendingNotice) setPendingNotice(null);
                    }}
                    placeholder="seuemail@empresa.com"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--gmax-border)] bg-white/75 px-3.5 py-2.5 text-sm text-[var(--gmax-text)] backdrop-blur-sm transition-colors focus:border-[var(--gmax-blue)] focus:bg-[var(--gmax-surface)] focus:ring-2 focus:ring-[var(--gmax-blue)]/20 focus:outline-none dark:bg-[#1a1f31]/75"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]"
                  >
                    <Lock className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                    <span>Senha</span>
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                        if (pendingNotice) setPendingNotice(null);
                      }}
                      placeholder="Digite sua senha"
                      className="min-h-[44px] w-full rounded-xl border border-[var(--gmax-border)] bg-white/75 py-2.5 pr-11 pl-3.5 text-sm text-[var(--gmax-text)] backdrop-blur-sm transition-colors focus:border-[var(--gmax-blue)] focus:bg-[var(--gmax-surface)] focus:ring-2 focus:ring-[var(--gmax-blue)]/20 focus:outline-none dark:bg-[#1a1f31]/75"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                      title={showPassword ? "Ocultar senha" : "Mostrar senha"}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Botão Manter sessão */}
                <div className="flex items-center justify-between pt-0.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rememberMe}
                    onClick={() => setRememberMe((v) => !v)}
                    className="inline-flex items-center gap-2.5 rounded-xl py-1 text-xs font-semibold text-[var(--gmax-text)] transition-opacity hover:opacity-90"
                  >
                    <span
                      className={cn(
                        "flex h-5 w-5 items-center justify-center rounded-md border transition-colors",
                        rememberMe
                          ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white"
                          : "border-[var(--gmax-border)] bg-[var(--gmax-bg)] text-transparent"
                      )}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                    <span>Manter sessão</span>
                  </button>
                </div>

                {pendingNotice && !error && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50/90 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                  >
                    <Mail className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{pendingNotice}</span>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50/90 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !email.trim() || !password}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-gradient-to-r from-[var(--gmax-blue)] to-[var(--gmax-blue-hover)] px-4 py-2.5 text-sm font-extrabold text-white shadow-[0_12px_28px_-8px_var(--gmax-blue)] transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Entrando...</span>
                    </>
                  ) : (
                    <>
                      <span>Entrar</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-[var(--gmax-border)]/80" />
                <span className="px-3 text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                  ou
                </span>
                <div className="flex-1 border-t border-[var(--gmax-border)]/80" />
              </div>

              <button
                type="button"
                onClick={() => setRegisterOpen(true)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--gmax-blue)]/35 bg-[var(--gmax-blue-soft)] px-4 py-2.5 text-xs font-extrabold text-[var(--gmax-blue)] transition-colors hover:bg-[var(--gmax-blue)] hover:text-white"
              >
                <UserPlus className="h-4 w-4" />
                <span>Criar conta</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      <UserRegistrationWizard
        open={registerOpen}
        autoLogin
        onClose={() => setRegisterOpen(false)}
        onSuccess={(res) => void handleRegistered(res)}
      />
    </div>
  );
}
