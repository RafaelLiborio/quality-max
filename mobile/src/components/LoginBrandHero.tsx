import React, { useEffect, useRef } from "react";
import { Animated, Easing, Image, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useAuth } from "@/context/AuthContext";
import { getBrandLogoSource } from "@/utils/brandAssets";

interface LoginBrandHeroProps {
  authenticating?: boolean;
  succeeded?: boolean;
}

const ORBIT_SIZE = 108;

export function LoginBrandHero({
  authenticating = false,
  succeeded = false,
}: LoginBrandHeroProps) {
  const { palette, themeMode, accentColor } = useAuth();
  const iconSrc = getBrandLogoSource(accentColor, themeMode);

  const orbitRotate = useRef(new Animated.Value(0)).current;
  const pulseScale = useRef(new Animated.Value(0.92)).current;
  const pulseOpacity = useRef(new Animated.Value(0.32)).current;

  const iconScale = useRef(new Animated.Value(0.72)).current;
  const iconOpacity = useRef(new Animated.Value(0)).current;
  const wordmarkOpacity = useRef(new Animated.Value(0)).current;
  const wordmarkY = useRef(new Animated.Value(10)).current;

  // Entrada coreografada do emblema + wordmark
  useEffect(() => {
    const entrance = Animated.parallel([
      Animated.spring(iconScale, {
        toValue: 1,
        damping: 14,
        stiffness: 170,
        useNativeDriver: true,
      }),
      Animated.timing(iconOpacity, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(110),
        Animated.parallel([
          Animated.timing(wordmarkOpacity, {
            toValue: 1,
            duration: 340,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(wordmarkY, {
            toValue: 0,
            duration: 340,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [iconOpacity, iconScale, wordmarkOpacity, wordmarkY]);

  // Rotação contínua suave do anel orbital
  useEffect(() => {
    orbitRotate.setValue(0);
    const orbitLoop = Animated.loop(
      Animated.timing(orbitRotate, {
        toValue: 1,
        duration: authenticating ? 4200 : 14000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    orbitLoop.start();
    return () => orbitLoop.stop();
  }, [authenticating, orbitRotate]);

  // Pulso concêntrico sutil de verificação QA
  useEffect(() => {
    pulseScale.setValue(0.92);
    pulseOpacity.setValue(0.32);
    const cycleDuration = authenticating ? 1150 : 2600;
    const pulseLoop = Animated.loop(
      Animated.parallel([
        Animated.timing(pulseScale, {
          toValue: 1.38,
          duration: cycleDuration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(pulseOpacity, {
          toValue: 0,
          duration: cycleDuration,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [authenticating, pulseOpacity, pulseScale]);

  const spin = orbitRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const ringColor = succeeded ? palette.success : palette.brand;

  return (
    <View style={styles.container}>
      <View style={styles.emblemStage}>
        {/* Pulso expansivo de fundo */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulseRing,
            {
              borderColor: ringColor,
              opacity: pulseOpacity,
              transform: [{ scale: pulseScale }],
            },
          ]}
        />

        {/* Anel orbital tracejado girando */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.orbitWrap,
            {
              opacity: authenticating ? 0.85 : 0.45,
              transform: [{ rotate: spin }],
            },
          ]}
        >
          <Svg width={ORBIT_SIZE} height={ORBIT_SIZE} viewBox="0 0 108 108">
            <Circle
              cx={54}
              cy={54}
              r={49}
              stroke={ringColor}
              strokeWidth={1.75}
              strokeDasharray="18 10"
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        </Animated.View>

        {/* Base circular sutil do ícone */}
        <Animated.View
          style={[
            styles.iconCircle,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              opacity: iconOpacity,
              transform: [{ scale: iconScale }],
            },
          ]}
        >
          <Image source={iconSrc} style={styles.icon} resizeMode="contain" />
        </Animated.View>
      </View>

      <Animated.View
        style={[
          styles.wordmarkGroup,
          {
            opacity: wordmarkOpacity,
            transform: [{ translateY: wordmarkY }],
          },
        ]}
      >
        <View style={styles.wordmarkTextWrap}>
          <Text
            numberOfLines={1}
            style={[styles.wordmarkTitle, { color: palette.text }]}
          >
            Quality
            <Text style={[styles.italicAccent, { color: ringColor }]}>
              Max
            </Text>
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.wordmarkSubtitle, { color: palette.textMuted }]}
          >
            QUALITY ASSURANCE
          </Text>
        </View>

        <View
          style={[
            styles.badge,
            {
              backgroundColor: succeeded
                ? palette.successSoft
                : palette.brandSoft,
              borderColor: succeeded
                ? palette.success + "45"
                : palette.border,
            },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              {
                color: succeeded ? palette.successText : palette.brand,
              },
            ]}
          >
            {succeeded
              ? "ACESSO LIBERADO"
              : authenticating
                ? "AUTENTICANDO..."
                : "QUALITY MAX MOBILE"}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    gap: 10,
  },
  emblemStage: {
    width: ORBIT_SIZE,
    height: ORBIT_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  pulseRing: {
    position: "absolute",
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 2,
  },
  orbitWrap: {
    position: "absolute",
    width: ORBIT_SIZE,
    height: ORBIT_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  icon: {
    width: 56,
    height: 56,
  },
  wordmarkGroup: {
    alignItems: "center",
    gap: 8,
  },
  wordmarkTextWrap: {
    alignItems: "center",
    gap: 2,
  },
  wordmarkTitle: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.6,
    lineHeight: 34,
  },
  italicAccent: {
    fontStyle: "italic",
    fontWeight: "800",
  },
  wordmarkSubtitle: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2.3,
  },
  badge: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.9,
  },
});
