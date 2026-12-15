import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as Notifications from "expo-notifications";
import {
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
  QaDeveloper,
  QaNotification,
} from "@/types";

interface DataContextValue {
  columns: QaBoardColumn[];
  cards: QaBoardCard[];
  developers: QaDeveloper[];
  linkedDeveloperIds: string[];
  notifications: QaNotification[];
  unreadCount: number;
  refreshing: boolean;
  initialLoaded: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  refreshNotificationsOnly: () => Promise<void>;
  sendCardToQa: (cardId: string) => Promise<void>;
  moveCardToColumn: (cardId: string, columnId: string) => Promise<void>;
  addCommentToCard: (cardId: string, text: string) => Promise<void>;
  markAlertRead: (notificationId: string) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [columns, setColumns] = useState<QaBoardColumn[]>([]);
  const [cards, setCards] = useState<QaBoardCard[]>([]);
  const [developers, setDevelopers] = useState<QaDeveloper[]>([]);
  const [linkedDeveloperIds, setLinkedDeveloperIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<QaNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    if (!token) return;
    setRefreshing(true);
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
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao sincronizar dados."
      );
    } finally {
      setRefreshing(false);
    }
  }, [token]);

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
      return;
    }
    void refreshAll();
  }, [token, refreshAll]);

  useEffect(() => {
    if (!token) return;
    const sub = Notifications.addNotificationReceivedListener(() => {
      void refreshAll();
    });
    return () => sub.remove();
  }, [token, refreshAll]);

  const sendCardToQa = useCallback(
    async (cardId: string) => {
      if (!token) return;
      await runMobileCardAction(token, cardId, { action: "send_to_qa" });
      await refreshAll();
    },
    [token, refreshAll]
  );

  const moveCardToColumn = useCallback(
    async (cardId: string, columnId: string) => {
      if (!token) return;
      await runMobileCardAction(token, cardId, {
        action: "move",
        target_column_id: columnId,
      });
      await refreshAll();
    },
    [token, refreshAll]
  );

  const addCommentToCard = useCallback(
    async (cardId: string, text: string) => {
      if (!token) return;
      await runMobileCardAction(token, cardId, { action: "comment", text });
      await refreshAll();
    },
    [token, refreshAll]
  );

  const markAlertRead = useCallback(
    async (notificationId: string) => {
      if (!token) return;
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notificationId && !n.read_at ? { ...n, read_at: now } : n
        )
      );
      setUnreadCount((c) => Math.max(0, c - 1));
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

  const value = useMemo<DataContextValue>(
    () => ({
      columns,
      cards,
      developers,
      linkedDeveloperIds,
      notifications,
      unreadCount,
      refreshing,
      initialLoaded,
      error,
      refreshAll,
      refreshNotificationsOnly,
      sendCardToQa,
      moveCardToColumn,
      addCommentToCard,
      markAlertRead,
      markAllAlertsRead,
    }),
    [
      columns,
      cards,
      developers,
      linkedDeveloperIds,
      notifications,
      unreadCount,
      refreshing,
      initialLoaded,
      error,
      refreshAll,
      refreshNotificationsOnly,
      sendCardToQa,
      moveCardToColumn,
      addCommentToCard,
      markAlertRead,
      markAllAlertsRead,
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
