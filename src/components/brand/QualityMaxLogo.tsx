"use client";

import React from "react";
import { useQa } from "@/context/QaContext";
import { cn } from "@/lib/utils";

interface LogoMarkProps {
  variant?: "on-blue" | "color";
  className?: string;
}

/**
 * Ícone compacto oficial QA Max.
 */
export function QualityMaxMark({
  className,
}: LogoMarkProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/qamax-icon.png"
      alt="QA Max"
      className={cn("h-10 w-10 shrink-0 rounded-lg object-contain", className)}
    />
  );
}

interface WordmarkProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

/**
 * Logo principal oficial enviada pelo usuário (tema claro e tema escuro).
 */
export function QualityMaxWordmark({
  className,
  size = "lg",
}: WordmarkProps) {
  const { darkMode } = useQa();

  const heightClass = {
    sm: "h-8 sm:h-9",
    md: "h-12 sm:h-14",
    lg: "h-16 sm:h-20",
  }[size];

  return (
    <div className={cn("inline-flex items-center select-none", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={darkMode ? "/qualitymax-logo-dark.png" : "/qualitymax-logo.png"}
        alt="QualityMax — Quality Assurance"
        className={cn("w-auto object-contain", heightClass)}
      />
    </div>
  );
}
