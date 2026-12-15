import React from "react";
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
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export function GlassSurface({
  children,
  radius = 20,
  intensity,
  tintColor,
  borderColor,
  strong = false,
  style,
  contentStyle,
}: GlassSurfaceProps) {
  const { palette, themeMode } = useAuth();
  const effectiveIntensity =
    intensity ?? (themeMode === "dark" ? 42 : 55);
  const fill =
    tintColor ?? (strong ? palette.glassFillStrong : palette.glassFill);
  const effectiveBorder = borderColor ?? palette.glassBorder;

  return (
    <View
      style={[
        styles.shadowWrap,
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
          },
        ]}
      >
        <BlurView
          intensity={effectiveIntensity}
          tint={themeMode === "dark" ? "dark" : "light"}
          experimentalBlurMethod={
            Platform.OS === "android" ? "dimezisBlurView" : "none"
          }
          style={StyleSheet.absoluteFill}
        />

        {/* Translucent glass tint layer */}
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: fill }]}
        />

        {/* Diagonal specular liquid refraction sheen */}
        <LinearGradient
          pointerEvents="none"
          colors={palette.glassSheen}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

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
}

const styles = StyleSheet.create({
  shadowWrap: {
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 5,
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
