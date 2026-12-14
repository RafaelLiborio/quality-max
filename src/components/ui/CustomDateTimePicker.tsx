"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface CustomDateTimePickerProps {
  value: string; // YYYY-MM-DDTHH:mm
  onChange: (next: string) => void;
  className?: string;
  disabled?: boolean;
}

const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];
const MONTHS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseDateTime(val: string): {
  year: number;
  month: number; // 0-11
  day: number;
  hour: number;
  minute: number;
} {
  const m = val?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (m) {
    return {
      year: Number(m[1]),
      month: Math.max(0, Math.min(11, Number(m[2]) - 1)),
      day: Number(m[3]),
      hour: Math.max(0, Math.min(23, Number(m[4]))),
      minute: Math.max(0, Math.min(59, Number(m[5]))),
    };
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth(),
    day: now.getDate(),
    hour: now.getHours(),
    minute: now.getMinutes(),
  };
}

function formatIsoLocal(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}`;
}

function formatDateTimeMask(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 12);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  if (digits.length <= 8)
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  if (digits.length <= 10)
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(
      4,
      8
    )} ${digits.slice(8)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(
    4,
    8
  )} ${digits.slice(8, 10)}:${digits.slice(10)}`;
}

function parseTypedDateTime(raw: string): string | null {
  const m = raw
    .trim()
    .match(/^(\d{2})\/(\d{2})\/(\d{4})[\s•\-]+(\d{2}):(\d{2})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  if (
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }
  return formatIsoLocal(year, month - 1, day, hour, minute);
}

export const CustomDateTimePicker = React.memo(function CustomDateTimePicker({
  value,
  onChange,
  className,
  disabled = false,
}: CustomDateTimePickerProps) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const hoursListRef = useRef<HTMLDivElement | null>(null);
  const minutesListRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, openUpward: false });

  const parsed = useMemo(() => parseDateTime(value), [value]);
  const displayLabel = `${pad2(parsed.day)}/${pad2(parsed.month + 1)}/${
    parsed.year
  } ${pad2(parsed.hour)}:${pad2(parsed.minute)}`;

  const [inputText, setInputText] = useState(displayLabel);
  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setInputText(displayLabel);
  }, [displayLabel]);

  useEffect(() => {
    if (open) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [open, parsed.year, parsed.month]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = 360;
    const popH = 345;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < popH && spaceAbove > spaceBelow;
    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, window.innerWidth - popW - 8)
    );
    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left,
      openUpward,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    // Centraliza/foca os itens selecionados de hora e minuto sem travar scroll
    const timer = setTimeout(() => {
      hoursListRef.current
        ?.querySelector<HTMLElement>("[data-selected='true']")
        ?.scrollIntoView({ block: "center" });
      minutesListRef.current
        ?.querySelector<HTMLElement>("[data-selected='true']")
        ?.scrollIntoView({ block: "center" });
    }, 20);

    const onScrollOrResize = (e: Event) => {
      if (e.target instanceof Node && popoverRef.current?.contains(e.target)) {
        return;
      }
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(updatePosition);
    };

    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      clearTimeout(timer);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        inputRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();
    const cells: {
      day: number;
      month: number;
      year: number;
      currentMonth: boolean;
    }[] = [];

    for (let i = firstDayWeekday - 1; i >= 0; i--) {
      const prevM = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevY = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({
        day: daysInPrevMonth - i,
        month: prevM,
        year: prevY,
        currentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        month: viewMonth,
        year: viewYear,
        currentMonth: true,
      });
    }

    while (cells.length < 42) {
      const nextD = cells.length - (firstDayWeekday + daysInMonth) + 1;
      const nextM = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextY = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({
        day: nextD,
        month: nextM,
        year: nextY,
        currentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const today = useMemo(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate() };
  }, []);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const setNow = () => {
    const now = new Date();
    onChange(
      formatIsoLocal(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        now.getHours(),
        now.getMinutes()
      )
    );
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  };

  const setTodayKeepTime = () => {
    const now = new Date();
    onChange(
      formatIsoLocal(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        parsed.hour,
        parsed.minute
      )
    );
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const masked = formatDateTimeMask(e.target.value);
    setInputText(masked);
    const iso = parseTypedDateTime(masked);
    if (iso) {
      onChange(iso);
      const p = parseDateTime(iso);
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  };

  const commitOrRevert = () => {
    const iso = parseTypedDateTime(inputText);
    if (iso) {
      onChange(iso);
    } else {
      setInputText(displayLabel);
    }
  };

  return (
    <div className={cn("relative", className)}>
      <div
        ref={triggerRef}
        className={cn(
          "group flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm font-medium text-[var(--gmax-text)] transition-colors",
          "hover:border-[var(--gmax-blue)]/60 focus-within:border-[var(--gmax-blue)] focus-within:ring-2 focus-within:ring-[var(--gmax-blue)]/15",
          open &&
            "border-[var(--gmax-blue)] bg-[var(--gmax-surface)] ring-2 ring-[var(--gmax-blue)]/15",
          disabled && "cursor-not-allowed opacity-55"
        )}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((v) => !v)}
          title="Abrir calendário e hora"
          className="flex shrink-0 items-center justify-center text-[var(--gmax-blue)] transition-opacity hover:opacity-80"
        >
          <CalendarClock className="h-4 w-4 shrink-0" />
        </button>

        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          disabled={disabled}
          aria-label="Data e hora"
          value={inputText}
          placeholder="dd/mm/aaaa hh:mm"
          maxLength={16}
          onChange={handleInputChange}
          onBlur={commitOrRevert}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitOrRevert();
              setOpen(false);
            } else if (e.altKey && e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
            }
          }}
          className="min-w-0 flex-1 bg-transparent font-mono text-[13.5px] tabular-nums text-[var(--gmax-text)] focus:outline-none"
        />

        <button
          type="button"
          disabled={disabled}
          aria-expanded={open}
          onClick={() => !disabled && setOpen((v) => !v)}
          title="Selecionar data e hora"
          className="flex shrink-0 items-center justify-center rounded-md p-1 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-blue)]"
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform duration-150",
              open && "rotate-180"
            )}
          />
        </button>
      </div>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                initial={{
                  opacity: 0,
                  scale: 0.97,
                  y: coords.openUpward ? 6 : -6,
                }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.97,
                  y: coords.openUpward ? 6 : -6,
                }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: "fixed",
                  top: coords.openUpward ? undefined : coords.top,
                  bottom: coords.openUpward
                    ? window.innerHeight - coords.top
                    : undefined,
                  left: coords.left,
                  width: 360,
                  zIndex: 9999,
                }}
                className="overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
              >
                <div className="flex">
                  {/* Calendário esquerdo */}
                  <div className="w-[232px] p-3">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="text-[13px] font-bold text-[var(--gmax-text)]">
                        {MONTHS_PT[viewMonth]} {viewYear}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={prevMonth}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                          title="Mês anterior"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={nextMonth}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                          title="Próximo mês"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mb-1 grid grid-cols-7 gap-0.5 text-center text-[10.5px] font-bold text-[var(--gmax-text-muted)]">
                      {WEEKDAYS.map((w, i) => (
                        <div key={i} className="py-1">
                          {w}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-0.5">
                      {calendarCells.map((cell, idx) => {
                        const isSelected =
                          cell.year === parsed.year &&
                          cell.month === parsed.month &&
                          cell.day === parsed.day;
                        const isToday =
                          cell.year === today.y &&
                          cell.month === today.m &&
                          cell.day === today.d;

                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              onChange(
                                formatIsoLocal(
                                  cell.year,
                                  cell.month,
                                  cell.day,
                                  parsed.hour,
                                  parsed.minute
                                )
                              );
                              if (!cell.currentMonth) {
                                setViewYear(cell.year);
                                setViewMonth(cell.month);
                              }
                            }}
                            className={cn(
                              "flex h-7 w-full items-center justify-center rounded-lg text-[12px] font-semibold transition-colors",
                              isSelected
                                ? "bg-[var(--gmax-blue)] text-white shadow-xs"
                                : cell.currentMonth
                                ? "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                                : "text-[var(--gmax-text-muted)]/45 hover:bg-[var(--gmax-surface-muted)]",
                              !isSelected &&
                                isToday &&
                                "ring-1 ring-[var(--gmax-blue)]/60 text-[var(--gmax-blue)]"
                            )}
                          >
                            {cell.day}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Coluna direita de Hora : Minuto */}
                  <div className="flex w-[128px] flex-col border-l bg-[var(--gmax-bg)]/45 p-2.5">
                    <div className="mb-2 flex items-center justify-center gap-1">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        aria-label="Hora"
                        value={pad2(parsed.hour)}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, "");
                          if (!raw) return;
                          const h = Math.min(23, Math.max(0, Number(raw)));
                          onChange(
                            formatIsoLocal(
                              parsed.year,
                              parsed.month,
                              parsed.day,
                              h,
                              parsed.minute
                            )
                          );
                        }}
                        className="h-7 w-10 rounded-lg border bg-[var(--gmax-surface)] text-center font-mono text-xs font-bold text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                      <span className="font-mono text-xs font-bold text-[var(--gmax-text-muted)]">
                        :
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        aria-label="Minuto"
                        value={pad2(parsed.minute)}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, "");
                          if (!raw) return;
                          const m = Math.min(59, Math.max(0, Number(raw)));
                          onChange(
                            formatIsoLocal(
                              parsed.year,
                              parsed.month,
                              parsed.day,
                              parsed.hour,
                              m
                            )
                          );
                        }}
                        className="h-7 w-10 rounded-lg border bg-[var(--gmax-surface)] text-center font-mono text-xs font-bold text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>

                    <div className="mb-1 grid grid-cols-2 gap-1 text-center text-[10px] font-bold uppercase tracking-wider text-[var(--gmax-text-muted)]">
                      <span>Hora</span>
                      <span>Min</span>
                    </div>

                    <div className="grid h-[190px] grid-cols-2 gap-1">
                      <div
                        ref={hoursListRef}
                        className="qa-scroll overflow-y-auto pr-0.5 space-y-0.5"
                      >
                        {HOURS.map((h) => {
                          const active = h === parsed.hour;
                          return (
                            <button
                              key={h}
                              type="button"
                              data-selected={active}
                              onClick={() =>
                                onChange(
                                  formatIsoLocal(
                                    parsed.year,
                                    parsed.month,
                                    parsed.day,
                                    h,
                                    parsed.minute
                                  )
                                )
                              }
                              className={cn(
                                "w-full rounded-md py-1 font-mono text-[12px] font-semibold transition-colors",
                                active
                                  ? "bg-[var(--gmax-blue)] text-white"
                                  : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                              )}
                            >
                              {pad2(h)}
                            </button>
                          );
                        })}
                      </div>

                      <div
                        ref={minutesListRef}
                        className="qa-scroll overflow-y-auto pr-0.5 space-y-0.5"
                      >
                        {MINUTES.map((m) => {
                          const active = m === parsed.minute;
                          return (
                            <button
                              key={m}
                              type="button"
                              data-selected={active}
                              onClick={() =>
                                onChange(
                                  formatIsoLocal(
                                    parsed.year,
                                    parsed.month,
                                    parsed.day,
                                    parsed.hour,
                                    m
                                  )
                                )
                              }
                              className={cn(
                                "w-full rounded-md py-1 font-mono text-[12px] font-semibold transition-colors",
                                active
                                  ? "bg-[var(--gmax-blue)] text-white"
                                  : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                              )}
                            >
                              {pad2(m)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Rodapé com atalhos */}
                <div className="flex items-center justify-between border-t bg-[var(--gmax-bg)]/60 px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={setNow}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)]"
                    >
                      Agora
                    </button>
                    <button
                      type="button"
                      onClick={setTodayKeepTime}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                    >
                      Hoje
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg bg-[var(--gmax-blue)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)]"
                  >
                    Pronto
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
});
