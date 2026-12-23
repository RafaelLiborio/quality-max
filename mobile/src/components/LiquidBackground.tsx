import React, { memo } from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/context/AuthContext";

export const LiquidBackground = memo(function LiquidBackground({
  children,
}: {
  children: React.ReactNode;
}) {
  const { palette, themeMode } = useAuth();
  const topTint =
    themeMode === "dark" ? "rgba(255,255,255,0.02)" : "rgba(15,23,42,0.015)";

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <LinearGradient
        pointerEvents="none"
        colors={[topTint, "transparent"]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.topWash}
      />
      {children}
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topWash: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 160,
  },
});
