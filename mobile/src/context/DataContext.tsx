import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as Notifications from "expo-notifications";
import { AppState, type AppStateStatus } from "react-native";
import {
  clearReadNotificationsApi,
  deleteNotificationApi,
  fetchMobileBootstrap,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  runMobileCardAction,
} from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import type {
  QaBoardCard,
  QaBoardColumn,
  QaBoardWorkItemType,
  QaDeveloper,
  QaNotification,
} from "@/types";
import {
  buildCardPreviewData,
  isQaColumnTitle,
  type CardPreviewMeta,
} from "@/utils/text";

export interface BoardNavigationFilter {
  columnId?: string | null;
  columnPreset?: "dev" | "qa" | "rejected" | "approved" | null;
  workType?: QaBoardWorkItemType | "all";
  onlyOverdue?: boolean;
  onlyHighPriority?: boolean;
  onlyMine?: boolean;
  search?: string;
}

interface DataContextValue {
  columns: QaBoardColumn[];
  cards: QaBoardCard[];
  cardMetaMap: Map<string, CardPreviewMeta>;
  developers: QaDeveloper[];
  linkedDeveloperIds: string[];
  notifications: QaNotification[];
  unreadCount: number;
  refreshing: boolean;
  initialLoaded: boolean;
  error: string | null;
  syncError: string | null;
  lastSyncedAt: string | null;
  pendingBoardFilter: BoardNavigationFilter | null;
  setPendingBoardFilter: (filter: BoardNavigationFilter | null) => void;
  consumePendingBoardFilter: () => BoardNavigationFilter | null;
  refreshAll: (silent?: boolean) => Promise<void>;
  refreshNotificationsOnly: () => Promise<void>;
  sendCardToQa: (cardId: string) => Promise<void>;
  moveCardToColumn: (cardId: string, columnId: string) => Promise<void>;
  addCommentToCard: (cardId: string, text: string) => Promise<void>;
  addCardComment: (cardId: string, text: string) => Promise<void>;
  markAlertRead: (notificationId: string) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;
  clearReadAlerts: () => Promise<void>;
  deleteAlert: (notificationId: string) => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth();
  const [columns, setColumns] = useState<QaBoardColumn[]>([]);
  const [cards, setCards] = useState<QaBoardCard[]>([]);
  const [developers, setDevelopers] = useState<QaDeveloper[]>([]);
  const [linkedDeveloperIds, setLinkedDeveloperIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<QaNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const pendingFilterRef = useRef<BoardNavigationFilter | null>(null);
  const [pendingBoardFilter, setPendingBoardFilterState] =
    useState<BoardNavigationFilter | null>(null);

  const inFlightRefreshRef = useRef<Promise<void> | null>(null);
  const lastPushRefreshRef = useRef(0);
  const lastAppStateRefreshRef = useRef(0);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const setPendingBoardFilter = useCallback(
    (filter: BoardNavigationFilter | null) => {
      pendingFilterRef.current = filter;
      setPendingBoardFilterState(filter);
    },
    []
  );

  const consumePendingBoardFilter = useCallback((): BoardNavigationFilter | null => {
    const current = pendingFilterRef.current;
    if (current) {
      pendingFilterRef.current = null;
      setPendingBoardFilterState(null);
    }
    return current;
  }, []);

  const cardMetaMap = useMemo(() => {
    const map = new Map<string, CardPreviewMeta>();
    for (const card of cards) {
      map.set(card.id, buildCardPreviewData(card));
    }
    return map;
  }, [cards]);

  const refreshAll = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (inFlightRefreshRef.current) {
        return inFlightRefreshRef.current;
      }

      const promise = (async () => {
        if (!silent) setRefreshing(true);
        setError(null);
        try {
          const [boot, notifRes] = await Promise.all([
            fetchMobileBootstrap(token),
            fetchNotifications(token),
          ]);
          setColumns(boot.columns);
          setCards(boot.cards);
          setDevelopers(boot.developers);
          setLinkedDeveloperIds(boot.linked_developer_ids);
          setNotifications(notifRes.notifications);
          setUnreadCount(notifRes.unread_count);
          setInitialLoaded(true);
          setLastSyncedAt(new Date().toISOString());
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Erro ao sincronizar dados."
          );
        } finally {
          if (!silent) setRefreshing(false);
          inFlightRefreshRef.current = null;
        }
      })();

