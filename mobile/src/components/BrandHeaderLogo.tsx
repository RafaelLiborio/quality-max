import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { getBrandLogoSource } from "@/utils/brandAssets";

export function BrandHeaderLogo({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { palette, themeMode, accentColor } = useAuth();
  const iconSrc = getBrandLogoSource(accentColor, themeMode);

  if (compact) {
    return (
      <View style={styles.compactRow}>
        <Image source={iconSrc} style={styles.compactIcon} resizeMode="contain" />
        <View style={styles.wordmarkTextCol}>
          <Text
            numberOfLines={1}
            style={[styles.compactWordmarkTitle, { color: palette.text }]}
          >
            Quality
            <Text style={[styles.italicAccent, { color: palette.brand }]}>
              Max
            </Text>
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.compactSubtitle, { color: palette.textMuted }]}
          >
            QUALITY ASSURANCE
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.fullContainer}>
      <Image source={iconSrc} style={styles.fullIcon} resizeMode="contain" />
      <View style={styles.fullWordmarkWrap}>
        <Text
          numberOfLines={1}
          style={[styles.fullWordmarkTitle, { color: palette.text }]}
        >
          Quality
          <Text style={[styles.italicAccent, { color: palette.brand }]}>
            Max
          </Text>
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.fullSubtitle, { color: palette.textMuted }]}
        >
          QUALITY ASSURANCE
        </Text>
      </View>
      <View
        style={[
          styles.devBadge,
          { backgroundColor: palette.brandSoft, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.devBadgeText, { color: palette.brand }]}>
          MOBILE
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
    width: 34,
    height: 34,
  },
  wordmarkTextCol: {
    justifyContent: "center",
    gap: 1,
  },
  compactWordmarkTitle: {
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.4,
    lineHeight: 20,
  },
  compactSubtitle: {
    fontSize: 7.5,
    fontWeight: "700",
    letterSpacing: 1.5,
    lineHeight: 9,
  },
  fullContainer: {
    alignItems: "center",
    gap: 8,
  },
  fullIcon: {
    width: 72,
    height: 72,
  },
  fullWordmarkWrap: {
    alignItems: "center",
    gap: 2,
  },
  fullWordmarkTitle: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    lineHeight: 32,
  },
  fullSubtitle: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2.2,
  },
  italicAccent: {
    fontStyle: "italic",
    fontWeight: "800",
  },
  devBadge: {
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  devBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.9,
  },
});
