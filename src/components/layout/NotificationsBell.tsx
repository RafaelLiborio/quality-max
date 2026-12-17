"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Bug,
  CheckCheck,
  ChevronRight,
  GitCommitHorizontal,
  Layers,
  Loader2,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import type { QaNotification } from "@/lib/types";
import { cn, formatShortDateBr } from "@/lib/utils";

export function NotificationsBell() {
  const router = useRouter();
  const { currentUser } = useQa();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [notifications, setNotifications] = useState<QaNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const currentUserId = currentUser?.id ?? null;

  const loadNotifications = useCallback(
    async (silent = true) => {
      if (!currentUserId) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch("/api/notifications", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok) return;
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          notifications?: QaNotification[];
          unread_count?: number;
        };
        if (data?.ok) {
          setNotifications(
            Array.isArray(data.notifications) ? data.notifications : []
          );
          setUnreadCount(
            typeof data.unread_count === "number" ? data.unread_count : 0
          );
        }
      } catch {
        // ignore transient errors
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [currentUserId]
  );

  useEffect(() => {
    if (!currentUserId) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    void loadNotifications(false);

    const pollId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications(true);
      }
    }, 30000);

    const onRefreshEvent = () => {
      void loadNotifications(true);
    };
    const onFocus = () => {
      void loadNotifications(true);
    };

    window.addEventListener("qa:notifications-updated", onRefreshEvent);
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(pollId);
      window.removeEventListener("qa:notifications-updated", onRefreshEvent);
      window.removeEventListener("focus", onFocus);
    };
  }, [currentUserId, loadNotifications]);

  useEffect(() => {
    if (!open) return;
    void loadNotifications(true);

    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, loadNotifications]);

  const handleMarkAllRead = async () => {
    if (busyAction || unreadCount === 0) return;
    setBusyAction(true);
    const now = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => (n.read_at ? n : { ...n, read_at: now }))
    );
    setUnreadCount(0);
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mark_all_read: true }),
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleClearRead = async () => {
    if (busyAction) return;
    setBusyAction(true);
    setNotifications((prev) => prev.filter((n) => !n.read_at));
    try {
      await fetch("/api/notifications", {
        method: "DELETE",
        credentials: "same-origin",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleClickItem = async (item: QaNotification) => {
    if (!item.read_at) {
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read_at: now } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      void fetch("/api/notifications", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      }).catch(() => {});
    }
    setOpen(false);
    if (item.card_id) {
      router.push(`/boards?card=${encodeURIComponent(item.card_id)}`);
    } else {
      router.push("/boards");
    }
  };

  const visibleItems = useMemo(
    () =>
      tab === "unread"
        ? notifications.filter((n) => !n.read_at)
        : notifications,
    [notifications, tab]
  );

  const hasReadItems = useMemo(
    () => notifications.some((n) => Boolean(n.read_at)),
    [notifications]
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Notificações"
        title={
          unreadCount > 0
            ? `${unreadCount} notificação(ões) não lida(s)`
            : "Notificações"
        }
        className={cn(
          "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors active:scale-90",
          open
            ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
            : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
        )}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9.5px] font-extrabold leading-none text-white shadow-xs ring-2 ring-[var(--gmax-surface)]">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 top-[72px] z-40 bg-slate-950/30 backdrop-blur-[1px] sm:hidden"
            />

            <motion.div
              role="dialog"
              aria-label="Central de Notificações"
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.14 }}
              className="fixed inset-x-3 top-[80px] z-50 flex max-h-[calc(100dvh-96px)] flex-col overflow-hidden rounded-2xl border border-[var(--gmax-border)] bg-[var(--gmax-surface)] shadow-2xl ring-1 ring-black/5 sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[min(430px,calc(100vw-2rem))] sm:max-h-[min(560px,calc(100dvh-100px))] dark:ring-white/10"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 border-b border-[var(--gmax-border)] bg-[var(--gmax-bg)]/70 px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                    <Bell className="h-4 w-4" />
                  </span>
                  <h2 className="truncate text-sm font-extrabold tracking-tight text-[var(--gmax-text)]">
                    Notificações
                  </h2>
                  {unreadCount > 0 && (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 ring-1 ring-inset ring-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400">
                      {unreadCount} {unreadCount === 1 ? "nova" : "novas"}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar notificações"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--gmax-text-muted)] transition-colors hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Segmented Tabs + Bulk Actions Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--gmax-border)] bg-[var(--gmax-surface)] px-4 py-2.5">
                <div
                  role="tablist"
                  aria-label="Filtrar notificações"
                  className="inline-flex shrink-0 items-center rounded-xl bg-[var(--gmax-bg)] p-1 ring-1 ring-inset ring-[var(--gmax-border)]/70"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "all"}
                    onClick={() => setTab("all")}
                    className={cn(
                      "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition-all",
                      tab === "all"
                        ? "bg-[var(--gmax-surface)] text-[var(--gmax-blue)] shadow-xs ring-1 ring-[var(--gmax-border)]/60"
                        : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                    )}
                  >
                    <span>Todas</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold",
                        tab === "all"
                          ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                          : "bg-[var(--gmax-surface-muted)] text-[var(--gmax-text-muted)]"
                      )}
                    >
                      {notifications.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "unread"}
                    onClick={() => setTab("unread")}
                    className={cn(
                      "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition-all",
                      tab === "unread"
                        ? "bg-[var(--gmax-surface)] text-[var(--gmax-blue)] shadow-xs ring-1 ring-[var(--gmax-border)]/60"
                        : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                    )}
                  >
                    <span>Não lidas</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold",
                        tab === "unread"
                          ? "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                          : "bg-[var(--gmax-surface-muted)] text-[var(--gmax-text-muted)]"
                      )}
                    >
                      {unreadCount}
                    </span>
                  </button>
                </div>

                {(unreadCount > 0 || hasReadItems) && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleMarkAllRead()}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--gmax-blue-soft)]/70 px-2.5 py-1.5 text-[11px] font-bold text-[var(--gmax-blue)] transition-colors hover:bg-[var(--gmax-blue-soft)] disabled:opacity-50"
                      >
                        <CheckCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>Marcar lidas</span>
                      </button>
                    )}
                    {hasReadItems && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleClearRead()}
                        title="Limpar notificações já lidas"
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent px-2.5 py-1.5 text-[11px] font-semibold text-[var(--gmax-text-muted)] transition-colors hover:border-rose-500/20 hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-50 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Limpar lidas</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* List */}
              <div className="qa-scroll min-h-0 flex-1 divide-y divide-[var(--gmax-border)]/70 overflow-y-auto">
                {loading && notifications.length === 0 ? (
                  <div className="flex items-center justify-center py-12 text-xs text-[var(--gmax-text-muted)]">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--gmax-blue)]" />
                    <span>Carregando notificações...</span>
                  </div>
                ) : visibleItems.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--gmax-bg)] text-[var(--gmax-blue)] ring-1 ring-inset ring-[var(--gmax-border)]">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-xs font-extrabold text-[var(--gmax-text)]">
                      {tab === "unread"
                        ? "Nenhuma notificação não lida"
                        : "Nenhuma notificação por enquanto"}
                    </p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--gmax-text-muted)]">
                      Quando um card for lançado para você ou para o QA, ele aparecerá aqui.
                    </p>
                  </div>
                ) : (
                  visibleItems.map((item) => {
                    const isUnread = !item.read_at;
                    const TypeIcon =
                      item.work_item_type === "bug"
                        ? Bug
                        : item.work_item_type === "alteracao"
                        ? GitCommitHorizontal
                        : item.work_item_type === "chat"
                        ? MessageSquare
                        : Layers;
                    const typeCls =
                      item.work_item_type === "bug"
                        ? "bg-rose-500/12 text-rose-600 ring-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400"
                        : item.work_item_type === "alteracao"
                        ? "bg-amber-500/15 text-amber-700 ring-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300"
                        : item.work_item_type === "chat"
                        ? "bg-sky-500/12 text-sky-600 ring-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400"
                        : "bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)] ring-[var(--gmax-blue)]/20";
                    const reasonLabel =
                      item.reason === "dev_and_qa"
                        ? "Dev & QA"
                        : item.reason === "qa_assigned"
                        ? "QA"
                        : "Dev vinculado";

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void handleClickItem(item)}
                        className={cn(
                          "group relative flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--gmax-bg)]/80",
                          isUnread &&
                            "bg-[var(--gmax-blue-soft)]/30 dark:bg-[var(--gmax-blue-soft)]/12"
                        )}
                      >
                        {isUnread && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-2.5 left-1 w-[3px] rounded-full bg-[var(--gmax-blue)]"
                          />
                        )}

                        <div
                          className={cn(
                            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
                            typeCls
                          )}
                        >
                          <TypeIcon className="h-4 w-4" />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={cn(
                                "line-clamp-1 text-[12.5px] leading-snug text-[var(--gmax-text)]",
                                isUnread ? "font-extrabold" : "font-bold"
                              )}
                            >
                              {item.title}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                              <span className="whitespace-nowrap text-[10.5px] font-medium text-[var(--gmax-text-muted)]">
                                {formatShortDateBr(item.created_at)}
                              </span>
                              {isUnread && (
                                <span
                                  aria-label="Não lida"
                                  className="h-2 w-2 shrink-0 rounded-full bg-rose-500 ring-2 ring-rose-500/20"
                                />
                              )}
                            </div>
                          </div>

                          <p className="line-clamp-2 break-words text-[11.5px] leading-relaxed text-[var(--gmax-text-muted)]">
                            {item.message}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-0.5 text-[10.5px] text-[var(--gmax-text-muted)]">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--gmax-border)] bg-[var(--gmax-bg)] px-1.5 py-0.5 font-semibold text-[var(--gmax-text)]">
                                <ShieldCheck className="h-3 w-3 text-[var(--gmax-blue)]" />
                                <span>{reasonLabel}</span>
                              </span>
                              {item.actor_name && (
                                <span className="truncate">
                                  por {item.actor_name}
                                </span>
                              )}
                            </div>
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--gmax-text-muted)] opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" />
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
