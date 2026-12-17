"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Briefcase,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Save,
  User,
  X,
} from "lucide-react";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { QA_ACCENT_THEMES, useQa } from "@/context/QaContext";
import { QA_USER_ROLE_OPTIONS, type QaUserPublic } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AvatarUploader } from "./AvatarUploader";

const ROLE_SELECT_OPTIONS: SelectOption[] = QA_USER_ROLE_OPTIONS.map((role) => ({
  value: role,
  label: role,
}));

interface UserProfileEditorModalProps {
  open: boolean;
  user: QaUserPublic;
  onClose: () => void;
  onUpdated: (next: QaUserPublic) => void;
}

export function UserProfileEditorModal({
  open,
  user,
  onClose,
  onUpdated,
}: UserProfileEditorModalProps) {
  const { notify } = useQa();
  const backdropMouseDownRef = useRef(false);

  const [tab, setTab] = useState<"profile" | "security">("profile");
  const [fullName, setFullName] = useState(user.full_name);
  const [jobTitle, setJobTitle] = useState(user.job_title);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user.avatar_url);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  const [currentTeamsPassword, setCurrentTeamsPassword] = useState("");
  const [newTeamsPassword, setNewTeamsPassword] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlockedFields, setUnlockedFields] = useState<Record<string, boolean>>({});

  const unlockField = (field: string, el?: HTMLInputElement | null) => {
    if (el && el.readOnly) {
      el.readOnly = false;
    }
    setUnlockedFields((prev) =>
      prev[field] ? prev : { ...prev, [field]: true }
    );
  };

  useEffect(() => {
    if (open) {
      setTab("profile");
      setFullName(user.full_name);
      setJobTitle(user.job_title);
      setAvatarUrl(user.avatar_url);
      setCurrentPassword("");
      setNewPassword("");
      setCurrentTeamsPassword("");
      setNewTeamsPassword("");
      setShowPasswords(false);
      setUnlockedFields({});
      setError(null);
    }
  }, [open, user]);

  useEffect(() => {
    setUnlockedFields({});
  }, [tab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const accentHex =
    QA_ACCENT_THEMES.find((t) => t.id === user.accent_color)?.color ?? "#4c38ab";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        full_name: fullName.trim(),
        job_title: jobTitle.trim(),
        avatar_url: avatarUrl,
      };
      if (newPassword.trim()) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }
      if (newTeamsPassword.trim()) {
        payload.current_teams_password = currentTeamsPassword;
        payload.new_teams_password = newTeamsPassword.trim();
      }

      const res = await fetch("/api/users/me", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        user?: QaUserPublic;
        error?: string;
      };
      if (!res.ok || !data?.ok || !data.user) {
        throw new Error(data?.error || "Erro ao salvar alterações.");
      }

      onUpdated(data.user);
      notify("Perfil atualizado com sucesso!");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar alterações."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => {
            backdropMouseDownRef.current =
              e.target === e.currentTarget &&
              e.button === 0 &&
              !e.ctrlKey &&
              !e.metaKey;
          }}
          onClick={(e) => {
            if (
              backdropMouseDownRef.current &&
              e.target === e.currentTarget &&
              !e.ctrlKey &&
              !e.metaKey
            ) {
              onClose();
            }
            backdropMouseDownRef.current = false;
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.14 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-[var(--gmax-text)]">
                  Editar perfil
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-2 border-b bg-[var(--gmax-bg)]/50 px-6 py-2.5">
              <button
                type="button"
                onClick={() => setTab("profile")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors",
                  tab === "profile"
                    ? "bg-[var(--gmax-blue)] text-white"
                    : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                <User className="h-3.5 w-3.5" />
                <span>Perfil</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("security")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors",
                  tab === "security"
                    ? "bg-[var(--gmax-blue)] text-white"
                    : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Segurança</span>
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSave(e)}
              autoComplete="off"
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="qa-scroll flex-1 space-y-4 overflow-y-auto p-6">
                {tab === "profile" ? (
                  <>
                    <div className="rounded-2xl border bg-[var(--gmax-bg)]/50 p-4">
                      <AvatarUploader
                        value={avatarUrl}
                        name={fullName}
                        accentColor={accentHex}
                        onChange={setAvatarUrl}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                        <User className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                        <span>Nome completo</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--gmax-text)]">
                        <Briefcase className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
                        <span>Cargo</span>
                      </label>
                      <CustomSelect
                        value={
                          (QA_USER_ROLE_OPTIONS as readonly string[]).includes(
                            jobTitle
                          )
                            ? jobTitle
                            : "QA"
                        }
                        onChange={setJobTitle}
                        options={ROLE_SELECT_OPTIONS}
                        placeholder="Selecione..."
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-5">
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => setShowPasswords((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--gmax-blue)] hover:underline"
                      >
                        {showPasswords ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {showPasswords ? "Ocultar senhas" : "Mostrar senhas"}
                        </span>
                      </button>
                    </div>

                    <div className="space-y-3 rounded-2xl border bg-[var(--gmax-bg)]/50 p-4">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--gmax-text)]">
                        <Lock className="h-4 w-4 text-[var(--gmax-blue)]" />
                        <span>Senha de acesso</span>
                      </div>
                      <input
                        type={showPasswords ? "text" : "password"}
                        name="qa_profile_current_secret"
                        autoComplete="new-password"
                        readOnly={!unlockedFields.currentPassword}
                        onPointerDown={(e) =>
                          unlockField("currentPassword", e.currentTarget)
                        }
                        onFocus={(e) =>
                          unlockField("currentPassword", e.currentTarget)
                        }
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Senha atual"
                        className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                      <input
                        type={showPasswords ? "text" : "password"}
                        name="qa_profile_new_secret"
                        autoComplete="new-password"
                        readOnly={!unlockedFields.newPassword}
                        onPointerDown={(e) =>
                          unlockField("newPassword", e.currentTarget)
                        }
                        onFocus={(e) =>
                          unlockField("newPassword", e.currentTarget)
                        }
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Nova senha"
                        className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-3 rounded-2xl border bg-[var(--gmax-bg)]/50 p-4">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--gmax-text)]">
                        <KeyRound className="h-4 w-4 text-amber-500" />
                        <span>Senha do Teams</span>
                      </div>
                      <input
                        type={showPasswords ? "text" : "password"}
                        name="qa_profile_current_teams_pin"
                        autoComplete="new-password"
                        readOnly={!unlockedFields.currentTeamsPassword}
                        onPointerDown={(e) =>
                          unlockField("currentTeamsPassword", e.currentTarget)
                        }
                        onFocus={(e) =>
                          unlockField("currentTeamsPassword", e.currentTarget)
                        }
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        value={currentTeamsPassword}
                        onChange={(e) => setCurrentTeamsPassword(e.target.value)}
                        placeholder="Senha atual do Teams"
                        className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                      <input
                        type={showPasswords ? "text" : "password"}
                        name="qa_profile_new_teams_pin"
                        autoComplete="new-password"
                        readOnly={!unlockedFields.newTeamsPassword}
                        onPointerDown={(e) =>
                          unlockField("newTeamsPassword", e.currentTarget)
                        }
                        onFocus={(e) =>
                          unlockField("newTeamsPassword", e.currentTarget)
                        }
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        value={newTeamsPassword}
                        onChange={(e) => setNewTeamsPassword(e.target.value)}
                        placeholder="Nova senha do Teams"
                        className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t bg-[var(--gmax-bg)]/60 px-6 py-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border bg-[var(--gmax-surface)] px-4 py-2 text-xs font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>{saving ? "Salvando..." : "Salvar"}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