      inFlightRefreshRef.current = promise;
      return promise;
    },
    [token]
  );

  const refreshNotificationsOnly = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetchNotifications(token);
      setNotifications(res.notifications);
      setUnreadCount(res.unread_count);
    } catch {
      // ignore transient poll error
    }
  }, [token]);

  useEffect(() => {
    if (!token) {
      setColumns([]);
      setCards([]);
      setDevelopers([]);
      setLinkedDeveloperIds([]);
      setNotifications([]);
      setUnreadCount(0);
      setInitialLoaded(false);
      setError(null);
      setLastSyncedAt(null);
      pendingFilterRef.current = null;
      setPendingBoardFilterState(null);
      return;
    }
    void refreshAll();
  }, [token, refreshAll]);

  // Atualiza automaticamente ao retornar do background (throttle 25s)
  useEffect(() => {
    if (!token) return;
    const sub = AppState.addEventListener("change", (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (
        (prev === "background" || prev === "inactive") &&
        nextState === "active"
      ) {
        const now = Date.now();
        if (now - lastAppStateRefreshRef.current < 25000) return;
        lastAppStateRefreshRef.current = now;
        void refreshAll(true);
      }
    });
    return () => sub.remove();
  }, [token, refreshAll]);

  useEffect(() => {
    if (!token) return;
    const sub = Notifications.addNotificationReceivedListener(() => {
      const now = Date.now();
      if (now - lastPushRefreshRef.current < 3000) return;
      lastPushRefreshRef.current = now;
      void refreshAll(true);
    });
    return () => sub.remove();
  }, [token, refreshAll]);

  const sendCardToQa = useCallback(
    async (cardId: string) => {
      if (!token) return;
      await runMobileCardAction(token, cardId, { action: "send_to_qa" });

      const targetQaCol = columns.find((c) => isQaColumnTitle(c.title));
      if (targetQaCol) {
        const nowIso = new Date().toISOString();
        setCards((prev) =>
          prev.map((c) =>
            c.id === cardId
              ? { ...c, column_id: targetQaCol.id, updated_at: nowIso }
              : c
          )
        );
      }
      void refreshAll(true);
    },
    [token, columns, refreshAll]
  );

  const moveCardToColumn = useCallback(
    async (cardId: string, columnId: string) => {
      if (!token) return;
      await runMobileCardAction(token, cardId, {
        action: "move",
        target_column_id: columnId,
      });

      const nowIso = new Date().toISOString();
      setCards((prev) =>
        prev.map((c) =>
          c.id === cardId
            ? { ...c, column_id: columnId, updated_at: nowIso }
            : c
        )
      );
      void refreshAll(true);
    },
    [token, refreshAll]
  );

  const addCommentToCard = useCallback(
    async (cardId: string, text: string) => {
      if (!token) return;
      await runMobileCardAction(token, cardId, { action: "comment", text });

      const nowIso = new Date().toISOString();
      setCards((prev) =>
        prev.map((c) => {
          if (c.id !== cardId) return c;
          const nextHistory = [
            {
              id: `temp-${Date.now()}`,
              card_id: cardId,
              action: "comentario",
              summary: text,
              from_column_title: null,
              to_column_title: null,
              developer_id: null,
              changed_by: user?.full_name || "Você",
              created_at: nowIso,
            },
            ...(c.history ?? []),
          ];
          return { ...c, updated_at: nowIso, history: nextHistory };
        })
      );
      void refreshAll(true);
    },
    [token, user?.full_name, refreshAll]
  );

  const markAlertRead = useCallback(
    async (notificationId: string) => {
      if (!token) return;
      const now = new Date().toISOString();
      let wasUnread = false;
      setNotifications((prev) =>
        prev.map((n) => {
          if (n.id === notificationId && !n.read_at) {
            wasUnread = true;
            return { ...n, read_at: now };
          }
          return n;
        })
      );
      if (wasUnread) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      await markNotificationRead(token, notificationId).catch(() => {});
    },
    [token]
  );

  const markAllAlertsRead = useCallback(async () => {
    if (!token) return;
    const now = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => (n.read_at ? n : { ...n, read_at: now }))
    );
    setUnreadCount(0);
    await markAllNotificationsRead(token).catch(() => {});
  }, [token]);

  const clearReadAlerts = useCallback(async () => {
    if (!token) return;
    const snapshot = notifications;
    setNotifications((prev) => prev.filter((n) => !n.read_at));
    try {
      await clearReadNotificationsApi(token);
    } catch (err) {
      setNotifications(snapshot);
      throw err;
    }
  }, [token, notifications]);

  const deleteAlert = useCallback(
    async (notificationId: string) => {
      if (!token) return;
      const snapshot = notifications;
      const target = snapshot.find((n) => n.id === notificationId);
      setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
      if (target && !target.read_at) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      try {
        await deleteNotificationApi(token, notificationId);
      } catch (err) {
        setNotifications(snapshot);
        if (target && !target.read_at) {
          setUnreadCount((c) => c + 1);
        }
        throw err;
      }
    },
    [token, notifications]
  );

  const value = useMemo<DataContextValue>(
    () => ({
      columns,
      cards,
      cardMetaMap,
      developers,
      linkedDeveloperIds,
      notifications,
      unreadCount,
      refreshing,
      initialLoaded,
      error,
      syncError: error,
      lastSyncedAt,
      pendingBoardFilter,
      setPendingBoardFilter,
      consumePendingBoardFilter,
      refreshAll,
      refreshNotificationsOnly,
      sendCardToQa,
      moveCardToColumn,
      addCommentToCard,
      addCardComment: addCommentToCard,
      markAlertRead,
      markAllAlertsRead,
      clearReadAlerts,
      deleteAlert,
    }),
    [
      columns,
      cards,
      cardMetaMap,
      developers,
      linkedDeveloperIds,
      notifications,
      unreadCount,
      refreshing,
      initialLoaded,
      error,
      lastSyncedAt,
      pendingBoardFilter,
      setPendingBoardFilter,
      consumePendingBoardFilter,
      refreshAll,
      refreshNotificationsOnly,
      sendCardToQa,
      moveCardToColumn,
      addCommentToCard,
      markAlertRead,
      markAllAlertsRead,
      clearReadAlerts,
      deleteAlert,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error("useData deve ser usado dentro de DataProvider.");
  }
  return ctx;
}
