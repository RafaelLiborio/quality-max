"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  DEFAULT_PINNED_SCREEN_KEYS,
  buildMergedNavigation,
  filterNavigationForUser,
  type ErpRailModule,
  type FlatErpScreen,
  type ParentTargetOption,
} from "@/data/erp-navigation";
import { clearBoardMemoryCache, fetchAzureDevOpsMembers } from "@/lib/board-api";
import {
  fetchAttachments,
  fetchChecklistRuns,
  fetchChecklists,
  fetchCustomNodes,
  fetchDevelopers,
  fetchDevices,
  fetchHiddenScreens,
  fetchProgressionStatuses,
  fetchRetentionSettings,
  fetchScreenReviews,
} from "@/lib/qa-api";
import {
  DEFAULT_RETENTION_SETTINGS,
  type QaRetentionSettings,
} from "@/lib/retention";
import type {
  QaAttachment,
  QaAzureMember,
  QaChecklist,
  QaChecklistRun,
  QaCustomNode,
  QaDeveloper,
  QaDevice,
  QaHiddenScreen,
  QaProgressionStatus,
  QaScreenReview,
  QaUserPublic,
} from "@/lib/types";

export interface ToastMessage {
  id: string;
  title: string;
  type: "success" | "error" | "info";
  durationMs: number;
}

export type QaAccentColor = "purple" | "blue" | "emerald" | "slate";

export const QA_ACCENT_THEMES: {
  id: QaAccentColor;
  label: string;
  color: string;
  darkColor: string;
  description: string;
}[] = [
  {
    id: "purple",
    label: "Roxo GMax",
    color: "#4c38ab",
    darkColor: "#8b78f6",
    description: "Padrão da marca QA GMax",
  },
  {
    id: "blue",
    label: "Azul GerenteMax",
    color: "#0052a5",
    darkColor: "#3b93ec",
    description: "Azul clássico do ERP",
  },
  {
    id: "emerald",
    label: "Esmeralda",
    color: "#059669",
    darkColor: "#34d399",
    description: "Verde QA focado em aprovação",
  },
  {
    id: "slate",
    label: "Grafite",
    color: "#334155",
    darkColor: "#94a3b8",
    description: "Neutro discreto",
  },
];

