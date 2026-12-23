"use client";

import React from "react";
import { useQa } from "@/context/QaContext";
import { cn } from "@/lib/utils";

interface LogoMarkProps {
  variant?: "on-blue" | "color" | "dark";
  className?: string;
}

/**
 * Emblema compacto oficial GMax QA adaptado à cor do sistema.
 */
export function QualityMaxMark({
  variant = "color",
  className,
}: LogoMarkProps) {
  const { accentColor } = useQa();
  const suffix = variant === "dark" ? "-dark" : "";

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/logos/gmax-${accentColor}${suffix}.png`}
      alt="GMax QA"
      className={cn("h-12 w-12 shrink-0 object-contain", className)}
    />
  );
}

interface WordmarkProps {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  forceTheme?: "light" | "dark";
  compactMobile?: boolean;
}

/**
 * Logo principal oficial GMax QA + wordmark QualityMax (tema claro, escuro e cor do sistema).
 */
export function QualityMaxWordmark({
  className,
  size = "lg",
  forceTheme,
  compactMobile = false,
}: WordmarkProps) {
  const { darkMode, accentColor } = useQa();
  const isDark = forceTheme ? forceTheme === "dark" : darkMode;

  const imgSizeClass = compactMobile && size === "sm"
    ? "h-8 w-8 sm:h-11 sm:w-11"
    : {
        sm: "h-12 w-12 sm:h-13 sm:w-13",
        md: "h-16 w-16 sm:h-20 sm:w-20",
        lg: "h-20 w-20 sm:h-24 sm:w-24",
        xl: "h-20 w-20 sm:h-28 sm:w-28 md:h-36 md:w-36",
      }[size];

  const titleClass = compactMobile && size === "sm"
    ? "text-[15px] sm:text-xl font-extrabold tracking-tight leading-none"
    : {
        sm: "text-lg sm:text-xl font-extrabold tracking-tight leading-none",
        md: "text-2xl sm:text-3xl font-extrabold tracking-tight leading-none",
        lg: "text-3xl sm:text-4xl font-extrabold tracking-tight leading-none",
        xl: "text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-none",
      }[size];

  const subtitleClass = {
    sm: "text-[9.5px] font-bold tracking-[0.22em] uppercase text-[var(--gmax-text-muted)]",
    md: "text-[10.5px] sm:text-[11px] font-bold tracking-[0.22em] uppercase text-[var(--gmax-text-muted)]",
    lg: "text-[11px] sm:text-xs font-bold tracking-[0.24em] uppercase text-[var(--gmax-text-muted)]",
    xl: "text-[10px] sm:text-xs md:text-sm font-bold tracking-[0.26em] uppercase text-[var(--gmax-text-muted)]",
  }[size];

  const gapClass = compactMobile && size === "sm"
    ? "gap-2 sm:gap-2.5"
    : {
        sm: "gap-2.5",
        md: "gap-3.5",
        lg: "gap-4 sm:gap-5",
        xl: "gap-4 sm:gap-6 md:gap-7",
      }[size];

  return (
    <div
      className={cn(
        "inline-flex items-center select-none",
        gapClass,
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/logos/gmax-${accentColor}${isDark ? "-dark" : ""}.png`}
        alt="GMax QA"
        className={cn("shrink-0 object-contain", imgSizeClass)}
      />
      <div className="flex flex-col justify-center gap-0.5">
        <span
          className={cn(
            forceTheme === "light"
              ? "text-[#181a20]"
              : forceTheme === "dark"
              ? "text-[#f3f5f9]"
              : "text-[var(--gmax-text)]",
            titleClass
          )}
        >
          Quality
          <span
            className="pr-0.5 italic"
            style={{ color: "var(--gmax-blue)" }}
          >
            Max
          </span>
        </span>
        <span
          className={cn(
            subtitleClass,
            compactMobile && "hidden sm:block",
            forceTheme === "light" && "!text-[#646e82]",
            forceTheme === "dark" && "!text-[#98a2b3]"
          )}
        >
          QUALITY ASSURANCE
        </span>
      </div>
    </div>
  );
}
