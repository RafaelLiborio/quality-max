import React, { useEffect } from "react";
import * as Notifications from "expo-notifications";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { DataProvider } from "@/context/DataContext";
import { ToastProvider } from "@/context/ToastContext";

function RootNavigator() {
  const { user, loading, themeMode, palette, loginTransitioning } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const inLogin = segments[0] === "login";
    if (!user && !inLogin) {
      router.replace("/login");
    } else if (user && inLogin && !loginTransitioning) {
      router.replace("/(tabs)");
    }
  }, [loading, user, segments, router, loginTransitioning]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const cardId = response.notification.request.content.data?.card_id;
        if (typeof cardId === "string" && cardId.trim() && user) {
          router.push(`/card/${encodeURIComponent(cardId.trim())}`);
        }
      }
    );
    return () => sub.remove();
  }, [router, user]);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: palette.bg,
        }}
      >
        <ActivityIndicator size="large" color={palette.brand} />
      </View>
    );
  }

  return (
    <>
      <StatusBar
        style={themeMode === "dark" ? "light" : "dark"}
        backgroundColor={palette.bg}
      />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bg },
        }}
      >
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="card/[id]" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ToastProvider>
          <DataProvider>
            <RootNavigator />
          </DataProvider>
        </ToastProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