interface ToastContextValue {
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

interface QaContextValue {
  currentUser: QaUserPublic | null;
  authLoading: boolean;
  loginUser: (
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<QaUserPublic>;
  logoutUser: () => Promise<void>;
  refreshCurrentUser: () => Promise<QaUserPublic | null>;
  patchCurrentUserLocal: (next: QaUserPublic) => void;
  loading: boolean;
  error: string | null;
  developers: QaDeveloper[];
  devices: QaDevice[];
  azureMembers: QaAzureMember[];
  screenReviews: QaScreenReview[];
  reviewsByKey: Map<string, QaScreenReview>;
  progressionStatuses: QaProgressionStatus[];
  progressionStatusById: Map<string, QaProgressionStatus>;
  defaultProgressionStatus: QaProgressionStatus | null;
  getScreenProgressionStatus: (screenKey: string) => QaProgressionStatus | null;
  retentionSettings: QaRetentionSettings;
  patchScreenReview: (saved: QaScreenReview) => void;
  refreshProgressionStatuses: () => Promise<void>;
  refreshDevices: () => Promise<void>;
  refreshAzureMembers: () => Promise<void>;
  setRetentionSettingsLocal: (next: QaRetentionSettings) => void;
  checklists: QaChecklist[];
  runs: QaChecklistRun[];
  attachments: QaAttachment[];
  customNodes: QaCustomNode[];
  hiddenScreens: QaHiddenScreen[];
  railModules: ErpRailModule[];
  allSystemRailModules: ErpRailModule[];
  allScreens: FlatErpScreen[];
  visibleScreens: FlatErpScreen[];
  isScreenAllowed: (screenKey: string) => boolean;
  parentTargets: ParentTargetOption[];
  findScreenByKey: (screenKey: string) => FlatErpScreen | undefined;
  pinnedKeys: string[];
  togglePin: (screenKey: string) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  accentColor: QaAccentColor;
  setAccentColor: (next: QaAccentColor) => void;
  reportOpen: boolean;
  setReportOpen: (open: boolean) => void;
  refreshAll: () => Promise<void>;
  notify: (title: string, type?: ToastMessage["type"]) => void;
}

const QaContext = createContext<QaContextValue | null>(null);
const ToastContext = createContext<ToastContextValue | null>(null);

const PINNED_STORAGE_KEY = "qualitymax_pinned_screens_v1";
const THEME_STORAGE_KEY = "qualitymax_theme_v1";
const ACCENT_STORAGE_KEY = "qualitymax_accent_v1";
const QA_SESSION_CACHE_KEY = "qualitymax_qa_cache_v1";
const QA_USER_CACHE_KEY = "qualitymax_user_cache_v1";

function readCachedUser(): QaUserPublic | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(QA_USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QaUserPublic;
    if (parsed && typeof parsed.id === "string" && typeof parsed.email === "string") {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedUser(user: QaUserPublic | null) {
  if (typeof window === "undefined") return;
  try {
    if (!user) {
      sessionStorage.removeItem(QA_USER_CACHE_KEY);
      return;
    }
    sessionStorage.setItem(QA_USER_CACHE_KEY, JSON.stringify(user));
  } catch {
    // ignore storage quota errors
  }
}

interface QaSessionSnapshot {
  developers: QaDeveloper[];
  devices: QaDevice[];
  azureMembers: QaAzureMember[];
  screenReviews: QaScreenReview[];
  progressionStatuses: QaProgressionStatus[];
  retentionSettings: QaRetentionSettings;
  checklists: QaChecklist[];
  runs: QaChecklistRun[];
  attachments: QaAttachment[];
  customNodes: QaCustomNode[];
  hiddenScreens: QaHiddenScreen[];
}

function writeQaSessionSnapshot(snapshot: Partial<QaSessionSnapshot>) {
  if (typeof window === "undefined") return;
  try {
    const raw = sessionStorage.getItem(QA_SESSION_CACHE_KEY);
    const prev = raw ? (JSON.parse(raw) as Partial<QaSessionSnapshot>) : {};
    sessionStorage.setItem(
      QA_SESSION_CACHE_KEY,
      JSON.stringify({ ...prev, ...snapshot })
    );
  } catch {
    // ignore storage quota errors
  }
}

function applyDynamicFavicon(accent: QaAccentColor) {
  if (typeof document === "undefined") return;
  const href = `/logos/favicon-${accent}.png`;
  const existing = document.querySelectorAll<HTMLLinkElement>(
    'link[rel="icon"], link[rel="shortcut icon"]'
  );
  if (existing.length > 0) {
    existing.forEach((link) => {
      link.type = "image/png";
      link.href = href;
    });
  } else {
    const link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/png";
    link.href = href;
    link.setAttribute("data-gmax-dynamic-favicon", "true");
    document.head.appendChild(link);
  }
}

function applyUserPreferencesToDom(user: QaUserPublic) {
  if (typeof document === "undefined") return;
  if (user.theme_mode === "dark") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
  document.documentElement.dataset.accent = user.accent_color;
  applyDynamicFavicon(user.accent_color);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, user.theme_mode);
    localStorage.setItem(ACCENT_STORAGE_KEY, user.accent_color);
    localStorage.setItem(
      PINNED_STORAGE_KEY,
      JSON.stringify(
        Array.isArray(user.pinned_screens) && user.pinned_screens.length > 0
          ? user.pinned_screens
          : DEFAULT_PINNED_SCREEN_KEYS
      )
    );
  } catch {
    // ignore storage errors
  }
}

export function QaProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<QaUserPublic | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [developers, setDevelopers] = useState<QaDeveloper[]>([]);
  const [devices, setDevices] = useState<QaDevice[]>([]);
  const [azureMembers, setAzureMembers] = useState<QaAzureMember[]>([]);
  const [screenReviews, setScreenReviews] = useState<QaScreenReview[]>([]);
  const [progressionStatuses, setProgressionStatuses] = useState<
    QaProgressionStatus[]
  >([]);
  const [retentionSettings, setRetentionSettings] =
    useState<QaRetentionSettings>(DEFAULT_RETENTION_SETTINGS);
  const [checklists, setChecklists] = useState<QaChecklist[]>([]);
  const [runs, setRuns] = useState<QaChecklistRun[]>([]);
  const [attachments, setAttachments] = useState<QaAttachment[]>([]);
  const [customNodes, setCustomNodes] = useState<QaCustomNode[]>([]);
  const [hiddenScreens, setHiddenScreens] = useState<QaHiddenScreen[]>([]);
  const [pinnedKeys, setPinnedKeys] = useState<string[]>(
    DEFAULT_PINNED_SCREEN_KEYS
  );
  const [darkMode, setDarkMode] = useState(false);
  const [accentColor, setAccentColorState] = useState<QaAccentColor>("purple");
  // Relatório vem fechado por padrão
  const [reportOpen, setReportOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const currentUserRef = useRef<QaUserPublic | null>(null);
  currentUserRef.current = currentUser;
  const azureMembersRef = useRef<QaAzureMember[]>([]);
  azureMembersRef.current = azureMembers;
  const darkModeRef = useRef(darkMode);
  darkModeRef.current = darkMode;
  const pinnedKeysRef = useRef(pinnedKeys);
  pinnedKeysRef.current = pinnedKeys;

  const persistUserPreferences = useCallback(
    async (patch: {
      theme_mode?: "light" | "dark";
      accent_color?: QaAccentColor;
      pinned_screens?: string[];
    }) => {
      if (!currentUserRef.current) return;
      try {
        const res = await fetch("/api/users/me", {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          const data = (await res.json()) as { user?: QaUserPublic };
          if (data?.user) {
            setCurrentUser(data.user);
            writeCachedUser(data.user);
          }
        }
      } catch {
        // ignore transient network errors on preference sync
      }
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (title: string, type: ToastMessage["type"] = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs = type === "error" ? 3400 : 2400;
      setToasts((prev) => [{ id, title, type, durationMs }, ...prev.slice(0, 3)]);
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id);
        dismissToast(id);
      }, durationMs);
      toastTimersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const refreshAll = useCallback(async () => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    const run = (async () => {
      try {
        setError(null);
        const [
          devs,
          devsList,
          revs,
          progStatuses,
          retention,
          chks,
          rns,
          atts,
          nodes,
          hiddenList,
        ] = await Promise.all([
          fetchDevelopers(),
          fetchDevices().catch(() => [] as QaDevice[]),
          fetchScreenReviews(),
          fetchProgressionStatuses(),
          fetchRetentionSettings(),
          fetchChecklists(),
          fetchChecklistRuns(),
          fetchAttachments(),
          fetchCustomNodes(),
          fetchHiddenScreens().catch(() => [] as QaHiddenScreen[]),
        ]);
        setDevelopers(devs);
        setDevices(devsList);
        setScreenReviews(revs);
        setProgressionStatuses(progStatuses);
        setRetentionSettings(retention);
        setChecklists(chks);
        setRuns(rns);
        setAttachments(atts);
        setCustomNodes(nodes);
        setHiddenScreens(hiddenList);
        writeQaSessionSnapshot({
          developers: devs,
          devices: devsList,
          screenReviews: revs,
          progressionStatuses: progStatuses,
          retentionSettings: retention,
          checklists: chks,
          runs: rns,
          attachments: atts,
          customNodes: nodes,
          hiddenScreens: hiddenList,
        });

        // Carrega membros do Azure DevOps apenas se ainda não estiverem em memória
        if (azureMembersRef.current.length === 0) {
          void fetchAzureDevOpsMembers().then((members) => {
            if (members.length > 0) {
              setAzureMembers(members);
              writeQaSessionSnapshot({ azureMembers: members });
            }
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Falha ao carregar dados do QA.";
        setError(msg);
      } finally {
        setLoading(false);
        refreshInFlightRef.current = null;
      }
    })();
    refreshInFlightRef.current = run;
    return run;
  }, []);

  const patchScreenReview = useCallback((saved: QaScreenReview) => {
    setScreenReviews((prev) => {
      const exists = prev.some(
        (r) => r.id === saved.id || r.screen_key === saved.screen_key
      );
      const next = exists
        ? prev.map((r) =>
            r.id === saved.id || r.screen_key === saved.screen_key ? saved : r
          )
        : [saved, ...prev];
      writeQaSessionSnapshot({ screenReviews: next });
      return next;
    });
  }, []);

  const refreshProgressionStatuses = useCallback(async () => {
    const next = await fetchProgressionStatuses();
    setProgressionStatuses(next);
    writeQaSessionSnapshot({ progressionStatuses: next });
  }, []);

  const refreshDevices = useCallback(async () => {
    const next = await fetchDevices();
    setDevices(next);
    writeQaSessionSnapshot({ devices: next });
  }, []);

  const refreshAzureMembers = useCallback(async () => {
    const next = await fetchAzureDevOpsMembers();
    setAzureMembers(next);
    writeQaSessionSnapshot({ azureMembers: next });
  }, []);

  const setRetentionSettingsLocal = useCallback((next: QaRetentionSettings) => {
    setRetentionSettings(next);
    writeQaSessionSnapshot({ retentionSettings: next });
  }, []);

  const applyLoadedUser = useCallback((user: QaUserPublic) => {
    setCurrentUser(user);
    writeCachedUser(user);
    setDarkMode(user.theme_mode === "dark");
    setAccentColorState(user.accent_color);
    setPinnedKeys(
      Array.isArray(user.pinned_screens)
        ? user.pinned_screens
        : DEFAULT_PINNED_SCREEN_KEYS
    );
    applyUserPreferencesToDom(user);
  }, []);

  const refreshCurrentUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) {
        writeCachedUser(null);
        setCurrentUser(null);
        return null;
      }
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: QaUserPublic | null;
      };
      if (data?.authenticated && data.user) {
        applyLoadedUser(data.user);
        return data.user;
      }
      writeCachedUser(null);
      setCurrentUser(null);
      return null;
    } catch {
      writeCachedUser(null);
      setCurrentUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, [applyLoadedUser]);

  const loginUser = useCallback(
    async (
      email: string,
      password: string,
      rememberMe = true
    ): Promise<QaUserPublic> => {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, remember_me: rememberMe }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        user?: QaUserPublic;
        error?: string;
      };
      if (!res.ok || !data?.ok || !data.user) {
        throw new Error(data?.error || "E-mail ou senha incorretos.");
      }
      if (typeof window !== "undefined") {
        try {
          sessionStorage.removeItem("qualitymax_board_cache_v1");
        } catch {
          // ignore
        }
      }
      applyLoadedUser(data.user);
      setAuthLoading(false);
      void refreshAll();
      return data.user;
    },
    [applyLoadedUser, refreshAll]
  );

