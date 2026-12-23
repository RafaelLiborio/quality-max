import React, { memo } from "react";
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useAuth } from "@/context/AuthContext";

interface GlassSurfaceProps {
  children: React.ReactNode;
  radius?: number;
  intensity?: number;
  tintColor?: string;
  borderColor?: string;
  accentTopColor?: string;
  strong?: boolean;
  liveBlur?: boolean;
  sheen?: boolean;
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export const GlassSurface = memo(function GlassSurface({
  children,
  radius = 14,
  tintColor,
  borderColor,
  accentTopColor,
  strong = false,
  elevated = false,
  style,
  contentStyle,
}: GlassSurfaceProps) {
  const { palette, themeMode } = useAuth();
  const fill =
    tintColor ?? (strong ? palette.glassFillStrong : palette.surface);
  const effectiveBorder = borderColor ?? palette.border;

  return (
    <View
      style={[
        styles.shadowWrap,
        elevated
          ? Platform.OS === "android"
            ? styles.androidElevated
            : {
                shadowOpacity: themeMode === "dark" ? 0.32 : 0.10,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 4 },
              }
          : Platform.OS === "android"
            ? styles.androidFlat
            : {
                shadowOpacity: themeMode === "dark" ? 0.18 : 0.05,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
              },
        {
          borderRadius: radius,
          shadowColor: palette.glassShadow,
        },
        style,
      ]}
    >
      <View
        style={[
          styles.clipWrap,
          {
            borderRadius: radius,
            borderColor: effectiveBorder,
            backgroundColor: fill,
          },
        ]}
      >
        {accentTopColor ? (
          <View
            pointerEvents="none"
            style={[styles.accentTopBar, { backgroundColor: accentTopColor }]}
          />
        ) : null}
        <View style={[styles.content, contentStyle]}>{children}</View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  shadowWrap: {
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  androidFlat: {
    elevation: 1,
  },
  androidElevated: {
    elevation: 4,
  },
  clipWrap: {
    overflow: "hidden",
    borderWidth: 1,
  },
  accentTopBar: {
    height: 3,
    width: "100%",
  },
  content: {
    position: "relative",
  },
});
