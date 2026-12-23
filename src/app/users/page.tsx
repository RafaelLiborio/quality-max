"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CloudCog,
  Edit3,
  LayoutGrid,
  List,
  Loader2,
  LogOut,
  Moon,
  Palette,
  Search,
  ShieldCheck,
  Star,
  Sun,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { getInitials } from "@/components/users/AvatarUploader";
import { UserCard } from "@/components/users/UserCard";
import { UserListView } from "@/components/users/UserListView";
import { UserProfileEditorModal } from "@/components/users/UserProfileEditorModal";
import { UserRegistrationWizard } from "@/components/users/UserRegistrationWizard";
import { UserSidebarAccessModal } from "@/components/users/UserSidebarAccessModal";
import { QA_ACCENT_THEMES, useQa } from "@/context/QaContext";
import type { QaUserListItem, QaUserPublic } from "@/lib/types";
import { cn, matchesSearchQuery } from "@/lib/utils";

const USERS_VIEW_MODE_STORAGE_KEY = "qualitymax_users_view_mode_v1";

export default function UsersPage() {
  const router = useRouter();
  const {
    currentUser,
    patchCurrentUserLocal,
    logoutUser,
    darkMode,
    toggleDarkMode,
    accentColor,
    pinnedKeys,
    notify,
  } = useQa();

  const [users, setUsers] = useState<QaUserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<QaUserListItem | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [accessTarget, setAccessTarget] = useState<QaUserListItem | null>(null);
  const [viewMode, setViewMode] = useState<"cards" | "list">("cards");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(USERS_VIEW_MODE_STORAGE_KEY);
      if (saved === "list" || saved === "cards") {
        setViewMode(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleChangeViewMode = (mode: "cards" | "list") => {
    setViewMode(mode);
    try {
      localStorage.setItem(USERS_VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error("Falha ao listar usuários.");
      const data = (await res.json()) as {
        ok?: boolean;
        users?: QaUserListItem[];
      };
      setUsers(Array.isArray(data?.users) ? data.users : []);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao carregar usuários.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (currentUser) {
      void loadUsers();
    }
  }, [currentUser, loadUsers]);

  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return users;
    return users.filter((u) =>
      matchesSearchQuery(searchQuery, u.full_name, u.email, u.job_title)
    );
  }, [users, searchQuery]);

  const activeAccentMeta =
    QA_ACCENT_THEMES.find((t) => t.id === accentColor) ?? QA_ACCENT_THEMES[0];

  const handleApproveUser = async (
    target: QaUserListItem,
    approval_status: "approved" | "rejected"
  ) => {
    setBusyUserId(target.id);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(target.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approval_status }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        approved_email_sent?: boolean;
        error?: string;
      };
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Erro ao processar aprovação.");
      }
      notify(
        approval_status === "approved"
          ? data.approved_email_sent
            ? `Acesso de ${target.full_name} aprovado e e-mail de confirmação enviado!`
            : `Acesso de ${target.full_name} aprovado!`
          : `Solicitação de ${target.full_name} recusada.`
      );
      await loadUsers();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar usuário.",
        "error"
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleActive = async (target: QaUserListItem) => {
    setBusyUserId(target.id);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(target.id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !target.active }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Erro ao alterar status.");
      }
      notify(
        target.active
          ? `Usuário ${target.full_name} inativado.`
          : `Usuário ${target.full_name} reativado.`
      );
      await loadUsers();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar usuário.",
        "error"
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget || deletingUser) return;
    setDeletingUser(true);
    setBusyUserId(deleteTarget.id);
    try {
      const res = await fetch(
        `/api/users/${encodeURIComponent(deleteTarget.id)}`,
        {
          method: "DELETE",
          credentials: "same-origin",
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Erro ao excluir usuário.");
      }
      notify(`Usuário ${deleteTarget.full_name} removido.`);
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao excluir usuário.",
        "error"
      );
    } finally {
      setDeletingUser(false);
      setBusyUserId(null);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    router.replace("/login");
  };

  return (
    <div className="@container mx-auto w-full max-w-6xl space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs sm:p-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <Users className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-[var(--gmax-text)] sm:text-xl">
              Users
            </h1>
            <p className="text-xs text-[var(--gmax-text-muted)]">
              Gerenciamento de contas e perfis de acesso.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setRegisterOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[var(--gmax-blue-hover)]"
        >
          <UserPlus className="h-4 w-4" />
          <span>Novo usuário</span>
        </button>
      </div>

      {/* Meu Perfil */}
      {currentUser && (
        <section className="relative overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs sm:p-6">
          <div
            className="absolute inset-x-0 top-0 h-1"
            style={{ backgroundColor: activeAccentMeta.color }}
          />
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <div
                className="flex h-18 w-18 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[var(--gmax-border)] text-xl font-extrabold text-white shadow-sm"
                style={{
                  background: currentUser.avatar_url
                    ? "var(--gmax-surface-muted)"
                    : `linear-gradient(135deg, ${activeAccentMeta.color}, #06b6d4)`,
                }}
              >
                {currentUser.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={currentUser.avatar_url}
                    alt={currentUser.full_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(currentUser.full_name)
                )}
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-[var(--gmax-text)] sm:text-lg">
                    {currentUser.full_name}
                  </span>
                  <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--gmax-blue)]">
                    Você
                  </span>
                  {currentUser.is_admin && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10.5px] font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                      <ShieldCheck className="h-3 w-3" />
                      <span>Administrador</span>
                    </span>
                  )}
                </div>
                <div className="text-xs font-medium text-[var(--gmax-text-muted)]">
                  {currentUser.job_title} • {currentUser.email}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <button
                    type="button"
                    onClick={toggleDarkMode}
                    className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)]"
                  >
                    {darkMode ? (
                      <Moon className="h-3 w-3 text-indigo-400" />
                    ) : (
                      <Sun className="h-3 w-3 text-amber-500" />
                    )}
                    <span>{darkMode ? "Tema Escuro" : "Tema Claro"}</span>
                  </button>
                  <span className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 font-semibold text-[var(--gmax-text)]">
                    <Palette className="h-3 w-3 text-[var(--gmax-blue)]" />
                    <span>{activeAccentMeta.label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 font-semibold text-[var(--gmax-text)]">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                    <span>{pinnedKeys.length} atalho(s)</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-700 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                    <CloudCog className="h-3 w-3" />
                    <span>Azure Compartilhado</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-xs font-bold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Editar perfil</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Listagem de Usuários */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[var(--gmax-text)]">
              Usuários ({filteredUsers.length})
            </h2>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--gmax-text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar usuário..."
                className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] py-1.5 pr-8 pl-9 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpar busca"
                  title="Limpar busca"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-0.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Modo de exibição"
              className="inline-flex shrink-0 items-center rounded-xl border bg-[var(--gmax-surface)] p-1 shadow-xs"
            >
              <button
                type="button"
                aria-pressed={viewMode === "cards"}
                onClick={() => handleChangeViewMode("cards")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors",
                  viewMode === "cards"
                    ? "bg-[var(--gmax-blue)] text-white shadow-xs"
                    : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => handleChangeViewMode("list")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors",
                  viewMode === "list"
                    ? "bg-[var(--gmax-blue)] text-white shadow-xs"
                    : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                <List className="h-3.5 w-3.5" />
                <span>Lista</span>
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border bg-[var(--gmax-surface)] py-14 text-xs font-semibold text-[var(--gmax-text-muted)]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--gmax-blue)]" />
            <span>Carregando usuários...</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-[var(--gmax-surface)] py-12 text-center text-sm text-[var(--gmax-text-muted)]">
            {searchQuery.trim() ? (
              <div className="space-y-2.5">
                <p>
                  Nenhum usuário encontrado para &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-bg)] px-3 py-1.5 text-xs font-bold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Limpar busca</span>
                </button>
              </div>
            ) : (
              "Nenhum usuário cadastrado ainda."
            )}
          </div>
        ) : viewMode === "list" ? (
          <UserListView
            users={filteredUsers}
            currentUserId={currentUser?.id}
            canAdminManage={Boolean(currentUser?.is_admin)}
            busyUserId={busyUserId}
            onApproveUser={(target, st) => void handleApproveUser(target, st)}
            onEditSidebarAccess={(target) => setAccessTarget(target)}
            onToggleActive={(target) => void handleToggleActive(target)}
            onDeleteUser={(target) => setDeleteTarget(target)}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
            {filteredUsers.map((u) => (
              <UserCard
                key={u.id}
                user={u}
                isCurrentUser={currentUser?.id === u.id}
                canAdminManage={Boolean(currentUser?.is_admin)}
                busy={busyUserId === u.id}
                onApproveUser={(target, st) => void handleApproveUser(target, st)}
                onEditSidebarAccess={(target) => setAccessTarget(target)}
                onToggleActive={(target) => void handleToggleActive(target)}
                onDeleteUser={(target) => setDeleteTarget(target)}
              />
            ))}
          </div>
        )}
      </section>

      <UserRegistrationWizard
        open={registerOpen}
        autoLogin={false}
        onClose={() => setRegisterOpen(false)}
        onSuccess={() => {
          void loadUsers();
        }}
      />

      {currentUser && (
        <UserProfileEditorModal
          open={profileOpen}
          user={currentUser}
          onClose={() => setProfileOpen(false)}
          onUpdated={(next: QaUserPublic) => {
            patchCurrentUserLocal(next);
            void loadUsers();
          }}
        />
      )}

      <UserSidebarAccessModal
        open={Boolean(accessTarget)}
        user={accessTarget}
        onClose={() => setAccessTarget(null)}
        onSaved={() => {
          void loadUsers();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Excluir usuário"
        confirmLabel="Excluir usuário"
        cancelLabel="Cancelar"
        loading={deletingUser}
        onCancel={() => {
          if (!deletingUser) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDeleteUser}
        description={
          deleteTarget ? (
            <div className="space-y-3">
              <p>
                Tem certeza que deseja excluir permanentemente este usuário? Esta ação não pode ser desfeita.
              </p>
              <div className="flex items-center gap-3 rounded-2xl border bg-[var(--gmax-bg)]/70 p-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--gmax-blue)] text-xs font-extrabold text-white">
                  {deleteTarget.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={deleteTarget.avatar_url}
                      alt={deleteTarget.full_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(deleteTarget.full_name)
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-[var(--gmax-text)]">
                    {deleteTarget.full_name}
                  </div>
                  <div className="truncate text-[11px] text-[var(--gmax-text-muted)]">
                    {deleteTarget.job_title} • {deleteTarget.email}
                  </div>
                </div>
              </div>
            </div>
          ) : null
        }
      />
    </div>
  );
}
