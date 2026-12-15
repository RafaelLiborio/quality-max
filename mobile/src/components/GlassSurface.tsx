import React, { memo } from "react";
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/context/AuthContext";

interface GlassSurfaceProps {
  children: React.ReactNode;
  radius?: number;
  intensity?: number;
  tintColor?: string;
  borderColor?: string;
  strong?: boolean;
  liveBlur?: boolean;
  sheen?: boolean;
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export const GlassSurface = memo(function GlassSurface({
  children,
  radius = 20,
  intensity,
  tintColor,
  borderColor,
  strong = false,
  liveBlur = false,
  sheen = true,
  elevated = false,
  style,
  contentStyle,
}: GlassSurfaceProps) {
  const { palette, themeMode } = useAuth();
  const effectiveIntensity = intensity ?? (themeMode === "dark" ? 42 : 55);
  const fill =
    tintColor ?? (strong ? palette.glassFillStrong : palette.glassFill);
  const effectiveBorder = borderColor ?? palette.glassBorder;
  const shouldUseBlur = Platform.OS === "ios" && liveBlur;

  return (
    <View
      style={[
        styles.shadowWrap,
        Platform.OS === "android" && !elevated ? styles.noAndroidElevation : null,
        Platform.OS === "android" && elevated ? styles.androidElevation : null,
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
        {shouldUseBlur ? (
          <BlurView
            intensity={effectiveIntensity}
            tint={themeMode === "dark" ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
        ) : null}

        {/* Diagonal specular liquid refraction sheen */}
        {sheen ? (
          <LinearGradient
            pointerEvents="none"
            colors={palette.glassSheen}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : null}

        {/* Crisp top specular edge */}
        <View
          pointerEvents="none"
          style={[
            styles.topHighlight,
            { backgroundColor: palette.glassHighlight },
          ]}
        />

        <View style={[styles.content, contentStyle]}>{children}</View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  shadowWrap: {
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
  },
  noAndroidElevation: {
    elevation: 0,
  },
  androidElevation: {
    elevation: 6,
  },
  clipWrap: {
    overflow: "hidden",
    borderWidth: 1,
  },
  topHighlight: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 14,
    height: 1,
    opacity: 0.75,
  },
  content: {
    position: "relative",
  },
});
