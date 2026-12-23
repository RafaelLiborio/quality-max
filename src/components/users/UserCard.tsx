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

interface UserCardProps {
  user: QaUserListItem;
  isCurrentUser: boolean;
  canAdminManage: boolean;
  busy?: boolean;
  onApproveUser?: (user: QaUserListItem, status: "approved" | "rejected") => void;
  onEditSidebarAccess?: (user: QaUserListItem) => void;
  onToggleActive?: (user: QaUserListItem) => void;
  onDeleteUser?: (user: QaUserListItem) => void;
}

export function UserCard({
  user,
  isCurrentUser,
  canAdminManage,
  busy = false,
  onApproveUser,
  onEditSidebarAccess,
  onToggleActive,
  onDeleteUser,
}: UserCardProps) {
  const accentMeta =
    QA_ACCENT_THEMES.find((t) => t.id === user.accent_color) ??
    QA_ACCENT_THEMES[0];

  const teamsModeLabel =
    user.teams_delivery_mode === "email"
      ? "E-mail do Canal (SMTP)"
      : user.teams_delivery_mode === "webhook"
      ? "Webhook Teams"
      : "Teams Desktop";

  const TeamsIcon =
    user.teams_delivery_mode === "email"
      ? Mail
      : user.teams_delivery_mode === "webhook"
      ? Webhook
      : Monitor;

  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs transition-[border-color,box-shadow] duration-150 hover:shadow-md",
        isCurrentUser
          ? "border-[var(--gmax-blue)]/50 ring-1 ring-[var(--gmax-blue)]/15"
          : "hover:border-[var(--gmax-blue)]/40",
        !user.active && "opacity-70"
      )}
    >
      <div
        className="absolute inset-x-0 top-0 h-1"
        style={{ backgroundColor: accentMeta.color }}
      />

      <div className="space-y-4">
        {/* Header: Avatar + Name + Badges */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--gmax-border)] text-sm font-extrabold text-white shadow-xs"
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

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="truncate text-sm font-extrabold text-[var(--gmax-text)]">
                  {user.full_name}
                </h3>
                {isCurrentUser && (
                  <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--gmax-blue)]">
                    Você
                  </span>
                )}
              </div>
              <p className="truncate text-xs font-medium text-[var(--gmax-text-muted)]">
                {user.job_title}
              </p>
              <p className="mt-0.5 truncate text-[11.5px] text-[var(--gmax-text-muted)]">
                {user.email}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            {user.is_admin && (
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Shield className="h-2.5 w-2.5" />
                <span>Admin</span>
              </span>
            )}
            {user.approval_status === "pending" ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                <Clock className="h-2.5 w-2.5" />
                <span>Aguardando</span>
              </span>
            ) : user.approval_status === "rejected" ? (
              <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                Recusado
              </span>
            ) : (
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                  user.active
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                {user.active ? "Ativo" : "Inativo"}
              </span>
            )}
          </div>
        </div>

        {/* Personal Preferences & Teams Status */}
        <div className="grid grid-cols-1 gap-2 rounded-xl border bg-[var(--gmax-bg)]/60 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[var(--gmax-text-muted)]">
              {user.theme_mode === "dark" ? (
                <Moon className="h-3.5 w-3.5 text-indigo-400" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-500" />
              )}
              <span>Tema:</span>
            </span>
            <span className="font-semibold text-[var(--gmax-text)]">
              {user.theme_mode === "dark" ? "Escuro" : "Claro"}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[var(--gmax-text-muted)]">
              <Palette className="h-3.5 w-3.5" />
              <span>Cor:</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--gmax-text)]">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: accentMeta.color }}
              />
              <span>{accentMeta.label}</span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[var(--gmax-text-muted)]">
              <Layers className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
              <span>Sidebar:</span>
            </span>
            <span className="font-semibold text-[var(--gmax-text)]">
              {user.allowed_modules === null && user.allowed_screens === null
                ? "Acesso completo"
                : `${user.allowed_modules?.length ?? 0} mód. • ${user.allowed_screens?.length ?? 0} tela(s)`}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 border-t pt-2">
            <span className="inline-flex items-center gap-1.5 text-[var(--gmax-text-muted)]">
              <TeamsIcon className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
              <span>Teams:</span>
            </span>
            {user.teams_configured ? (
              <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {user.teams_enabled ? teamsModeLabel : `${teamsModeLabel} (Pausado)`}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                <Sparkles className="h-3 w-3" />
                <span>Não configurado</span>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3 text-[11px] text-[var(--gmax-text-muted)]">
        <span>
          {user.last_login_at
            ? `Último acesso: ${formatShortDateBr(user.last_login_at)}`
            : `Criado em ${formatShortDateBr(user.created_at)}`}
        </span>

        {canAdminManage && !isCurrentUser && (
          <div className="flex flex-wrap items-center gap-1.5">
            {user.approval_status === "pending" && onApproveUser && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onApproveUser(user, "approved")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Check className="h-3 w-3" />
                  <span>Aprovar</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onApproveUser(user, "rejected")}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <X className="h-3 w-3" />
                  <span>Recusar</span>
                </button>
              </>
            )}
            {onEditSidebarAccess && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onEditSidebarAccess(user)}
                title="Contratar módulos e telas da sidebar"
                className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-bg)] px-2 py-1 text-[11px] font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)] disabled:opacity-50"
              >
                <Layers className="h-3 w-3" />
                <span>Módulos</span>
              </button>
            )}
            {user.approval_status === "approved" && onToggleActive && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onToggleActive(user)}
                title={user.active ? "Inativar usuário" : "Reativar usuário"}
                className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-bg)] px-2 py-1 text-[11px] font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] disabled:opacity-50"
              >
                <Power className="h-3 w-3" />
                <span>{user.active ? "Inativar" : "Ativar"}</span>
              </button>
            )}
            {onDeleteUser && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onDeleteUser(user)}
                title="Excluir usuário"
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
                <span>Excluir</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
