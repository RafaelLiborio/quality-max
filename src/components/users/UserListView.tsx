"use client";

import React from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Mail,
  Monitor,
  Moon,
  Palette,
  Power,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import { QA_ACCENT_THEMES } from "@/context/QaContext";
import type { QaUserListItem } from "@/lib/types";
import { cn, formatShortDateBr } from "@/lib/utils";
import { getInitials } from "./AvatarUploader";

interface UserListViewProps {
  users: QaUserListItem[];
  currentUserId?: string;
  canAdminManage: boolean;
  busyUserId: string | null;
  onApproveUser: (user: QaUserListItem, status: "approved" | "rejected") => void;
  onEditSidebarAccess: (user: QaUserListItem) => void;
  onToggleActive: (user: QaUserListItem) => void;
  onDeleteUser: (user: QaUserListItem) => void;
}

export function UserListView({
  users,
  currentUserId,
  canAdminManage,
  busyUserId,
  onApproveUser,
  onEditSidebarAccess,
  onToggleActive,
  onDeleteUser,
}: UserListViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-xs">
      {/* Desktop Table Header */}
      <div className="hidden grid-cols-12 items-center gap-3 border-b bg-[var(--gmax-bg)]/70 px-5 py-3 text-[11px] font-extrabold tracking-wider text-[var(--gmax-text-muted)] uppercase lg:grid">
        <div className="col-span-4">Usuário</div>
        <div className="col-span-2">Status</div>
        <div className="col-span-2">Sidebar</div>
        <div className="col-span-1">Tema</div>
        <div className="col-span-1">Teams</div>
        <div className="col-span-2 text-right">Ações</div>
      </div>

      <div className="divide-y">
        {users.map((user) => {
          const isCurrentUser = currentUserId === user.id;
          const busy = busyUserId === user.id;
          const accentMeta =
            QA_ACCENT_THEMES.find((t) => t.id === user.accent_color) ??
            QA_ACCENT_THEMES[0];

          const teamsModeLabel =
            user.teams_delivery_mode === "email"
              ? "SMTP"
              : user.teams_delivery_mode === "webhook"
              ? "Webhook"
              : "Desktop";

          const TeamsIcon =
            user.teams_delivery_mode === "email"
              ? Mail
              : user.teams_delivery_mode === "webhook"
              ? Webhook
              : Monitor;

          const sidebarSummary =
            user.allowed_modules === null && user.allowed_screens === null
              ? "Acesso completo"
              : `${user.allowed_modules?.length ?? 0} mód. • ${user.allowed_screens?.length ?? 0} tela(s)`;

          return (
            <div
              key={user.id}
              className={cn(
                "relative flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-[var(--gmax-bg)]/45 sm:px-5 lg:grid lg:grid-cols-12 lg:items-center lg:gap-3",
                isCurrentUser && "bg-[var(--gmax-blue-soft)]/30",
                !user.active && "opacity-75"
              )}
            >
              {/* Left Accent Stripe */}
              <div
                className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full"
                style={{ backgroundColor: accentMeta.color }}
              />

              {/* Usuário */}
              <div className="flex min-w-0 items-center gap-3 lg:col-span-4">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--gmax-border)] text-xs font-extrabold text-white shadow-xs"
                  style={{
                    background: user.avatar_url
                      ? "var(--gmax-surface-muted)"
                      : `linear-gradient(135deg, ${accentMeta.color}, color-mix(in oklab, ${accentMeta.color} 65%, #06b6d4))`,
                  }}
                >
                  {user.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatar_url}
                      alt={user.full_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(user.full_name)
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-extrabold text-[var(--gmax-text)]">
                      {user.full_name}
                    </span>
                    {isCurrentUser && (
                      <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--gmax-blue)]">
                        Você
                      </span>
                    )}
                    {user.is_admin && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                        <Shield className="h-2.5 w-2.5" />
                        <span>Admin</span>
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs font-medium text-[var(--gmax-text-muted)]">
                    {user.job_title} • {user.email}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--gmax-text-muted)] lg:hidden">
                    {user.last_login_at
                      ? `Último acesso: ${formatShortDateBr(user.last_login_at)}`
                      : `Criado em ${formatShortDateBr(user.created_at)}`}
                  </div>
                </div>
              </div>

              {/* Mobile / Tablet Compact Metadata Grid */}
              <div className="flex flex-wrap items-center gap-2 text-xs lg:contents">
                {/* Status */}
                <div className="lg:col-span-2">
                  {user.approval_status === "pending" ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      <Clock className="h-3 w-3" />
                      <span>Aguardando</span>
                    </span>
                  ) : user.approval_status === "rejected" ? (
                    <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                      Recusado
                    </span>
                  ) : (
                    <span
                      className={cn(
                        "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
                        user.active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      )}
                    >
                      {user.active ? "Ativo" : "Inativo"}
                    </span>
                  )}
                  <div className="mt-0.5 hidden text-[10.5px] text-[var(--gmax-text-muted)] lg:block">
                    {user.last_login_at
                      ? formatShortDateBr(user.last_login_at)
                      : `Criado: ${formatShortDateBr(user.created_at)}`}
                  </div>
                </div>

                {/* Sidebar */}
                <div className="min-w-0 lg:col-span-2">
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--gmax-text)]">
                    <Layers className="h-3 w-3 shrink-0 text-[var(--gmax-blue)]" />
                    <span className="truncate">{sidebarSummary}</span>
                  </span>
                </div>

                {/* Tema + Cor */}
                <div className="lg:col-span-1">
                  <span
                    title={`Tema ${user.theme_mode === "dark" ? "Escuro" : "Claro"} • ${accentMeta.label}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--gmax-bg)] px-2 py-1 text-[11px] font-semibold text-[var(--gmax-text)]"
                  >
                    {user.theme_mode === "dark" ? (
                      <Moon className="h-3 w-3 text-indigo-400" />
                    ) : (
                      <Sun className="h-3 w-3 text-amber-500" />
                    )}
                    <Palette className="hidden h-3 w-3 text-[var(--gmax-text-muted)] xl:hidden" />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: accentMeta.color }}
                    />
                  </span>
                </div>

                {/* Teams */}
                <div className="lg:col-span-1">
                  {user.teams_configured ? (
                    <span
                      title={
                        user.teams_enabled
                          ? `${teamsModeLabel} ativo`
                          : `${teamsModeLabel} pausado`
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      <TeamsIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{teamsModeLabel}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      <Sparkles className="h-3 w-3 shrink-0" />
                      <span>Pendente</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Ações */}
              <div className="flex flex-wrap items-center gap-1.5 lg:col-span-2 lg:justify-end">
                {canAdminManage && !isCurrentUser ? (
                  <>
                    {user.approval_status === "pending" && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onApproveUser(user, "approved")}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" />
                          <span>Aprovar</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onApproveUser(user, "rejected")}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          <X className="h-3 w-3" />
                          <span>Recusar</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onEditSidebarAccess(user)}
                      title="Contratar módulos e telas da sidebar"
                      className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)] disabled:opacity-50"
                    >
                      <Layers className="h-3 w-3" />
                      <span>Módulos</span>
                    </button>
                    {user.approval_status === "approved" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onToggleActive(user)}
                        title={user.active ? "Inativar usuário" : "Reativar usuário"}
                        className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] disabled:opacity-50"
                      >
                        <Power className="h-3 w-3" />
                        <span>{user.active ? "Inativar" : "Ativar"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDeleteUser(user)}
                      title="Excluir usuário"
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Excluir</span>
                    </button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--gmax-text-muted)]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{isCurrentUser ? "Conta atual" : "Somente leitura"}</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
