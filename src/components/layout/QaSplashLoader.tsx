"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ClipboardCheck,
  Layers,
  ShieldCheck,
  SquareKanban,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { cn } from "@/lib/utils";

const QA_BOOT_STEPS = [
  {
    id: 1,
    label: "Telas ERP",
    caption: "Inspecionando módulos do ERP...",
    icon: Layers,
  },
  {
    id: 2,
    label: "Checklists & Status",
    caption: "Sincronizando status e checklists...",
    icon: ClipboardCheck,
  },
  {
    id: 3,
    label: "Boards QA & Bugs",
    caption: "Carregando boards QA & bugs...",
    icon: SquareKanban,
  },
] as const;

export function QaSplashLoader() {
  const { loading, darkMode, accentColor } = useQa();
  const [visible, setVisible] = useState(true);
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [minDurationMet, setMinDurationMet] = useState(false);

  // Sequência de inicialização QA + suporte a prefers-reduced-motion e Escape
  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion) {
      setStep(3);
      const t = setTimeout(() => {
        setMinDurationMet(true);
        setVisible(false);
      }, 260);
      return () => clearTimeout(t);
    }

    const t1 = setTimeout(() => setStep(1), 220);
    const t2 = setTimeout(() => setStep(2), 620);
    const t3 = setTimeout(() => setStep(3), 1020);
    const tMin = setTimeout(() => setMinDurationMet(true), 1550);
    const tCap = setTimeout(() => setVisible(false), 2500);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setVisible(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(tMin);
      clearTimeout(tCap);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (visible && minDurationMet && !loading) {
      setVisible(false);
    }
  }, [visible, minDurationMet, loading]);

  const verified = step >= 3;
  const progressPct =
    step === 0 ? 12 : step === 1 ? 42 : step === 2 ? 76 : 100;
  const statusText = verified
    ? "Ambiente QA verificado"
    : step === 0
    ? QA_BOOT_STEPS[0].caption
    : step === 1
    ? QA_BOOT_STEPS[1].caption
    : QA_BOOT_STEPS[2].caption;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="qa-splash-loader"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03, y: -10 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          aria-label="Carregando Quality Max QA"
          role="status"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[var(--gmax-bg)] px-6 select-none"
        >
          {/* Fundo técnico em grade de pontos + brilho radial suave */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-60"
            style={{
              backgroundImage:
                "radial-gradient(color-mix(in oklab, var(--gmax-text-muted) 22%, transparent) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-55"
            style={{
              background:
                "radial-gradient(circle, color-mix(in oklab, var(--gmax-blue) 18%, transparent) 0%, transparent 68%)",
            }}
          />

          <div className="relative flex flex-col items-center">
            {/* Moldura de Scanner QA ao redor da Logo */}
            <div className="relative flex h-36 w-36 items-center justify-center sm:h-40 sm:w-40">
              {/* Anel de pulso ao concluir verificação */}
              {verified && (
                <motion.div
                  aria-hidden="true"
                  initial={{ scale: 0.9, opacity: 0.55 }}
                  animate={{ scale: 1.28, opacity: 0 }}
                  transition={{ duration: 0.85, ease: "easeOut" }}
                  className="pointer-events-none absolute inset-1 rounded-3xl border-2 border-emerald-500/60"
                />
              )}

              {/* Cantoneiras do scanner (motivo [🐞] da marca GMax QA) */}
              <motion.div
                aria-hidden="true"
                initial={{ scale: 1.18, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 22 }}
                className="pointer-events-none absolute inset-0"
              >
                <span
                  className="absolute left-0 top-0 h-6 w-6 rounded-tl-xl border-l-[3px] border-t-[3px] transition-colors duration-300"
                  style={{
                    borderColor: verified ? "#10b981" : "var(--gmax-blue)",
                  }}
                />
                <span
                  className="absolute right-0 top-0 h-6 w-6 rounded-tr-xl border-r-[3px] border-t-[3px] transition-colors duration-300"
                  style={{
                    borderColor: verified ? "#10b981" : "var(--gmax-blue)",
                  }}
                />
                <span
                  className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] transition-colors duration-300"
                  style={{
                    borderColor: verified ? "#10b981" : "var(--gmax-blue)",
                  }}
                />
                <span
                  className="absolute bottom-0 right-0 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] transition-colors duration-300"
                  style={{
                    borderColor: verified ? "#10b981" : "var(--gmax-blue)",
                  }}
                />
              </motion.div>

              {/* Card central da Logo + Feixe de Scanner */}
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-3xl border border-[var(--gmax-border)] bg-[var(--gmax-surface)] shadow-xl sm:h-32 sm:w-32"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/logos/gmax-${accentColor}${darkMode ? "-dark" : ""}.png`}
                  alt="GMax QA"
                  className="relative z-10 h-20 w-20 object-contain sm:h-24 sm:w-24"
                />

                {/* Feixe luminoso varrendo de cima para baixo */}
                {!verified && (
                  <motion.div
                    aria-hidden="true"
                    initial={{ y: "-100%", opacity: 0.9 }}
                    animate={{ y: "220%", opacity: [0.3, 1, 0.3] }}
                    transition={{
                      duration: 1.05,
                      repeat: Infinity,
                      repeatType: "reverse",
                      ease: "easeInOut",
                    }}
                    className="pointer-events-none absolute inset-x-0 top-0 z-20 h-10"
                    style={{
                      background:
                        "linear-gradient(180deg, transparent 0%, color-mix(in oklab, var(--gmax-blue) 28%, transparent) 60%, color-mix(in oklab, var(--gmax-blue) 75%, transparent) 100%)",
                    }}
                  />
                )}
              </motion.div>

              {/* Selo verificado esmeralda */}
              <AnimatePresence>
                {verified && (
                  <motion.div
                    initial={{ scale: 0, rotate: -20, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 420, damping: 22 }}
                    className="absolute -right-1.5 -top-1.5 z-30 flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg ring-4 ring-[var(--gmax-bg)]"
                  >
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Marca & Subtítulo */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12, duration: 0.32 }}
              className="mt-6 text-center"
            >
              <div className="text-2xl font-extrabold tracking-tight text-[var(--gmax-text)] sm:text-3xl">
                Quality
                <span className="italic" style={{ color: "var(--gmax-blue)" }}>
                  Max
                </span>
              </div>
              <div className="mt-1 text-[10.5px] font-bold tracking-[0.26em] text-[var(--gmax-text-muted)] uppercase">
                Quality Assurance • ERP GerenteMax
              </div>
            </motion.div>

            {/* 3 Pílulas de Verificação QA ao vivo */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18, duration: 0.32 }}
              className="mt-6 flex flex-wrap items-center justify-center gap-2"
            >
              {QA_BOOT_STEPS.map((item) => {
                const done = step >= item.id;
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-300",
                      done
                        ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                        : "border-[var(--gmax-border)] bg-[var(--gmax-surface)]/80 text-[var(--gmax-text-muted)]"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-4 w-4 items-center justify-center rounded-full transition-colors duration-300",
                        done
                          ? "bg-emerald-500 text-white"
                          : "bg-[var(--gmax-surface-muted)] text-[var(--gmax-text-muted)]"
                      )}
                    >
                      {done ? (
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      ) : (
                        <Icon className="h-2.5 w-2.5" />
                      )}
                    </span>
                    <span>{item.label}</span>
                  </div>
                );
              })}
            </motion.div>

            {/* Barra de Progresso Fluida + Status */}
            <div className="mt-5 flex w-64 flex-col items-center gap-2 sm:w-72">
              <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--gmax-surface-muted)]">
                <motion.div
                  initial={{ width: "8%" }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full rounded-full transition-colors duration-300"
                  style={{
                    background: verified
                      ? "linear-gradient(90deg, #10b981, #34d399)"
                      : "var(--gmax-blue)",
                  }}
                />
              </div>

              <span
                className={cn(
                  "text-xs font-medium transition-colors duration-200",
                  verified
                    ? "font-semibold text-emerald-600 dark:text-emerald-400"
                    : "text-[var(--gmax-text-muted)]"
                )}
              >
                {statusText}
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
