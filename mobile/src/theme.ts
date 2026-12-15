import { Platform } from "react-native";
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
  // Liquid Glass aesthetic tokens
  bgGradient: [string, string, string];
  orbPrimary: string;
  orbSecondary: string;
  orbAccent: string;
  glassFill: string;
  glassFillStrong: string;
  glassBorder: string;
  glassHighlight: string;
  glassSheen: [string, string, string];
  glassShadow: string;
  brandGradient: [string, string];
}

export const LIGHT_THEME: ThemePalette = {
  mode: "light",
  bg: "#f0f2fb",
  surface: "rgba(255, 255, 255, 0.72)",
  surfaceMuted: "rgba(241, 244, 252, 0.68)",
  border: "rgba(255, 255, 255, 0.85)",
  text: "#151722",
  textMuted: "#5a647a",
  brand: "#4c38ab",
  brandHover: "#3d2b8f",
  brandSoft: "rgba(76, 56, 171, 0.13)",
  railBg: "#4c38ab",
  danger: "#e11d48",
  dangerSoft: "rgba(225, 29, 72, 0.12)",
  dangerText: "#be123c",
  warning: "#d97706",
  warningSoft: "rgba(217, 119, 6, 0.13)",
  warningText: "#b45309",
  success: "#059669",
  successSoft: "rgba(5, 150, 105, 0.12)",
  successText: "#047857",
  sky: "#0284c7",
  skySoft: "rgba(2, 132, 199, 0.12)",
  skyText: "#0369a1",
  bgGradient: ["#ece9fc", "#f4f6fc", "#e6eefb"],
  orbPrimary: "rgba(108, 86, 224, 0.24)",
  orbSecondary: "rgba(56, 189, 248, 0.22)",
  orbAccent: "rgba(192, 132, 252, 0.20)",
  glassFill:
    Platform.OS === "android"
      ? "rgba(255, 255, 255, 0.78)"
      : "rgba(255, 255, 255, 0.64)",
  glassFillStrong:
    Platform.OS === "android"
      ? "rgba(255, 255, 255, 0.92)"
      : "rgba(255, 255, 255, 0.84)",
  glassBorder: "rgba(255, 255, 255, 0.88)",
  glassHighlight: "rgba(255, 255, 255, 0.96)",
  glassSheen: [
    "rgba(255, 255, 255, 0.65)",
    "rgba(255, 255, 255, 0.12)",
    "rgba(255, 255, 255, 0.34)",
  ],
  glassShadow: "rgba(38, 30, 96, 0.10)",
  brandGradient: ["#5d47cb", "#3e2b9b"],
};

export const DARK_THEME: ThemePalette = {
  mode: "dark",
  bg: "#0d0f17",
  surface: "rgba(27, 31, 45, 0.66)",
  surfaceMuted: "rgba(38, 44, 62, 0.64)",
  border: "rgba(255, 255, 255, 0.14)",
  text: "#f4f6fb",
  textMuted: "#a4aec2",
  brand: "#8b78f6",
  brandHover: "#a293f9",
  brandSoft: "rgba(139, 120, 246, 0.20)",
  railBg: "#271d54",
  danger: "#fb7185",
  dangerSoft: "rgba(251, 113, 133, 0.18)",
  dangerText: "#fda4af",
  warning: "#fbbf24",
  warningSoft: "rgba(251, 191, 36, 0.18)",
  warningText: "#fcd34d",
  success: "#34d399",
  successSoft: "rgba(52, 211, 153, 0.18)",
  successText: "#6ee7b7",
  sky: "#38bdf8",
  skySoft: "rgba(56, 189, 248, 0.18)",
  skyText: "#7dd3fc",
  bgGradient: ["#121024", "#0e131f", "#141827"],
  orbPrimary: "rgba(139, 120, 246, 0.26)",
  orbSecondary: "rgba(56, 189, 248, 0.18)",
  orbAccent: "rgba(168, 85, 247, 0.18)",
  glassFill:
    Platform.OS === "android"
      ? "rgba(27, 32, 48, 0.78)"
      : "rgba(27, 32, 46, 0.62)",
  glassFillStrong:
    Platform.OS === "android"
      ? "rgba(22, 26, 40, 0.92)"
      : "rgba(24, 28, 42, 0.84)",
  glassBorder: "rgba(255, 255, 255, 0.16)",
  glassHighlight: "rgba(255, 255, 255, 0.28)",
  glassSheen: [
    "rgba(255, 255, 255, 0.14)",
    "rgba(255, 255, 255, 0.02)",
    "rgba(255, 255, 255, 0.07)",
  ],
  glassShadow: "rgba(0, 0, 0, 0.45)",
  brandGradient: ["#9583fb", "#5e48d2"],
};

export function getThemePalette(mode: QaUserThemeMode): ThemePalette {
  return mode === "dark" ? DARK_THEME : LIGHT_THEME;
}
