import type { QaUserAccentColor, QaUserThemeMode } from "@/types";

export interface AccentPreset {
  id: QaUserAccentColor;
  label: string;
  swatch: string;
  light: {
    brand: string;
    brandHover: string;
    brandSoft: string;
    railBg: string;
    brandGradient: [string, string];
  };
  dark: {
    brand: string;
    brandHover: string;
    brandSoft: string;
    railBg: string;
    brandGradient: [string, string];
  };
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: "purple",
    label: "Roxo GMax",
    swatch: "#4c38ab",
    light: {
      brand: "#4c38ab",
      brandHover: "#3d2b8f",
      brandSoft: "rgba(76, 56, 171, 0.11)",
      railBg: "#4c38ab",
      brandGradient: ["#5b45c7", "#4c38ab"],
    },
    dark: {
      brand: "#8b78f6",
      brandHover: "#a293f9",
      brandSoft: "rgba(139, 120, 246, 0.18)",
      railBg: "#271d54",
      brandGradient: ["#8b78f6", "#6b57e0"],
    },
  },
  {
    id: "blue",
    label: "Azul GerenteMax",
    swatch: "#0052a5",
    light: {
      brand: "#0052a5",
      brandHover: "#003f82",
      brandSoft: "rgba(0, 82, 165, 0.11)",
      railBg: "#0052a5",
      brandGradient: ["#0066cc", "#0052a5"],
    },
    dark: {
      brand: "#3b93ec",
      brandHover: "#60a5fa",
      brandSoft: "rgba(59, 147, 236, 0.18)",
      railBg: "#123458",
      brandGradient: ["#3b93ec", "#1d74d1"],
    },
  },
  {
    id: "emerald",
    label: "Esmeralda",
    swatch: "#059669",
    light: {
      brand: "#059669",
      brandHover: "#047857",
      brandSoft: "rgba(5, 150, 105, 0.11)",
      railBg: "#059669",
      brandGradient: ["#10b981", "#059669"],
    },
    dark: {
      brand: "#34d399",
      brandHover: "#6ee7b7",
      brandSoft: "rgba(52, 211, 153, 0.18)",
      railBg: "#0e3c2f",
      brandGradient: ["#34d399", "#10b981"],
    },
  },
  {
    id: "slate",
    label: "Grafite",
    swatch: "#334155",
    light: {
      brand: "#334155",
      brandHover: "#1e293b",
      brandSoft: "rgba(51, 65, 85, 0.11)",
      railBg: "#334155",
      brandGradient: ["#475569", "#334155"],
    },
    dark: {
      brand: "#94a3b8",
      brandHover: "#cbd5e1",
      brandSoft: "rgba(148, 163, 184, 0.18)",
      railBg: "#27303f",
      brandGradient: ["#94a3b8", "#64748b"],
    },
  },
];

export function normalizeAccentColor(value?: string | null): QaUserAccentColor {
  if (value === "blue" || value === "emerald" || value === "slate") {
    return value;
  }
  return "purple";
}

export interface ThemePalette {
  mode: QaUserThemeMode;
  accent: QaUserAccentColor;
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
  // Backward-compatible visual tokens mapped to crisp Quality Max Web surfaces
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

const LIGHT_BASE = {
  mode: "light" as const,
  bg: "#f6f7f9",
  surface: "#ffffff",
  surfaceMuted: "#f1f4f9",
  border: "#e2e7f0",
  text: "#181a20",
  textMuted: "#646e82",
  danger: "#e11d48",
  dangerSoft: "rgba(225, 29, 72, 0.10)",
  dangerText: "#be123c",
  warning: "#d97706",
  warningSoft: "rgba(217, 119, 6, 0.11)",
  warningText: "#b45309",
  success: "#059669",
  successSoft: "rgba(5, 150, 105, 0.10)",
  successText: "#047857",
  sky: "#0284c7",
  skySoft: "rgba(2, 132, 199, 0.10)",
  skyText: "#0369a1",
  bgGradient: ["#f6f7f9", "#f6f7f9", "#f6f7f9"] as [string, string, string],
  orbPrimary: "transparent",
  orbSecondary: "transparent",
  orbAccent: "transparent",
  glassFill: "#ffffff",
  glassFillStrong: "#ffffff",
  glassBorder: "#e2e7f0",
  glassHighlight: "transparent",
  glassSheen: ["transparent", "transparent", "transparent"] as [
    string,
    string,
    string,
  ],
  glassShadow: "rgba(15, 23, 42, 0.06)",
};

const DARK_BASE = {
  mode: "dark" as const,
  bg: "#12141a",
  surface: "#1b1e27",
  surfaceMuted: "#242834",
  border: "#2e3445",
  text: "#f3f5f9",
  textMuted: "#98a2b3",
  danger: "#fb7185",
  dangerSoft: "rgba(251, 113, 133, 0.16)",
  dangerText: "#fda4af",
  warning: "#fbbf24",
  warningSoft: "rgba(251, 191, 36, 0.16)",
  warningText: "#fcd34d",
  success: "#34d399",
  successSoft: "rgba(52, 211, 153, 0.16)",
  successText: "#6ee7b7",
  sky: "#38bdf8",
  skySoft: "rgba(56, 189, 248, 0.16)",
  skyText: "#7dd3fc",
  bgGradient: ["#12141a", "#12141a", "#12141a"] as [string, string, string],
  orbPrimary: "transparent",
  orbSecondary: "transparent",
  orbAccent: "transparent",
  glassFill: "#1b1e27",
  glassFillStrong: "#1f2330",
  glassBorder: "#2e3445",
  glassHighlight: "transparent",
  glassSheen: ["transparent", "transparent", "transparent"] as [
    string,
    string,
    string,
  ],
  glassShadow: "rgba(0, 0, 0, 0.40)",
};

export function getThemePalette(
  mode: QaUserThemeMode,
  accent: QaUserAccentColor = "purple"
): ThemePalette {
  const safeAccent = normalizeAccentColor(accent);
  const preset =
    ACCENT_PRESETS.find((p) => p.id === safeAccent) ?? ACCENT_PRESETS[0];
  const base = mode === "dark" ? DARK_BASE : LIGHT_BASE;
  const accentTokens = mode === "dark" ? preset.dark : preset.light;
  return {
    ...base,
    accent: safeAccent,
    ...accentTokens,
  };
}

export const LIGHT_THEME: ThemePalette = getThemePalette("light", "purple");
export const DARK_THEME: ThemePalette = getThemePalette("dark", "purple");
