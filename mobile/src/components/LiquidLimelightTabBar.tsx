import React, { memo, useEffect, useRef, useState } from "react";
import { Tabs } from "expo-router";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  Polygon,
  Stop,
} from "react-native-svg";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/context/AuthContext";

type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>
>[0];

const BEAM_WIDTH = 72;
const BEAM_HEIGHT = 54;
const PILL_WIDTH = 42;
const DOCK_HORIZONTAL_PADDING = 6;

const LimelightBeam = memo(function LimelightBeam({
  brandColor,
  topOpacity,
}: {
  brandColor: string;
  topOpacity: string;
}) {
  return (
    <>
      <View
        style={[
          styles.limelightBar,
          {
            backgroundColor: brandColor,
            shadowColor: brandColor,
          },
        ]}
      />
      <Svg
        width={BEAM_WIDTH}
        height={BEAM_HEIGHT}
        viewBox={`0 0 ${BEAM_WIDTH} ${BEAM_HEIGHT}`}
      >
        <Defs>
          <SvgLinearGradient id="limelightBeam" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={brandColor} stopOpacity={topOpacity} />
            <Stop offset="100%" stopColor={brandColor} stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        <Polygon
          points={`15,0 57,0 ${BEAM_WIDTH - 2},${BEAM_HEIGHT} 2,${BEAM_HEIGHT}`}
          fill="url(#limelightBeam)"
        />
      </Svg>
    </>
  );
});

export const LiquidLimelightTabBar = memo(function LiquidLimelightTabBar({
  state,
  descriptors,
  navigation,
}: TabBarProps) {
  const { palette, themeMode } = useAuth();
  const insets = useSafeAreaInsets();
  const bottomMargin = Math.max(insets.bottom, 12);

  const [dockWidth, setDockWidth] = useState(0);
  const spotlightX = useRef(new Animated.Value(0)).current;
  const hasPositioned = useRef(false);

  const visibleRoutes = state.routes.filter((route) => {
    const opts = descriptors[route.key]?.options as
      | { href?: string | null }
      | undefined;
    return opts?.href !== null;
  });

  const activeRouteKey = state.routes[state.index]?.key;
  const activeVisibleIndex = Math.max(
    0,
    visibleRoutes.findIndex((r) => r.key === activeRouteKey)
  );

  useEffect(() => {
    if (dockWidth <= 0 || visibleRoutes.length === 0) return;

    const innerWidth = Math.max(0, dockWidth - DOCK_HORIZONTAL_PADDING * 2);
    const tabWidth = innerWidth / visibleRoutes.length;
    const targetX =
      DOCK_HORIZONTAL_PADDING +
      tabWidth * activeVisibleIndex +
      tabWidth / 2 -
      BEAM_WIDTH / 2;

    if (!hasPositioned.current) {
      spotlightX.setValue(targetX);
      hasPositioned.current = true;
      return;
    }

    Animated.spring(spotlightX, {
      toValue: targetX,
      useNativeDriver: true,
      damping: 18,
      stiffness: 240,
      mass: 0.72,
    }).start();
  }, [activeVisibleIndex, dockWidth, spotlightX, visibleRoutes.length]);

  const beamTopOpacity = themeMode === "dark" ? "0.42" : "0.26";

  return (
    <View
      style={[
        styles.dockOuter,
        {
          bottom: bottomMargin,
          shadowColor: palette.glassShadow,
        },
      ]}
    >
      <View
        onLayout={(event) => {
          const width = event.nativeEvent.layout.width;
          if (width > 0 && Math.abs(width - dockWidth) > 0.5) {
            setDockWidth(width);
          }
        }}
        style={[
          styles.dockClip,
          {
            borderColor: palette.glassBorder,
            backgroundColor: palette.glassFillStrong,
          },
        ]}
      >
        {Platform.OS === "ios" ? (
          <BlurView
            intensity={themeMode === "dark" ? 58 : 72}
            tint={themeMode === "dark" ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
        ) : null}

        <LinearGradient
          pointerEvents="none"
          colors={palette.glassSheen}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          style={[
            styles.dockHighlight,
            { backgroundColor: palette.glassHighlight },
          ]}
        />

        {dockWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            renderToHardwareTextureAndroid
            shouldRasterizeIOS
            style={[
              styles.limelightWrap,
              {
                transform: [{ translateX: spotlightX }],
              },
            ]}
          >
            <LimelightBeam
              brandColor={palette.brand}
              topOpacity={beamTopOpacity}
            />
          </Animated.View>
        )}

        <View style={styles.tabsRow}>
          {visibleRoutes.map((route) => {
            const descriptor = descriptors[route.key];
            const options = descriptor?.options ?? {};
            const isFocused = route.key === activeRouteKey;
            const label =
              typeof options.tabBarLabel === "string"
                ? options.tabBarLabel
                : typeof options.title === "string"
                  ? options.title
                  : route.name;

            const color = isFocused ? palette.brand : palette.textMuted;
            const badge = options.tabBarBadge;

            const handlePress = () => {
              const event = navigation.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            };

            const handleLongPress = () => {
              navigation.emit({
                type: "tabLongPress",
                target: route.key,
              });
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                onPress={handlePress}
                onLongPress={handleLongPress}
                style={({ pressed }) => [
                  styles.tabButton,
                  pressed && styles.tabPressed,
                ]}
              >
                <View style={styles.iconWrap}>
                  <View style={{ opacity: isFocused ? 1 : 0.45 }}>
                    {options.tabBarIcon?.({
                      focused: isFocused,
                      color,
                      size: 21,
                    })}
                  </View>

                  {badge !== undefined && badge !== null && (
                    <View
                      style={[
                        styles.badge,
                        { backgroundColor: palette.danger },
                      ]}
                    >
                      <Text style={styles.badgeText}>{String(badge)}</Text>
                    </View>
                  )}
                </View>

                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    {
                      color,
                      fontWeight: isFocused ? "800" : "600",
                      opacity: isFocused ? 1 : 0.68,
                    },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  dockOuter: {
    position: "absolute",
    left: 14,
    right: 14,
    height: 68,
    borderRadius: 28,
    elevation: Platform.OS === "android" ? 8 : 0,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 22,
  },
  dockClip: {
    flex: 1,
    borderRadius: 28,
    borderWidth: 1,
    overflow: "hidden",
  },
  dockHighlight: {
    position: "absolute",
    top: 0,
    left: 22,
    right: 22,
    height: 1,
    opacity: 0.9,
  },
  limelightWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    width: BEAM_WIDTH,
    alignItems: "center",
    zIndex: 5,
  },
  limelightBar: {
    width: PILL_WIDTH,
    height: 4.5,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.55,
    shadowRadius: 8,
  },
  tabsRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: DOCK_HORIZONTAL_PADDING,
    zIndex: 10,
  },
  tabButton: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 7,
    paddingBottom: 5,
  },
  tabPressed: {
    transform: [{ scale: 0.94 }],
  },
  iconWrap: {
    width: 34,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -6,
    minWidth: 17,
    height: 17,
    borderRadius: 99,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: "#ffffff",
    fontSize: 9.5,
    fontWeight: "800",
    lineHeight: 11,
  },
  tabLabel: {
    fontSize: 10.5,
    marginTop: 2,
  },
});
