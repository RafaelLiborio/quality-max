"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface LogoMarkProps {
  variant?: "on-blue" | "color";
  className?: string;
}

/**
 * Ícone compacto no padrão visual da marca GMax (QualityMax / QMax).
 */
export function QualityMaxMark({
  variant = "on-blue",
  className,
}: LogoMarkProps) {
  const isOnBlue = variant === "on-blue";
  const arcPrimary = isOnBlue ? "#FFFFFF" : "#1E222B";
  const arcAccent = isOnBlue ? "#DBEAFE" : "#0052A5";
  const pillBg = isOnBlue ? "#FFFFFF" : "#0052A5";
  const pillText = isOnBlue ? "#0052A5" : "#FFFFFF";
  const checkStroke = isOnBlue ? "#0052A5" : "#FFFFFF";

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-9 w-9 shrink-0", className)}
      aria-label="QualityMax Logo"
    >
      <path
        d="M36.5 11.5C23.6 10.6 12.6 20.4 11.8 33.3C11.1 45.2 19.6 55.3 31.1 56.8"
        stroke={arcPrimary}
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <path
        d="M25.5 55.5C34.5 58.2 44.6 54.4 49.8 46.2C52.6 41.8 53.7 36.6 53.1 31.5"
        stroke={arcAccent}
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <rect x="27" y="29" width="27" height="14" rx="4" fill={pillBg} />
      <text
        x="40.5"
        y="39"
        textAnchor="middle"
        fill={pillText}
        fontSize="9.5"
        fontWeight="800"
        fontStyle="italic"
        fontFamily="Inter, system-ui, sans-serif"
        letterSpacing="-0.3"
      >
        Max
      </text>
      <rect x="40" y="9" width="16" height="14" rx="3.2" fill={arcAccent} />
      <path
        d="M44 16.2L46.8 19L52.2 13.4"
        stroke={checkStroke}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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
  const heightClass = {
    sm: "h-8 sm:h-9",
    md: "h-12 sm:h-14",
    lg: "h-16 sm:h-20",
  }[size];

  return (
    <div className={cn("inline-flex items-center select-none", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/qualitymax-logo.png"
        alt="QualityMax — Quality Assurance"
        className={cn("w-auto object-contain dark:hidden", heightClass)}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/qualitymax-logo-dark.png"
        alt="QualityMax — Quality Assurance"
        className={cn("hidden w-auto object-contain dark:block", heightClass)}
      />
    </div>
  );
}
