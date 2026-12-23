import React, { memo } from "react";
import { Tabs } from "expo-router";
import {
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

export const LiquidLimelightTabBar = memo(function LiquidLimelightTabBar({
  state,
  descriptors,
  navigation,
}: TabBarProps) {
  const { palette, themeMode } = useAuth();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, Platform.OS === "ios" ? 12 : 8);

  const visibleRoutes = state.routes.filter((route) => {
    const opts = descriptors[route.key]?.options as
      | { href?: string | null }
      | undefined;
    return opts?.href !== null;
  });

  const activeRouteKey = state.routes[state.index]?.key;

  return (
    <View
      style={[
        styles.barOuter,
        {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
          paddingBottom: bottomPad,
          shadowColor: palette.glassShadow,
          shadowOpacity: themeMode === "dark" ? 0.35 : 0.06,
        },
      ]}
    >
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
              accessibilityRole="tab"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              onPress={handlePress}
              onLongPress={handleLongPress}
              style={({ pressed }) => [
                styles.tabButton,
                pressed && styles.tabPressed,
              ]}
            >
              <View
                style={[
                  styles.activeTopLine,
                  {
                    backgroundColor: isFocused ? palette.brand : "transparent",
                  },
                ]}
              />

              <View
                style={[
                  styles.iconPill,
                  {
                    backgroundColor: isFocused
                      ? palette.brandSoft
                      : "transparent",
                  },
                ]}
              >
                {options.tabBarIcon?.({
                  focused: isFocused,
                  color,
                  size: 20,
                })}

                {badge !== undefined && badge !== null ? (
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: palette.danger,
                        borderColor: palette.surface,
                      },
                    ]}
                  >
                    <Text style={styles.badgeText}>{String(badge)}</Text>
                  </View>
                ) : null}
              </View>

              <Text
                numberOfLines={1}
                style={[
                  styles.tabLabel,
                  {
                    color,
                    fontWeight: isFocused ? "700" : "500",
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
  );
});

const styles = StyleSheet.create({
  barOuter: {
    borderTopWidth: 1,
    paddingTop: 0,
    shadowOffset: { width: 0, height: -2 },
    shadowRadius: 8,
    elevation: 6,
  },
  tabsRow: {
    flexDirection: "row",
    alignItems: "center",
    height: 58,
    paddingHorizontal: 4,
  },
  tabButton: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: 0,
  },
  tabPressed: {
    opacity: 0.72,
  },
  activeTopLine: {
    width: 28,
    height: 2.5,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    marginBottom: 6,
  },
  iconPill: {
    width: 44,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -3,
    right: 2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1.5,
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
