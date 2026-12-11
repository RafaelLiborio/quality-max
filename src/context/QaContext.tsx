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
  type ErpRailModule,
  type FlatErpScreen,
  type ParentTargetOption,
} from "@/data/erp-navigation";
import { fetchAzureDevOpsMembers } from "@/lib/board-api";
import {
  fetchAttachments,
  fetchChecklistRuns,
  fetchChecklists,
  fetchCustomNodes,
  fetchDevelopers,
  fetchDevices,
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
  QaProgressionStatus,
  QaScreenReview,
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
  railModules: ErpRailModule[];
  allScreens: FlatErpScreen[];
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

export function QaProvider({ children }: { children: React.ReactNode }) {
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
        const [devs, devsList, revs, progStatuses, retention, chks, rns, atts, nodes] =
          await Promise.all([
            fetchDevelopers(),
            fetchDevices().catch(() => [] as QaDevice[]),
            fetchScreenReviews(),
            fetchProgressionStatuses(),
            fetchRetentionSettings(),
            fetchChecklists(),
            fetchChecklistRuns(),
            fetchAttachments(),
            fetchCustomNodes(),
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
        });

        // Carrega membros do Azure DevOps em paralelo sem bloquear o carregamento inicial
        void fetchAzureDevOpsMembers().then((members) => {
          if (members.length > 0) {
            setAzureMembers(members);
            writeQaSessionSnapshot({ azureMembers: members });
          }
        });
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

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(QA_SESSION_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as Partial<QaSessionSnapshot>;
        if (Array.isArray(cached.developers)) setDevelopers(cached.developers);
        if (Array.isArray(cached.devices)) setDevices(cached.devices);
        if (Array.isArray(cached.azureMembers)) setAzureMembers(cached.azureMembers);
        if (Array.isArray(cached.screenReviews))
          setScreenReviews(cached.screenReviews);
        if (Array.isArray(cached.progressionStatuses))
          setProgressionStatuses(cached.progressionStatuses);
        if (cached.retentionSettings)
          setRetentionSettings(cached.retentionSettings);
        if (Array.isArray(cached.checklists)) setChecklists(cached.checklists);
        if (Array.isArray(cached.runs)) setRuns(cached.runs);
        if (Array.isArray(cached.attachments)) setAttachments(cached.attachments);
        if (Array.isArray(cached.customNodes)) setCustomNodes(cached.customNodes);
        setLoading(false);
      }
    } catch {
      // ignore storage errors
    }
    void refreshAll();
  }, [refreshAll]);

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

  const togglePin = useCallback((screenKey: string) => {
    setPinnedKeys((prev) => {
      const exists = prev.includes(screenKey);
      const next = exists
        ? prev.filter((k) => k !== screenKey)
        : [screenKey, ...prev];
      try {
        localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setAccentColor = useCallback((next: QaAccentColor) => {
    setAccentColorState(next);
    document.documentElement.dataset.accent = next;
    applyDynamicFavicon(next);
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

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

  const mergedNav = useMemo(
    () => buildMergedNavigation(customNodes),
    [customNodes]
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
      railModules: mergedNav.railModules,
      allScreens: mergedNav.allScreens,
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
      mergedNav,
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
