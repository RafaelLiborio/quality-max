import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Platform, useColorScheme } from "react-native";
import { AUTH_TOKEN_STORAGE_KEY, PUSH_TOKEN_STORAGE_KEY } from "@/config";
import {
  fetchMe,
  loginMobile,
  registerPushTokenApi,
  removePushTokenApi,
  updateThemePreferenceApi,
} from "@/api/client";
import { getThemePalette, type ThemePalette } from "@/theme";
import type { QaUserPublic, QaUserThemeMode } from "@/types";
import { registerForPushNotificationsAsync } from "@/utils/notifications";

interface AuthContextValue {
  token: string | null;
  user: QaUserPublic | null;
  loading: boolean;
  themeMode: QaUserThemeMode;
  palette: ThemePalette;
  pushToken: string | null;
  pushStatusLabel: string;
  signIn: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  setThemeMode: (mode: QaUserThemeMode) => Promise<void>;
  refreshPushRegistration: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<QaUserPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [themeMode, setThemeModeState] = useState<QaUserThemeMode>(
    systemScheme === "dark" ? "dark" : "light"
  );
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [pushStatusLabel, setPushStatusLabel] = useState<string>(
    "Aguardando verificação"
  );

  const syncPushTokenForUser = useCallback(async (authToken: string) => {
    const result = await registerForPushNotificationsAsync();
    if (result.token) {
      setPushToken(result.token);
      setPushStatusLabel("Ativo neste aparelho");
      await SecureStore.setItemAsync(PUSH_TOKEN_STORAGE_KEY, result.token).catch(
        () => {}
      );
      await registerPushTokenApi(authToken, {
        expo_push_token: result.token,
        platform: Platform.OS === "ios" ? "ios" : "android",
        device_name: Device.modelName || Device.deviceName || Platform.OS,
      }).catch(() => {});
    } else if (result.status === "simulator") {
      setPushStatusLabel("Indisponível em emulador/simulador");
    } else if (result.status === "denied") {
      setPushStatusLabel("Permissão negada no aparelho");
    } else {
      setPushStatusLabel(
        result.reason || "Disponível via build EAS / dispositivo físico"
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const storedToken = await SecureStore.getItemAsync(AUTH_TOKEN_STORAGE_KEY);
        if (!storedToken) return;
        const me = await fetchMe(storedToken);
        if (active && me.authenticated && me.user) {
          setToken(storedToken);
          setUser(me.user);
          setThemeModeState(me.user.theme_mode || "light");
          void syncPushTokenForUser(storedToken);
        } else {
          await SecureStore.deleteItemAsync(AUTH_TOKEN_STORAGE_KEY);
        }
      } catch {
        // Ignore stale token
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [syncPushTokenForUser]);

  const signIn = useCallback(
    async (email: string, password: string, rememberMe: boolean) => {
      const res = await loginMobile({
        email,
        password,
        remember_me: rememberMe,
      });
      setToken(res.token);
      setUser(res.user);
      setThemeModeState(res.user.theme_mode || "light");
      if (rememberMe) {
        await SecureStore.setItemAsync(AUTH_TOKEN_STORAGE_KEY, res.token);
      } else {
        await SecureStore.deleteItemAsync(AUTH_TOKEN_STORAGE_KEY).catch(() => {});
      }
      void syncPushTokenForUser(res.token);
    },
    [syncPushTokenForUser]
  );

  const signOut = useCallback(async () => {
    const activeToken = token;
    const savedPush =
      pushToken ||
      (await SecureStore.getItemAsync(PUSH_TOKEN_STORAGE_KEY).catch(() => null));
    if (activeToken) {
      await removePushTokenApi(activeToken, savedPush);
    }
    await SecureStore.deleteItemAsync(AUTH_TOKEN_STORAGE_KEY).catch(() => {});
    setToken(null);
    setUser(null);
    setPushToken(null);
  }, [token, pushToken]);

  const setThemeMode = useCallback(
    async (nextMode: QaUserThemeMode) => {
      setThemeModeState(nextMode);
      if (user) {
        setUser({ ...user, theme_mode: nextMode });
      }
      if (token) {
        await updateThemePreferenceApi(token, nextMode).catch(() => {});
      }
    },
    [token, user]
  );

  const refreshPushRegistration = useCallback(async () => {
    if (!token) return;
    await syncPushTokenForUser(token);
  }, [token, syncPushTokenForUser]);

  const palette = useMemo(() => getThemePalette(themeMode), [themeMode]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      loading,
      themeMode,
      palette,
      pushToken,
      pushStatusLabel,
      signIn,
      signOut,
      setThemeMode,
      refreshPushRegistration,
    }),
    [
      token,
      user,
      loading,
      themeMode,
      palette,
      pushToken,
      pushStatusLabel,
      signIn,
      signOut,
      setThemeMode,
      refreshPushRegistration,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider.");
  }
  return ctx;
}
