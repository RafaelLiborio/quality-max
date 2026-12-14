"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface CustomDatePickerProps {
  value: string; // YYYY-MM-DD or ""
  onChange: (next: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  compact?: boolean;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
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

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isoToDisplay(iso: string): string {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function parseIsoDate(iso: string): {
  year: number;
  month: number; // 0-11
  day: number;
} | null {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Math.max(0, Math.min(11, Number(m[2]) - 1)),
    day: Number(m[3]),
  };
}

function formatDateMask(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function parseDisplayToIso(display: string): string | null {
  const m = display.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) {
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
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export const CustomDatePicker = React.memo(function CustomDatePicker({
  value,
  onChange,
  placeholder = "dd/mm/aaaa",
  allowClear = true,
  compact = false,
  className,
  disabled = false,
  ariaLabel = "Data",
}: CustomDatePickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [inputText, setInputText] = useState(() => isoToDisplay(value));
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, openUpward: false });

  const today = useMemo(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate() };
  }, []);

  const parsed = useMemo(() => parseIsoDate(value), [value]);
  const [viewYear, setViewYear] = useState(() => parsed?.year ?? today.y);
  const [viewMonth, setViewMonth] = useState(() => parsed?.month ?? today.m);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setInputText(isoToDisplay(value));
    const p = parseIsoDate(value);
    if (p) {
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  }, [value]);

  const updatePosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = 264;
    const popH = 310;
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
        containerRef.current?.contains(target) ||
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

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const masked = formatDateMask(e.target.value);
    setInputText(masked);
    if (!masked && allowClear) {
      onChange("");
      return;
    }
    const iso = parseDisplayToIso(masked);
    if (iso) {
      onChange(iso);
      const p = parseIsoDate(iso);
      if (p) {
        setViewYear(p.year);
        setViewMonth(p.month);
      }
    }
  };

  const commitOrRevert = () => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      if (allowClear) {
        onChange("");
      } else {
        setInputText(isoToDisplay(value));
      }
      return;
    }
    const iso = parseDisplayToIso(trimmed);
    if (iso) {
      onChange(iso);
    } else {
      setInputText(isoToDisplay(value));
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative flex items-center transition-colors",
        compact
          ? "h-8 gap-1.5 px-1.5"
          : "min-h-[38px] w-full justify-between gap-2 rounded-xl border bg-[var(--gmax-bg)] px-3 py-1.5 hover:border-[var(--gmax-blue)]/60 focus-within:border-[var(--gmax-blue)] focus-within:ring-2 focus-within:ring-[var(--gmax-blue)]/15",
        open && !compact && "border-[var(--gmax-blue)] bg-[var(--gmax-surface)]",
        disabled && "cursor-not-allowed opacity-55",
        className
      )}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        title="Abrir calendário"
        className="flex shrink-0 items-center justify-center rounded-md text-[var(--gmax-blue)] transition-opacity hover:opacity-80"
      >
        <Calendar className="h-3.5 w-3.5" />
      </button>

      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        disabled={disabled}
        aria-label={ariaLabel}
        value={inputText}
        placeholder={placeholder}
        maxLength={10}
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
        className={cn(
          "bg-transparent font-mono font-bold text-[var(--gmax-text)] placeholder:font-sans placeholder:font-medium placeholder:text-[var(--gmax-text-muted)] focus:outline-none tabular-nums",
          compact ? "w-[92px] text-center text-xs" : "min-w-0 flex-1 text-xs"
        )}
      />

      {!compact && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((v) => !v)}
          title="Selecionar no calendário"
          className="rounded-md px-1 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-blue)]"
        >
          Calendário
        </button>
      )}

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
                  width: 264,
                  zIndex: 9999,
                }}
                className="overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
              >
                <div className="p-3">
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
                        parsed &&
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
                            const nextIso = `${cell.year}-${pad2(
                              cell.month + 1
                            )}-${pad2(cell.day)}`;
                            onChange(nextIso);
                            setViewYear(cell.year);
                            setViewMonth(cell.month);
                            setOpen(false);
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

                <div className="flex items-center justify-between border-t bg-[var(--gmax-bg)]/60 px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nextIso = `${today.y}-${pad2(today.m + 1)}-${pad2(
                          today.d
                        )}`;
                        onChange(nextIso);
                        setViewYear(today.y);
                        setViewMonth(today.m);
                        setOpen(false);
                      }}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--gmax-blue)] hover:bg-[var(--gmax-blue-soft)]"
                    >
                      Hoje
                    </button>
                    {allowClear && (
                      <button
                        type="button"
                        onClick={() => {
                          onChange("");
                          setOpen(false);
                        }}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-rose-600"
                      >
                        Limpar
                      </button>
                    )}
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
