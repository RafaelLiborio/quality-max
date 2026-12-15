import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/context/AuthContext";

const LOGO_LIGHT = require("../../assets/logo-light.png");
const LOGO_DARK = require("../../assets/logo-dark.png");
const WORDMARK_LIGHT = require("../../assets/wordmark-light.png");
const WORDMARK_DARK = require("../../assets/wordmark-dark.png");

export function BrandHeaderLogo({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { palette, themeMode } = useAuth();
  const iconSrc = themeMode === "dark" ? LOGO_DARK : LOGO_LIGHT;
  const wordmarkSrc = themeMode === "dark" ? WORDMARK_DARK : WORDMARK_LIGHT;

  if (compact) {
    return (
      <View style={styles.compactRow}>
        <Image source={iconSrc} style={styles.compactIcon} resizeMode="contain" />
        <Image
          source={wordmarkSrc}
          style={styles.compactWordmark}
          resizeMode="contain"
        />
      </View>
    );
  }

  return (
    <View style={styles.fullContainer}>
      <Image source={iconSrc} style={styles.fullIcon} resizeMode="contain" />
      <Image
        source={wordmarkSrc}
        style={styles.fullWordmark}
        resizeMode="contain"
      />
      <View
        style={[
          styles.devBadge,
          { backgroundColor: palette.brandSoft, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.devBadgeText, { color: palette.brand }]}>
          MOBILE DEV
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  compactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  compactIcon: {
    width: 30,
    height: 30,
  },
  compactWordmark: {
    width: 112,
    height: 26,
  },
  fullContainer: {
    alignItems: "center",
    gap: 8,
  },
  fullIcon: {
    width: 72,
    height: 72,
  },
  fullWordmark: {
    width: 210,
    height: 46,
  },
  devBadge: {
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  devBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
});
