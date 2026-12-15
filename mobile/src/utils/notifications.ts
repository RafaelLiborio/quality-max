import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface PushRegistrationResult {
  token: string | null;
  kind?: "fcm" | "expo";
  status: "granted" | "denied" | "simulator" | "unavailable";
  reason?: string;
}

export async function registerForPushNotificationsAsync(): Promise<PushRegistrationResult> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Quality Max Alertas",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#4C38AB",
    });
  }

  if (!Device.isDevice) {
    return {
      token: null,
      status: "simulator",
      reason:
        "Emuladores/simuladores não recebem Push nativo; use um celular físico.",
    };
  }

  try {
    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== "granted") {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== "granted") {
      return {
        token: null,
        status: "denied",
        reason:
          "Permissão de notificações não concedida nas configurações do aparelho.",
      };
    }

    // 1. Tenta token nativo do aparelho (FCM no Android quando google-services.json esta presente)
    try {
      const deviceToken = await Notifications.getDevicePushTokenAsync();
      if (typeof deviceToken?.data === "string" && deviceToken.data.trim()) {
        return {
          token: deviceToken.data.trim(),
          kind: "fcm",
          status: "granted",
        };
      }
    } catch {
      // Continua para fallback Expo Push Token
    }

    // 2. Fallback para Expo Go / EAS projectId
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    const pushToken = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );

    if (pushToken?.data) {
      return {
        token: pushToken.data,
        kind: "expo",
        status: "granted",
      };
    }

    return {
      token: null,
      status: "unavailable",
      reason:
        "Push Firebase ainda não vinculado neste APK (adicione google-services.json).",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return {
      token: null,
      status: "unavailable",
      reason: /FirebaseApp/i.test(msg)
        ? "Aguardando google-services.json do Firebase neste APK para ativar Push instantâneo."
        : msg || "Não foi possível registrar Push neste aparelho.",
    };
  }
}
