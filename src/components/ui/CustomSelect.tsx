"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { HighlightText } from "@/components/ui/HighlightText";
import { cn, matchesSearchQuery } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  dotColor?: string;
  avatarText?: string;
  avatarColor?: string;
  badge?: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchable?: boolean;
  size?: "md" | "sm";
  disabled?: boolean;
  className?: string;
  menuMinWidth?: number;
}

const MAX_VISIBLE_OPTIONS = 60;

export const CustomSelect = React.memo(function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Selecionar...",
  searchable,
  size = "md",
  disabled = false,
  className,
  menuMinWidth = 220,
}: CustomSelectProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, width: 240, openUpward: false });

  useEffect(() => {
    setMounted(true);
  }, []);

  const showSearch = searchable ?? options.length > 7;

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    if (!query.trim()) return options;
    return options.filter((o) =>
      matchesSearchQuery(query, o.label, o.description, o.badge)
    );
  }, [options, query]);

  const visibleOptions = useMemo(
    () => filteredOptions.slice(0, MAX_VISIBLE_OPTIONS),
    [filteredOptions]
  );

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedMenuHeight = Math.min(340, visibleOptions.length * 42 + 64);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;
    const width = Math.max(rect.width, menuMinWidth);
    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, window.innerWidth - width - 8)
    );
    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      openUpward,
    });
  }, [visibleOptions.length, menuMinWidth]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const idx = visibleOptions.findIndex((o) => o.value === value);
    setHighlightedIndex(idx >= 0 ? idx : 0);

    if (showSearch) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }

    const onScrollOrResize = (e: Event) => {
      // Nunca reposiciona nem dispara re-render ao rolar a própria lista do select
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setQuery("");
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        setQuery("");
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          visibleOptions.length === 0 ? 0 : (prev + 1) % visibleOptions.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          visibleOptions.length === 0
            ? 0
            : (prev - 1 + visibleOptions.length) % visibleOptions.length
        );
      } else if (e.key === "Enter" && visibleOptions[highlightedIndex]) {
        e.preventDefault();
        onChange(visibleOptions[highlightedIndex].value);
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, visibleOptions, highlightedIndex, onChange]);

  const renderLeading = (opt: SelectOption) => {
    if (opt.avatarText) {
      return (
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-2xs"
          style={{ backgroundColor: opt.avatarColor || "#0052A5" }}
        >
          {opt.avatarText}
        </span>
      );
    }
    if (opt.dotColor) {
      const isCssColor =
        opt.dotColor.startsWith("#") ||
        opt.dotColor.startsWith("rgb") ||
        opt.dotColor.startsWith("hsl") ||
        opt.dotColor.startsWith("var(");
      return (
        <span
          className={cn(
            "h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/70 dark:ring-black/30",
            !isCssColor && opt.dotColor
          )}
          style={isCssColor ? { backgroundColor: opt.dotColor } : undefined}
        />
      );
    }
    return null;
  };

  return (
    <div className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
        className={cn(
          "group flex w-full items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-bg)] text-left font-medium text-[var(--gmax-text)] transition-colors",
          "hover:border-[var(--gmax-blue)]/60 focus:border-[var(--gmax-blue)] focus:outline-none focus:ring-2 focus:ring-[var(--gmax-blue)]/15",
          open &&
            "border-[var(--gmax-blue)] bg-[var(--gmax-surface)] ring-2 ring-[var(--gmax-blue)]/15",
          disabled && "cursor-not-allowed opacity-55",
          size === "sm"
            ? "min-h-[36px] px-3 py-1.5 text-[13px]"
            : "min-h-[42px] px-3.5 py-2 text-sm"
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          {selectedOption && renderLeading(selectedOption)}
          <span
            className={cn(
              "truncate",
              !selectedOption && "text-[var(--gmax-text-muted)]"
            )}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[var(--gmax-text-muted)] transition-transform duration-150 group-hover:text-[var(--gmax-blue)]",
            open && "rotate-180"
          )}
        />
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                role="listbox"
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
                transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: "fixed",
                  top: coords.openUpward ? undefined : coords.top,
                  bottom: coords.openUpward
                    ? window.innerHeight - coords.top
                    : undefined,
                  left: coords.left,
                  width: coords.width,
                  zIndex: 9999,
                }}
                className="overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
              >
                {showSearch && (
                  <div className="border-b bg-[var(--gmax-bg)]/60 p-2">
                    <div className="relative flex items-center">
                      <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--gmax-text-muted)]" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setHighlightedIndex(0);
                        }}
                        placeholder="Filtrar opções..."
                        className="w-full rounded-lg border bg-[var(--gmax-surface)] py-1.5 pl-8 pr-7 text-[13px] text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                      {query && (
                        <button
                          type="button"
                          onClick={() => setQuery("")}
                          className="absolute right-2 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="qa-scroll max-h-68 overflow-y-auto p-1.5">
                  {visibleOptions.length === 0 ? (
                    <div className="px-3 py-5 text-center text-xs text-[var(--gmax-text-muted)]">
                      Nenhuma opção encontrada.
                    </div>
                  ) : (
                    <>
                      {visibleOptions.map((opt, idx) => {
                        const isSelected = opt.value === value;
                        const isHighlighted = idx === highlightedIndex;
                        return (
                          <button
                            key={`${opt.value}-${idx}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              onChange(opt.value);
                              setOpen(false);
                              setQuery("");
                            }}
                            className={cn(
                              "flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-colors",
                              isSelected
                                ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                                : isHighlighted
                                ? "bg-[var(--gmax-surface-muted)] text-[var(--gmax-text)]"
                                : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                            )}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              {renderLeading(opt)}
                              <div className="min-w-0 flex-1">
                                <div
                                  className={cn(
                                    "truncate text-[13.5px]",
                                    isSelected ? "font-bold" : "font-medium"
                                  )}
                                >
                                  <HighlightText
                                    text={opt.label}
                                    query={query}
                                  />
                                </div>
                                {opt.description && (
                                  <div className="truncate text-[11.5px] text-[var(--gmax-text-muted)]">
                                    {opt.description}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {opt.badge && (
                                <span className="rounded-md bg-[var(--gmax-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                                  {opt.badge}
                                </span>
                              )}
                              {isSelected && (
                                <Check className="h-4 w-4 text-[var(--gmax-blue)]" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                      {filteredOptions.length > MAX_VISIBLE_OPTIONS && (
                        <div className="px-3 py-2 text-center text-[11px] font-medium text-[var(--gmax-text-muted)]">
                          Mostrando {MAX_VISIBLE_OPTIONS} de {filteredOptions.length} — digite para filtrar
                        </div>
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
});
