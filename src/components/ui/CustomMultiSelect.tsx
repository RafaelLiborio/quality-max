"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { HighlightText } from "@/components/ui/HighlightText";
import { cn, matchesSearchQuery } from "@/lib/utils";

export interface MultiSelectOption {
  value: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  badge?: string;
}

interface CustomMultiSelectProps {
  values: string[];
  onChange: (nextValues: string[]) => void;
  options: MultiSelectOption[];
  placeholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  className?: string;
  menuMinWidth?: number;
  allowCreate?: boolean;
  createLabelPrefix?: string;
  footerAction?: React.ReactNode;
}

export const CustomMultiSelect = React.memo(function CustomMultiSelect({
  values,
  onChange,
  options,
  placeholder = "Selecionar...",
  searchable = true,
  disabled = false,
  className,
  menuMinWidth = 240,
  allowCreate = false,
  createLabelPrefix = "Adicionar",
  footerAction,
}: CustomMultiSelectProps) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, width: 260, openUpward: false });

  useEffect(() => {
    setMounted(true);
  }, []);

  const optionMap = useMemo(() => {
    const map = new Map<string, MultiSelectOption>();
    for (const opt of options) map.set(opt.value, opt);
    return map;
  }, [options]);

  const filteredOptions = useMemo(() => {
    if (!query.trim()) return options;
    return options.filter((o) =>
      matchesSearchQuery(query, o.label, o.description, o.badge)
    );
  }, [options, query]);

  const trimmedQuery = query.trim();
  const canCreateCustom =
    allowCreate &&
    trimmedQuery.length > 0 &&
    !options.some(
      (o) => o.value.toLowerCase() === trimmedQuery.toLowerCase()
    ) &&
    !values.some((v) => v.toLowerCase() === trimmedQuery.toLowerCase());

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedMenuHeight = Math.min(340, filteredOptions.length * 42 + 80);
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
  }, [filteredOptions.length, menuMinWidth]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    if (searchable) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }

    const onScrollOrResize = (e: Event) => {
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
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const toggleVal = (val: string) => {
    if (values.includes(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  };

  const handleAddCustom = () => {
    if (!trimmedQuery) return;
    if (!values.includes(trimmedQuery)) {
      onChange([...values, trimmedQuery]);
    }
    setQuery("");
  };

  return (
    <div className={cn("relative", className)}>
      <div
        ref={triggerRef}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        className={cn(
          "group flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-bg)] px-3 py-1.5 text-left text-xs font-medium text-[var(--gmax-text)] transition-colors",
          "hover:border-[var(--gmax-blue)]/60 focus:border-[var(--gmax-blue)] focus:outline-none focus:ring-2 focus:ring-[var(--gmax-blue)]/15",
          open &&
            "border-[var(--gmax-blue)] bg-[var(--gmax-surface)] ring-2 ring-[var(--gmax-blue)]/15",
          disabled && "cursor-not-allowed opacity-55"
        )}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {values.length === 0 ? (
            <span className="text-[var(--gmax-text-muted)]">{placeholder}</span>
          ) : (
            values.map((val) => {
              const opt = optionMap.get(val);
              return (
                <span
                  key={val}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--gmax-blue)]/25 bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--gmax-blue)]"
                >
                  {opt?.icon && (
                    <span className="shrink-0">{opt.icon}</span>
                  )}
                  <span className="max-w-[140px] truncate">
                    {opt?.label ?? val}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleVal(val);
                    }}
                    title={`Remover ${opt?.label ?? val}`}
                    className="rounded-sm p-0.5 hover:bg-[var(--gmax-blue)] hover:text-white"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              );
            })
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {values.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              title="Limpar seleção"
              className="rounded-md p-1 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-rose-500"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-[var(--gmax-text-muted)] transition-transform duration-150 group-hover:text-[var(--gmax-blue)]",
              open && "rotate-180"
            )}
          />
        </div>
      </div>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                role="listbox"
                aria-multiselectable="true"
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
                {searchable && (
                  <div className="border-b bg-[var(--gmax-bg)]/60 p-2">
                    <div className="relative flex items-center">
                      <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--gmax-text-muted)]" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && canCreateCustom) {
                            e.preventDefault();
                            handleAddCustom();
                          }
                        }}
                        placeholder={
                          allowCreate
                            ? "Buscar ou digitar novo..."
                            : "Filtrar opções..."
                        }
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

                <div className="qa-scroll max-h-64 overflow-y-auto p-1.5">
                  {canCreateCustom && (
                    <button
                      type="button"
                      onClick={handleAddCustom}
                      className="mb-1 flex w-full items-center gap-2 rounded-xl border border-dashed border-[var(--gmax-blue)]/40 bg-[var(--gmax-blue-soft)] px-3 py-2 text-left text-xs font-semibold text-[var(--gmax-blue)] hover:bg-[var(--gmax-blue)] hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {createLabelPrefix}: &ldquo;{trimmedQuery}&rdquo;
                      </span>
                    </button>
                  )}

                  {filteredOptions.length === 0 && !canCreateCustom ? (
                    <div className="px-3 py-5 text-center text-xs text-[var(--gmax-text-muted)]">
                      Nenhuma opção encontrada.
                    </div>
                  ) : (
                    filteredOptions.map((opt) => {
                      const isSelected = values.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => toggleVal(opt.value)}
                          className={cn(
                            "flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-colors",
                            isSelected
                              ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                              : "text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                          )}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <span
                              className={cn(
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                                isSelected
                                  ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white"
                                  : "border-[var(--gmax-border)] bg-[var(--gmax-bg)]"
                              )}
                            >
                              {isSelected && <Check className="h-3 w-3" />}
                            </span>
                            {opt.icon && (
                              <span className="shrink-0 text-[var(--gmax-blue)]">
                                {opt.icon}
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div
                                className={cn(
                                  "truncate text-[13px]",
                                  isSelected ? "font-bold" : "font-medium"
                                )}
                              >
                                <HighlightText text={opt.label} query={query} />
                              </div>
                              {opt.description && (
                                <div className="truncate text-[11px] text-[var(--gmax-text-muted)]">
                                  <HighlightText
                                    text={opt.description}
                                    query={query}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                          {opt.badge && (
                            <span className="shrink-0 rounded-full bg-[var(--gmax-surface-muted)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-text-muted)]">
                              {opt.badge}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {footerAction && (
                  <div className="border-t bg-[var(--gmax-bg)]/50 px-3 py-2">
                    {footerAction}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
});
