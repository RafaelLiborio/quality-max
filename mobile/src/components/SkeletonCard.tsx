import React, { memo, useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useAuth } from "@/context/AuthContext";

function PulseBlock({
  height,
  width = "100%",
  radius = 8,
  color,
  opacity,
}: {
  height: number;
  width?: number | `${number}%`;
  radius?: number;
  color: string;
  opacity: Animated.Value;
}) {
  return (
    <Animated.View
      style={{
        height,
        width,
        borderRadius: radius,
        backgroundColor: color,
        opacity,
      }}
    />
  );
}

function usePulse(): Animated.Value {
  const opacity = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return opacity;
}

export const SkeletonKpiGrid = memo(function SkeletonKpiGrid() {
  const { palette } = useAuth();
  const opacity = usePulse();

  return (
    <View style={styles.kpiGrid}>
      {[0, 1, 2, 3].map((idx) => (
        <View
          key={idx}
          style={[
            styles.kpiCard,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <PulseBlock
            height={12}
            width="58%"
            color={palette.surfaceMuted}
            opacity={opacity}
          />
          <PulseBlock
            height={28}
            width="38%"
            color={palette.surfaceMuted}
            opacity={opacity}
          />
          <PulseBlock
            height={10}
            width="72%"
            color={palette.surfaceMuted}
            opacity={opacity}
          />
        </View>
      ))}
    </View>
  );
});

export const SkeletonCardList = memo(function SkeletonCardList({
  count = 3,
}: {
  count?: number;
}) {
  const { palette } = useAuth();
  const opacity = usePulse();

  return (
    <View style={styles.list}>
      {Array.from({ length: count }).map((_, idx) => (
        <View
          key={idx}
          style={[
            styles.card,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <View style={styles.row}>
            <PulseBlock
              height={20}
              width="28%"
              radius={6}
              color={palette.surfaceMuted}
              opacity={opacity}
            />
            <PulseBlock
              height={20}
              width="24%"
              radius={6}
              color={palette.surfaceMuted}
              opacity={opacity}
            />
          </View>
          <PulseBlock
            height={16}
            width="88%"
            color={palette.surfaceMuted}
            opacity={opacity}
          />
          <PulseBlock
            height={12}
            width="64%"
            color={palette.surfaceMuted}
            opacity={opacity}
          />
          <View style={[styles.row, { marginTop: 4 }]}>
            <PulseBlock
              height={12}
              width="34%"
              color={palette.surfaceMuted}
              opacity={opacity}
            />
            <PulseBlock
              height={18}
              width="24%"
              radius={9}
              color={palette.surfaceMuted}
              opacity={opacity}
            />
          </View>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  kpiCard: {
    flexBasis: "48%",
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  list: {
    gap: 10,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
});
