import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Platform, useColorScheme } from "react-native";
import {
  ACCENT_STORAGE_KEY,
  AUTH_TOKEN_STORAGE_KEY,
  PUSH_TOKEN_STORAGE_KEY,
  THEME_STORAGE_KEY,
  USER_CACHE_STORAGE_KEY,
} from "@/config";
import {
  ApiError,
  fetchMe,
  loginMobile,
  registerPushTokenApi,
  removePushTokenApi,
  setUnauthorizedHandler,
  updateUserPreferencesApi,
} from "@/api/client";
import {
  getThemePalette,
  normalizeAccentColor,
  type ThemePalette,
} from "@/theme";
import type {
  QaUserAccentColor,
  QaUserPublic,
  QaUserThemeMode,
} from "@/types";
import { registerForPushNotificationsAsync } from "@/utils/notifications";

interface AuthContextValue {
  token: string | null;
  user: QaUserPublic | null;
  loading: boolean;
  themeMode: QaUserThemeMode;
  accentColor: QaUserAccentColor;
  palette: ThemePalette;
  pushToken: string | null;
  pushStatusLabel: string;
  sessionNotice: string | null;
  loginTransitioning: boolean;
  setLoginTransitioning: (value: boolean) => void;
  clearSessionNotice: () => void;
  signIn: (
    email: string,
    password: string,
    rememberMe: boolean
  ) => Promise<QaUserPublic>;
  signOut: () => Promise<void>;
  setThemeMode: (mode: QaUserThemeMode) => Promise<void>;
  setAccentColor: (color: QaUserAccentColor) => Promise<void>;
  updateProfile: (patch: {
    full_name?: string;
    job_title?: string;
  }) => Promise<QaUserPublic>;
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
  const [accentColor, setAccentColorState] =
    useState<QaUserAccentColor>("purple");
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [pushStatusLabel, setPushStatusLabel] = useState<string>(
    "Aguardando verificação"
  );
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [loginTransitioning, setLoginTransitioning] = useState(false);

  const signingOutRef = useRef(false);

  const clearSessionNotice = useCallback(() => setSessionNotice(null), []);

  const persistUserSnapshot = useCallback(async (nextUser: QaUserPublic) => {
    await SecureStore.setItemAsync(
      USER_CACHE_STORAGE_KEY,
      JSON.stringify(nextUser)
    ).catch(() => {});
    await SecureStore.setItemAsync(
      THEME_STORAGE_KEY,
      nextUser.theme_mode || "light"
    ).catch(() => {});
    await SecureStore.setItemAsync(
      ACCENT_STORAGE_KEY,
      normalizeAccentColor(nextUser.accent_color)
    ).catch(() => {});
  }, []);