  const logoutUser = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // ignore
    }
    writeCachedUser(null);
    clearBoardMemoryCache();
    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem(QA_SESSION_CACHE_KEY);
        sessionStorage.removeItem("qualitymax_board_cache_v1");
      } catch {
        // ignore
      }
    }
    setCurrentUser(null);
  }, []);

  const patchCurrentUserLocal = useCallback(
    (next: QaUserPublic) => {
      applyLoadedUser(next);
    },
    [applyLoadedUser]
  );

  useEffect(() => {
    let active = true;
    const hydrateQaCache = (): boolean => {
      try {
        const raw = sessionStorage.getItem(QA_SESSION_CACHE_KEY);
        if (!raw) return false;
        const cached = JSON.parse(raw) as Partial<QaSessionSnapshot>;
        if (Array.isArray(cached.developers)) setDevelopers(cached.developers);
        if (Array.isArray(cached.devices)) setDevices(cached.devices);
        if (Array.isArray(cached.azureMembers))
          setAzureMembers(cached.azureMembers);
        if (Array.isArray(cached.screenReviews))
          setScreenReviews(cached.screenReviews);
        if (Array.isArray(cached.progressionStatuses))
          setProgressionStatuses(cached.progressionStatuses);
        if (cached.retentionSettings)
          setRetentionSettings(cached.retentionSettings);
        if (Array.isArray(cached.checklists)) setChecklists(cached.checklists);
        if (Array.isArray(cached.runs)) setRuns(cached.runs);
        if (Array.isArray(cached.attachments))
          setAttachments(cached.attachments);
        if (Array.isArray(cached.customNodes))
          setCustomNodes(cached.customNodes);
        if (Array.isArray(cached.hiddenScreens))
          setHiddenScreens(cached.hiddenScreens);
        setLoading(false);
        return true;
      } catch {
        return false;
      }
    };

    const cachedUser = readCachedUser();
    let hydratedCache = false;
    if (cachedUser) {
      applyLoadedUser(cachedUser);
      setAuthLoading(false);
      hydratedCache = hydrateQaCache();
    }

    (async () => {
      const user = await refreshCurrentUser();
      if (!active) return;
      if (!user) {
        writeCachedUser(null);
        try {
          sessionStorage.removeItem(QA_SESSION_CACHE_KEY);
        } catch {
          // ignore
        }
        setLoading(false);
        return;
      }
      if (!hydratedCache) {
        hydrateQaCache();
      }
      void refreshAll();
    })();
    return () => {
      active = false;
    };
  }, [applyLoadedUser, refreshCurrentUser, refreshAll]);

  useEffect(() => {
    try {
      const savedPins = localStorage.getItem(PINNED_STORAGE_KEY);
      if (savedPins) {
        const parsed = JSON.parse(savedPins);
        if (Array.isArray(parsed)) setPinnedKeys(parsed);
      }
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "dark") {
        setDarkMode(true);
        document.documentElement.classList.add("dark");
      }
      const savedAccent = localStorage.getItem(ACCENT_STORAGE_KEY);
      if (
        savedAccent === "purple" ||
        savedAccent === "blue" ||
        savedAccent === "emerald" ||
        savedAccent === "slate"
      ) {
        setAccentColorState(savedAccent);
        document.documentElement.dataset.accent = savedAccent;
        applyDynamicFavicon(savedAccent);
      } else {
        document.documentElement.dataset.accent = "purple";
        applyDynamicFavicon("purple");
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const togglePin = useCallback(
    (screenKey: string) => {
      const prev = pinnedKeysRef.current;
      const exists = prev.includes(screenKey);
      const next = exists
        ? prev.filter((k) => k !== screenKey)
        : [screenKey, ...prev];
      pinnedKeysRef.current = next;
      setPinnedKeys(next);
      try {
        localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      void persistUserPreferences({ pinned_screens: next });
    },
    [persistUserPreferences]
  );

  const toggleDarkMode = useCallback(() => {
    const next = !darkModeRef.current;
    darkModeRef.current = next;
    const root = document.documentElement;
    root.classList.add("theme-switching");
    if (next) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove("theme-switching");
      });
    });
    const mode = next ? "dark" : "light";
    setDarkMode(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
    void persistUserPreferences({ theme_mode: mode });
  }, [persistUserPreferences]);

  const setAccentColor = useCallback(
    (next: QaAccentColor) => {
      setAccentColorState(next);
      document.documentElement.dataset.accent = next;
      applyDynamicFavicon(next);
      try {
        localStorage.setItem(ACCENT_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      void persistUserPreferences({ accent_color: next });
    },
    [persistUserPreferences]
  );

  const reviewsByKey = useMemo(() => {
    const map = new Map<string, QaScreenReview>();
    for (const r of screenReviews) {
      map.set(r.screen_key, r);
    }
    return map;
  }, [screenReviews]);

  const progressionStatusById = useMemo(() => {
    const map = new Map<string, QaProgressionStatus>();
    for (const st of progressionStatuses) {
      map.set(st.id, st);
    }
    return map;
  }, [progressionStatuses]);

  const defaultProgressionStatus = useMemo(
    () => progressionStatuses.find((st) => st.is_default) ?? null,
    [progressionStatuses]
  );

  const getScreenProgressionStatus = useCallback(
    (screenKey: string): QaProgressionStatus | null => {
      const rev = reviewsByKey.get(screenKey);
      if (rev?.progression_status_id) {
        const found = progressionStatusById.get(rev.progression_status_id);
        if (found) return found;
      }
      return defaultProgressionStatus;
    },
    [reviewsByKey, progressionStatusById, defaultProgressionStatus]
  );

  const hiddenScreenKeys = useMemo(
    () => hiddenScreens.map((h) => h.screen_key),
    [hiddenScreens]
  );

  const mergedNav = useMemo(
    () => buildMergedNavigation(customNodes, hiddenScreenKeys),
    [customNodes, hiddenScreenKeys]
  );

  const filteredNav = useMemo(
    () =>
      filterNavigationForUser(
        mergedNav.railModules,
        mergedNav.allScreens,
        currentUser?.allowed_modules ?? null,
        currentUser?.allowed_screens ?? null
      ),
    [
      mergedNav.railModules,
      mergedNav.allScreens,
      currentUser?.allowed_modules,
      currentUser?.allowed_screens,
    ]
  );

  const isScreenAllowed = useCallback(
    (screenKey: string) =>
      !filteredNav.isRestricted || filteredNav.visibleScreenKeys.has(screenKey),
    [filteredNav.isRestricted, filteredNav.visibleScreenKeys]
  );

  const screensByKey = useMemo(() => {
    const map = new Map<string, FlatErpScreen>();
    for (const s of mergedNav.allScreens) {
      map.set(s.screenKey, s);
    }
    return map;
  }, [mergedNav.allScreens]);

  const findScreenByKey = useCallback(
    (screenKey: string) => screensByKey.get(screenKey),
    [screensByKey]
  );

  const toastValue = useMemo<ToastContextValue>(
    () => ({ toasts, dismissToast }),
    [toasts, dismissToast]
  );

  const value = useMemo<QaContextValue>(
    () => ({
      currentUser,
      authLoading,
      loginUser,
      logoutUser,
      refreshCurrentUser,
      patchCurrentUserLocal,
      loading,
      error,
      developers,
      devices,
      azureMembers,
      screenReviews,
      reviewsByKey,
      progressionStatuses,
      progressionStatusById,
      defaultProgressionStatus,
      getScreenProgressionStatus,
      retentionSettings,
      patchScreenReview,
      refreshProgressionStatuses,
      refreshDevices,
      refreshAzureMembers,
      setRetentionSettingsLocal,
      checklists,
      runs,
      attachments,
      customNodes,
      hiddenScreens,
      railModules: filteredNav.railModules,
      allSystemRailModules: mergedNav.railModules,
      allScreens: mergedNav.allScreens,
      visibleScreens: filteredNav.visibleScreens,
      isScreenAllowed,
      parentTargets: mergedNav.parentTargets,
      findScreenByKey,
      pinnedKeys,
      togglePin,
      darkMode,
      toggleDarkMode,
      accentColor,
      setAccentColor,
      reportOpen,
      setReportOpen,
      refreshAll,
      notify,
    }),
    [
      currentUser,
      authLoading,
      loginUser,
      logoutUser,
      refreshCurrentUser,
      patchCurrentUserLocal,
      loading,
      error,
      developers,
      devices,
      azureMembers,
      screenReviews,
      reviewsByKey,
      progressionStatuses,
      progressionStatusById,
      defaultProgressionStatus,
      getScreenProgressionStatus,
      retentionSettings,
      patchScreenReview,
      refreshProgressionStatuses,
      refreshDevices,
      refreshAzureMembers,
      setRetentionSettingsLocal,
      checklists,
      runs,
      attachments,
      customNodes,
      hiddenScreens,
      mergedNav,
      filteredNav,
      isScreenAllowed,
      findScreenByKey,
      pinnedKeys,
      togglePin,
      darkMode,
      toggleDarkMode,
      accentColor,
      setAccentColor,
      reportOpen,
      refreshAll,
      notify,
    ]
  );

  return (
    <QaContext.Provider value={value}>
      <ToastContext.Provider value={toastValue}>
        {children}
      </ToastContext.Provider>
    </QaContext.Provider>
  );
}

export function useQa() {
  const ctx = useContext(QaContext);
  if (!ctx) {
    throw new Error("useQa deve ser utilizado dentro de QaProvider.");
  }
  return ctx;
}

export function useToasts() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToasts deve ser utilizado dentro de QaProvider.");
  }
  return ctx;
}
