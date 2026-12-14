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
  MessageSquareShare,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { QualityMaxWordmark } from "@/components/brand/QualityMaxLogo";
import { UserRegistrationWizard } from "@/components/users/UserRegistrationWizard";
import { useQa } from "@/context/QaContext";
import { cn } from "@/lib/utils";

export default function LoginPage() {
  const router = useRouter();
  const { currentUser, authLoading, loginUser, refreshCurrentUser, refreshAll } =
    useQa();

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
    <div className="qa-scroll relative h-screen w-screen overflow-x-hidden overflow-y-auto bg-[var(--gmax-bg)]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-45"
        style={{
          backgroundImage:
            "radial-gradient(color-mix(in oklab, var(--gmax-text-muted) 22%, transparent) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      <div className="relative z-10 flex min-h-full w-full items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-3xl border bg-[var(--gmax-surface)] shadow-2xl lg:grid-cols-12"
        >
          {/* Left brand showcase */}
          <div
            className="relative hidden flex-col justify-between overflow-hidden p-10 text-white lg:col-span-6 lg:flex"
            style={{
              background:
                "linear-gradient(145deg, var(--gmax-rail-bg) 0%, #31237a 52%, #0e7490 100%)",
            }}
          >
            <div className="pointer-events-none absolute -top-16 -right-16 h-60 w-60 rounded-full bg-white/10 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-16 h-60 w-60 rounded-full bg-cyan-400/20 blur-2xl" />

            <div className="relative">
              <div className="inline-flex rounded-2xl bg-white/95 px-3.5 py-2 shadow-md">
                <QualityMaxWordmark size="sm" forceTheme="light" />
              </div>

              <h1 className="mt-7 text-2xl font-extrabold leading-tight sm:text-3xl">
                QualityMax — Plataforma de QA
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-white/85">
                Central de qualidade do ERP GerenteMax.
              </p>
            </div>

            <div className="relative mt-8 space-y-3">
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
                  icon: MessageSquareShare,
                  title: "Microsoft Teams",
                  desc: "Integração individual protegida por senha.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-xs"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15">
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

          {/* Right login form */}
          <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-6">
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
                    className="min-h-[44px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2.5 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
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
                      className="min-h-[44px] w-full rounded-xl border bg-[var(--gmax-bg)] py-2.5 pr-11 pl-3.5 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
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
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/45 dark:text-emerald-200">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{pendingNotice}</span>
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !email.trim() || !password}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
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
                <div className="flex-1 border-t" />
                <span className="px-3 text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                  ou
                </span>
                <div className="flex-1 border-t" />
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