  const syncPushTokenForUser = useCallback(async (authToken: string) => {
    const result = await registerForPushNotificationsAsync();
    if (result.token) {
      setPushToken(result.token);
      setPushStatusLabel("Ativo neste aparelho");
      await SecureStore.setItemAsync(
        PUSH_TOKEN_STORAGE_KEY,
        result.token
      ).catch(() => {});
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
    setUnauthorizedHandler(() => {
      if (signingOutRef.current) return;
      signingOutRef.current = true;
      void (async () => {
        await SecureStore.deleteItemAsync(AUTH_TOKEN_STORAGE_KEY).catch(
          () => {}
        );
        await SecureStore.deleteItemAsync(USER_CACHE_STORAGE_KEY).catch(
          () => {}
        );
        setToken(null);
        setUser(null);
        setPushToken(null);
        setSessionNotice("Sua sessão expirou. Faça login novamente.");
        signingOutRef.current = false;
      })();
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [storedTheme, storedAccent, storedToken, storedUserRaw] =
          await Promise.all([
            SecureStore.getItemAsync(THEME_STORAGE_KEY).catch(() => null),
            SecureStore.getItemAsync(ACCENT_STORAGE_KEY).catch(() => null),
            SecureStore.getItemAsync(AUTH_TOKEN_STORAGE_KEY).catch(() => null),
            SecureStore.getItemAsync(USER_CACHE_STORAGE_KEY).catch(() => null),
          ]);

        if (active && (storedTheme === "light" || storedTheme === "dark")) {
          setThemeModeState(storedTheme);
        }
        if (active && storedAccent) {
          setAccentColorState(normalizeAccentColor(storedAccent));
        }

        if (!storedToken) return;

        let cachedUser: QaUserPublic | null = null;
        if (storedUserRaw) {
          try {
            cachedUser = JSON.parse(storedUserRaw) as QaUserPublic;
          } catch {
            cachedUser = null;
          }
        }

        try {
          const me = await fetchMe(storedToken);
          if (!active) return;
          if (me.authenticated && me.user) {
            setToken(storedToken);
            setUser(me.user);
            setThemeModeState(me.user.theme_mode || "light");
            setAccentColorState(normalizeAccentColor(me.user.accent_color));
            void persistUserSnapshot(me.user);
            void syncPushTokenForUser(storedToken);
          } else {
            await SecureStore.deleteItemAsync(AUTH_TOKEN_STORAGE_KEY).catch(
              () => {}
            );
            await SecureStore.deleteItemAsync(USER_CACHE_STORAGE_KEY).catch(
              () => {}
            );
          }
        } catch (err) {
          if (!active) return;
          // Preserva sessão em falhas de rede/timeout quando há snapshot em cache
          if (err instanceof ApiError && err.isNetworkError && cachedUser) {
            setToken(storedToken);
            setUser(cachedUser);
            setThemeModeState(cachedUser.theme_mode || "light");
            setAccentColorState(normalizeAccentColor(cachedUser.accent_color));
          } else if (err instanceof ApiError && err.status === 401) {
            await SecureStore.deleteItemAsync(AUTH_TOKEN_STORAGE_KEY).catch(
              () => {}
            );
            await SecureStore.deleteItemAsync(USER_CACHE_STORAGE_KEY).catch(
              () => {}
            );
          } else if (cachedUser) {
            setToken(storedToken);
            setUser(cachedUser);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [persistUserSnapshot, syncPushTokenForUser]);

  const signIn = useCallback(
    async (
      email: string,
      password: string,
      rememberMe: boolean
    ): Promise<QaUserPublic> => {
      setSessionNotice(null);
      const res = await loginMobile({
        email,
        password,
        remember_me: rememberMe,
      });
      setToken(res.token);
      setUser(res.user);
      setThemeModeState(res.user.theme_mode || "light");
      setAccentColorState(normalizeAccentColor(res.user.accent_color));
      if (rememberMe) {
        await SecureStore.setItemAsync(AUTH_TOKEN_STORAGE_KEY, res.token);
        await persistUserSnapshot(res.user);
      } else {
        await SecureStore.deleteItemAsync(AUTH_TOKEN_STORAGE_KEY).catch(
          () => {}
        );
        await SecureStore.deleteItemAsync(USER_CACHE_STORAGE_KEY).catch(
          () => {}
        );
      }
      void syncPushTokenForUser(res.token);
      return res.user;
    },
    [persistUserSnapshot, syncPushTokenForUser]
  );

  const signOut = useCallback(async () => {
    signingOutRef.current = true;
    try {
      const activeToken = token;
      const savedPush =
        pushToken ||
        (await SecureStore.getItemAsync(PUSH_TOKEN_STORAGE_KEY).catch(
          () => null
        ));
      if (activeToken) {
        await removePushTokenApi(activeToken, savedPush);
      }
      await SecureStore.deleteItemAsync(AUTH_TOKEN_STORAGE_KEY).catch(() => {});
      await SecureStore.deleteItemAsync(USER_CACHE_STORAGE_KEY).catch(() => {});
      setToken(null);
      setUser(null);
      setPushToken(null);
      setSessionNotice(null);
      setLoginTransitioning(false);
    } finally {
      signingOutRef.current = false;
    }
  }, [token, pushToken]);

  const setThemeMode = useCallback(
    async (nextMode: QaUserThemeMode) => {
      setThemeModeState(nextMode);
      await SecureStore.setItemAsync(THEME_STORAGE_KEY, nextMode).catch(
        () => {}
      );
      if (user) {
        const nextUser = { ...user, theme_mode: nextMode };
        setUser(nextUser);
        void persistUserSnapshot(nextUser);
      }
      if (token) {
        await updateUserPreferencesApi(token, { theme_mode: nextMode }).catch(
          () => {}
        );
      }
    },
    [token, user, persistUserSnapshot]
  );

  const setAccentColor = useCallback(
    async (nextAccent: QaUserAccentColor) => {
      const safe = normalizeAccentColor(nextAccent);
      setAccentColorState(safe);
      await SecureStore.setItemAsync(ACCENT_STORAGE_KEY, safe).catch(() => {});
      if (user) {
        const nextUser = { ...user, accent_color: safe };
        setUser(nextUser);
        void persistUserSnapshot(nextUser);
      }
      if (token) {
        await updateUserPreferencesApi(token, { accent_color: safe }).catch(
          () => {}
        );
      }
    },
    [token, user, persistUserSnapshot]
  );

  const updateProfile = useCallback(
    async (patch: {
      full_name?: string;
      job_title?: string;
    }): Promise<QaUserPublic> => {
      if (!token) {
        throw new Error("Sessão não encontrada.");
      }
      const res = await updateUserPreferencesApi(token, patch);
      if (!res.ok || !res.user) {
        throw new Error("Não foi possível atualizar o perfil.");
      }
      setUser(res.user);
      void persistUserSnapshot(res.user);
      return res.user;
    },
    [token, persistUserSnapshot]
  );

  const refreshPushRegistration = useCallback(async () => {
    if (!token) return;
    await syncPushTokenForUser(token);
  }, [token, syncPushTokenForUser]);

  const palette = useMemo(
    () => getThemePalette(themeMode, accentColor),
    [themeMode, accentColor]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      loading,
      themeMode,
      accentColor,
      palette,
      pushToken,
      pushStatusLabel,
      sessionNotice,
      loginTransitioning,
      setLoginTransitioning,
      clearSessionNotice,
      signIn,
      signOut,
      setThemeMode,
      setAccentColor,
      updateProfile,
      refreshPushRegistration,
    }),
    [
      token,
      user,
      loading,
      themeMode,
      accentColor,
      palette,
      pushToken,
      pushStatusLabel,
      sessionNotice,
      loginTransitioning,
      clearSessionNotice,
      signIn,
      signOut,
      setThemeMode,
      setAccentColor,
      updateProfile,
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
