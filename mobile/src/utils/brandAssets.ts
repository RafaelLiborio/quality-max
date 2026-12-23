import type { ImageSourcePropType } from "react-native";
import type { QaUserAccentColor, QaUserThemeMode } from "@/types";

const LOGOS: Record<
  QaUserAccentColor,
  { light: ImageSourcePropType; dark: ImageSourcePropType }
> = {
  purple: {
    light: require("../../assets/logos/gmax-purple.png"),
    dark: require("../../assets/logos/gmax-purple-dark.png"),
  },
  blue: {
    light: require("../../assets/logos/gmax-blue.png"),
    dark: require("../../assets/logos/gmax-blue-dark.png"),
  },
  emerald: {
    light: require("../../assets/logos/gmax-emerald.png"),
    dark: require("../../assets/logos/gmax-emerald-dark.png"),
  },
  slate: {
    light: require("../../assets/logos/gmax-slate.png"),
    dark: require("../../assets/logos/gmax-slate-dark.png"),
  },
};

export function getBrandLogoSource(
  accent: QaUserAccentColor,
  mode: QaUserThemeMode
): ImageSourcePropType {
  const entry = LOGOS[accent] ?? LOGOS.purple;
  return mode === "dark" ? entry.dark : entry.light;
}
