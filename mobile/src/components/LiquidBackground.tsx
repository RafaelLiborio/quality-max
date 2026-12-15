import React, { memo } from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/context/AuthContext";

export const LiquidBackground = memo(function LiquidBackground({
  children,
}: {
  children: React.ReactNode;
}) {
  const { palette } = useAuth();

  return (
    <View style={styles.root}>
      {/* Static backdrop cached in GPU texture layer on Android/iOS */}
      <View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        shouldRasterizeIOS
        style={StyleSheet.absoluteFill}
      >
        <LinearGradient
          colors={palette.bgGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        <View
          style={[
            styles.orbTopLeft,
            { backgroundColor: palette.orbPrimary },
          ]}
        />
        <View
          style={[
            styles.orbMidRight,
            { backgroundColor: palette.orbSecondary },
          ]}
        />
        <View
          style={[
            styles.orbBottomLeft,
            { backgroundColor: palette.orbAccent },
          ]}
        />
      </View>

      {children}
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  orbTopLeft: {
    position: "absolute",
    top: -90,
    left: -70,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  orbMidRight: {
    position: "absolute",
    top: "34%",
    right: -110,
    width: 290,
    height: 290,
    borderRadius: 145,
  },
  orbBottomLeft: {
    position: "absolute",
    bottom: -80,
    left: -40,
    width: 260,
    height: 260,
    borderRadius: 130,
  },
});
