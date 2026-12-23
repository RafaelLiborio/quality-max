import React, { memo } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useAuth } from "@/context/AuthContext";

interface LiquidButtonProps {
  label: string;
  onPress: () => void;
  icon?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "md" | "sm";
  style?: StyleProp<ViewStyle>;
}

export const LiquidButton = memo(function LiquidButton({
  label,
  onPress,
  icon,
  loading = false,
  disabled = false,
  variant = "primary",
  size = "md",
  style,
}: LiquidButtonProps) {
  const { palette } = useAuth();
  const isDisabled = disabled || loading;

  const containerStyle: ViewStyle =
    variant === "secondary"
      ? {
          backgroundColor: palette.surfaceMuted,
          borderColor: palette.border,
          borderWidth: 1,
        }
      : variant === "danger"
        ? {
            backgroundColor: palette.dangerSoft,
            borderColor: palette.danger + "45",
            borderWidth: 1,
          }
        : variant === "ghost"
          ? {
              backgroundColor: "transparent",
              borderColor: "transparent",
              borderWidth: 0,
            }
          : {
              backgroundColor: palette.brand,
              borderColor: palette.brand,
              borderWidth: 1,
            };

  const textColor =
    variant === "secondary"
      ? palette.text
      : variant === "danger"
        ? palette.dangerText
        : variant === "ghost"
          ? palette.brand
          : "#ffffff";

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      disabled={isDisabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.base,
        size === "sm" ? styles.sizeSm : styles.sizeMd,
        containerStyle,
        { opacity: isDisabled ? 0.58 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {icon}
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              size === "sm" ? styles.labelSm : styles.labelMd,
              { color: textColor },
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  base: {
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  sizeMd: {
    minHeight: 46,
  },
  sizeSm: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  label: {
    fontWeight: "700",
    letterSpacing: 0.1,
  },
  labelMd: {
    fontSize: 14.5,
  },
  labelSm: {
    fontSize: 13,
  },
});
