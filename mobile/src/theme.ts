import type { QaUserThemeMode } from "@/types";

export interface ThemePalette {
  mode: QaUserThemeMode;
  bg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  brand: string;
  brandHover: string;
  brandSoft: string;
  railBg: string;
  danger: string;
  dangerSoft: string;
  dangerText: string;
  warning: string;
  warningSoft: string;
  warningText: string;
  success: string;
  successSoft: string;
  successText: string;
  sky: string;
  skySoft: string;
  skyText: string;
}

export const LIGHT_THEME: ThemePalette = {
  mode: "light",
  bg: "#f6f7f9",
  surface: "#ffffff",
  surfaceMuted: "#f1f4f9",
  border: "#e2e7f0",
  text: "#181a20",
  textMuted: "#646e82",
  brand: "#4c38ab",
  brandHover: "#3d2b8f",
  brandSoft: "rgba(76, 56, 171, 0.11)",
  railBg: "#4c38ab",
  danger: "#e11d48",
  dangerSoft: "rgba(225, 29, 72, 0.11)",
  dangerText: "#be123c",
  warning: "#d97706",
  warningSoft: "rgba(217, 119, 6, 0.12)",
  warningText: "#b45309",
  success: "#059669",
  successSoft: "rgba(5, 150, 105, 0.12)",
  successText: "#047857",
  sky: "#0284c7",
  skySoft: "rgba(2, 132, 199, 0.12)",
  skyText: "#0369a1",
};

export const DARK_THEME: ThemePalette = {
  mode: "dark",
  bg: "#12141a",
  surface: "#1b1e27",
  surfaceMuted: "#242834",
  border: "#2e3445",
  text: "#f3f5f9",
  textMuted: "#98a2b3",
  brand: "#8b78f6",
  brandHover: "#a293f9",
  brandSoft: "rgba(139, 120, 246, 0.16)",
  railBg: "#271d54",
  danger: "#fb7185",
  dangerSoft: "rgba(251, 113, 133, 0.15)",
  dangerText: "#fda4af",
  warning: "#fbbf24",
  warningSoft: "rgba(251, 191, 36, 0.15)",
  warningText: "#fcd34d",
  success: "#34d399",
  successSoft: "rgba(52, 211, 153, 0.15)",
  successText: "#6ee7b7",
  sky: "#38bdf8",
  skySoft: "rgba(56, 189, 248, 0.15)",
  skyText: "#7dd3fc",
};

export function getThemePalette(mode: QaUserThemeMode): ThemePalette {
  return mode === "dark" ? DARK_THEME : LIGHT_THEME;
}
