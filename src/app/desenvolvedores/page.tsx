"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Edit3,
  GitCommitHorizontal,
  Link2,
  Plus,
  Save,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { getInitials } from "@/components/users/AvatarUploader";
import { useQa } from "@/context/QaContext";
import {
  createDeveloper,
  deleteDeveloper,
  updateDeveloper,
} from "@/lib/qa-api";
import {
  QA_USER_ROLE_OPTIONS,
  type QaDeveloper,
  type QaUserListItem,
} from "@/lib/types";
import { cn, matchesSearchQuery } from "@/lib/utils";

const AVATAR_COLORS = [
  "#0052A5",
  "#0D9488",
  "#7C3AED",
  "#D97706",
  "#E11D48",
  "#2563EB",
  "#059669",
  "#DB2777",
];

export default function DevelopersPage() {
  const { developers, screenReviews, refreshAll, notify } = useQa();

  const [systemUsers, setSystemUsers] = useState<QaUserListItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<string>("Front-end");
  const [email, setEmail] = useState("");
  const [userId, setUserId] = useState<string>("");
  const [avatarColor, setAvatarColor] = useState("#0052A5");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<QaDeveloper | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetch("/api/users", { cache: "no-store", credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; users?: QaUserListItem[] } | null) => {
        if (data?.ok && Array.isArray(data.users)) {
          setSystemUsers(data.users);
        }
      })
      .catch(() => {});
  }, []);

  const usersById = useMemo(() => {
    const map = new Map<string, QaUserListItem>();
    for (const u of systemUsers) map.set(u.id, u);
    return map;
  }, [systemUsers]);

  const roleOptions: SelectOption[] = useMemo(() => {
    const base: SelectOption[] = QA_USER_ROLE_OPTIONS.map((r) => ({
      value: r,
      label: r,
    }));
    if (
      role.trim() &&
      !(QA_USER_ROLE_OPTIONS as readonly string[]).includes(role)
    ) {
      base.push({ value: role, label: role });
    }
    return base;
  }, [role]);

  const userLinkOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Sem vínculo com usuário" },
      ...systemUsers
        .filter((u) => u.active && u.approval_status === "approved")
        .map((u) => ({
          value: u.id,
          label: u.full_name,
          description: `${u.job_title} • ${u.email}`,
          avatarText: getInitials(u.full_name),
        })),
    ],
    [systemUsers]
  );

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setRole("Front-end");
    setEmail("");
    setUserId("");
    setAvatarColor("#0052A5");
    setActive(true);
  };

  const startEdit = (dev: QaDeveloper) => {
    setEditingId(dev.id);
    setName(dev.name);
    setRole(dev.role || "Front-end");
    setEmail(dev.email);
    setUserId(dev.user_id ?? "");
    setAvatarColor(dev.avatar_color);
    setActive(dev.active);
    const scroller = document.getElementById("qa-main-scroll");
    if (scroller) {
      scroller.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSelectLinkedUser = (nextUserId: string) => {
    setUserId(nextUserId);
    if (!nextUserId) return;
    const picked = usersById.get(nextUserId);
    if (!picked) return;
    if (!email.trim() && picked.email) {
      setEmail(picked.email);
    }
    if (!name.trim() && picked.full_name) {
      setName(picked.full_name);
    }
    if (
      picked.job_title &&
      (QA_USER_ROLE_OPTIONS as readonly string[]).includes(picked.job_title)
    ) {
      setRole(picked.job_title);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify("Informe o nome do desenvolvedor.", "error");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateDeveloper(editingId, {
          name: name.trim(),
          role: role.trim() || "Front-end",
          email: email.trim(),
          user_id: userId || null,
          avatar_color: avatarColor,
          active,
        });
        notify(`Desenvolvedor "${name}" atualizado!`);
      } else {
        await createDeveloper({
          name: name.trim(),
          role: role.trim() || "Front-end",
          email: email.trim(),
          user_id: userId || null,
          avatar_color: avatarColor,
          active,
        });
        notify(`Desenvolvedor "${name}" cadastrado!`);
      }
      await refreshAll();
      resetForm();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar desenvolvedor.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteDeveloper(deleteTarget.id);
      await refreshAll();
      if (editingId === deleteTarget.id) resetForm();
      notify(`Desenvolvedor "${deleteTarget.name}" removido.`);
      setDeleteTarget(null);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover desenvolvedor.",
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  const filteredDevelopers = useMemo(() => {
    if (!searchQuery.trim()) return developers;
    return developers.filter((d) =>
      matchesSearchQuery(searchQuery, d.name, d.role, d.email)
    );
  }, [developers, searchQuery]);

  const metricsByDev = useMemo(() => {
    const map = new Map<
      string,
      { total: number; changed: number; screens: typeof screenReviews }
    >();
    for (const d of developers) {
      const revs = screenReviews.filter((r) => r.developer_id === d.id);
      map.set(d.id, {
        total: revs.length,
        changed: revs.filter((r) => r.has_changes).length,
        screens: revs,
      });
    }
    return map;
  }, [developers, screenReviews]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs sm:p-6">
        <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <Users className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-[var(--gmax-text)] sm:text-xl">
                Cadastro de Desenvolvedores
              </h1>
              <span className="rounded-full bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--gmax-blue)]">
                {developers.length} cadastrado(s)
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--gmax-text-muted)] sm:text-sm">
              Gerencie os Devs responsáveis pelas alterações nas telas do ERP e vincule-os aos usuários do sistema.
            </p>
          </div>
        </div>
      </div>

      {/* Formulário em tela dedicada (não modal) */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs"
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-5 w-5 text-[var(--gmax-blue)]" />
            <h2 className="text-base font-bold text-[var(--gmax-text)]">
              {editingId
                ? "Editar Desenvolvedor"
                : "Cadastrar Novo Desenvolvedor"}
            </h2>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
            >
              Cancelar edição
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Nome *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Lucas"
              className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Cargo / Especialidade
            </label>
            <CustomSelect
              value={role}
              onChange={setRole}
              options={roleOptions}
              placeholder="Selecione..."
            />
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              E-mail (opcional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="dev@gerentemax.com"
              className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-4">
            <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[var(--gmax-text)]">
              <Link2 className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
              <span>Usuário vinculado (opcional)</span>
            </label>
            <CustomSelect
              searchable
              value={userId}
              onChange={handleSelectLinkedUser}
              options={userLinkOptions}
              placeholder="Sem vínculo com usuário"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-12">
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Cor de Identificação
            </label>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {AVATAR_COLORS.map((c) => (
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  key={c}
                  type="button"
                  aria-label={`Selecionar cor ${c}`}
                  aria-pressed={avatarColor === c}
                  onClick={() => setAvatarColor(c)}
                  className={cn(
                    "h-7 w-7 rounded-full transition-transform",
                    avatarColor === c
                      ? "scale-110 ring-2 ring-[var(--gmax-text)] ring-offset-2 ring-offset-[var(--gmax-surface)]"
                      : "opacity-80 hover:opacity-100"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <button
            type="button"
            role="switch"
            aria-checked={active}
            onClick={() => setActive((v) => !v)}
            className="inline-flex items-center gap-3 text-sm font-medium text-[var(--gmax-text)]"
          >
            <span
              className={cn(
                "relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors",
                active ? "bg-[var(--gmax-blue)]" : "bg-[var(--gmax-border)]"
              )}
            >
              <motion.span
                layout
                transition={{ type: "spring", stiffness: 500, damping: 32 }}
                className={cn(
                  "h-5 w-5 rounded-full bg-white shadow-xs",
                  active ? "ml-auto" : "mr-auto"
                )}
              />
            </span>
            <span>Desenvolvedor ativo para seleção nas telas</span>
          </button>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
          >
            {editingId ? (
              <Save className="h-4.5 w-4.5" />
            ) : (
              <Plus className="h-4.5 w-4.5" />
            )}
            <span>
              {saving
                ? "Salvando..."
                : editingId
                ? "Salvar Alterações"
                : "Cadastrar Desenvolvedor"}
            </span>
          </motion.button>
        </div>
      </form>

      {/* Lista de Desenvolvedores */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[var(--gmax-text)]">
            Equipe ({filteredDevelopers.length})
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--gmax-text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar desenvolvedor..."
              className="min-h-[38px] w-full rounded-xl border bg-[var(--gmax-surface)] py-1.5 pr-8 pl-9 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpar busca"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-0.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredDevelopers.map((dev) => {
          const stats = metricsByDev.get(dev.id) ?? {
            total: 0,
            changed: 0,
            screens: [],
          };
          return (
            <motion.div
              layout
              whileHover={{ y: -2 }}
              key={dev.id}
              className="min-w-0 overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs transition-colors hover:border-[var(--gmax-blue)]/45 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-extrabold text-white shadow-xs"
                    style={{ backgroundColor: dev.avatar_color }}
                  >
                    {dev.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-bold text-[var(--gmax-text)]">
                        {dev.name}
                      </h3>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          dev.active
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        )}
                      >
                        {dev.active ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[var(--gmax-text-muted)]">
                      {dev.role}
                    </p>
                    {dev.email && (
                      <p className="truncate text-xs text-[var(--gmax-text-muted)]">
                        {dev.email}
                      </p>
                    )}
                    {dev.user_id && usersById.get(dev.user_id) && (
                      <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--gmax-blue)]">
                        <Link2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          Vinculado: {usersById.get(dev.user_id)!.full_name} (
                          {usersById.get(dev.user_id)!.email})
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(dev)}
                    aria-label={`Editar desenvolvedor ${dev.name}`}
                    title="Editar desenvolvedor"
                    className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-blue)]"
                  >
                    <Edit3 className="h-4.5 w-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(dev)}
                    aria-label={`Remover desenvolvedor ${dev.name}`}
                    title="Remover desenvolvedor"
                    className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-4.5 w-4.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-3 border-t pt-3.5 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-bg)] px-3 py-1.5 font-semibold text-[var(--gmax-text)]">
                  <CheckCircle2 className="h-4 w-4 text-[var(--gmax-blue)]" />
                  {stats.total} tela(s) atribuída(s)
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  <GitCommitHorizontal className="h-4 w-4" />
                  {stats.changed} com alteração
                </span>
              </div>

              {stats.screens.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {stats.screens.slice(0, 4).map((s) => (
                    <Link
                      key={s.id}
                      href={`/tela?key=${encodeURIComponent(s.screen_key)}`}
                      className="max-w-full truncate rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 text-xs font-medium text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                    >
                      {s.screen_name}
                    </Link>
                  ))}
                  {stats.screens.length > 4 && (
                    <span className="px-1.5 py-1 text-xs text-[var(--gmax-text-muted)]">
                      +{stats.screens.length - 4} mais
                    </span>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}

          {filteredDevelopers.length === 0 && (
            <div className="col-span-full rounded-2xl border border-dashed bg-[var(--gmax-surface)] p-10 text-center text-sm text-[var(--gmax-text-muted)]">
              {searchQuery.trim()
                ? `Nenhum desenvolvedor encontrado para "${searchQuery.trim()}".`
                : "Nenhum desenvolvedor cadastrado ainda."}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Remover desenvolvedor"
        confirmLabel="Remover"
        cancelLabel="Cancelar"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
        description={
          deleteTarget ? (
            <p>
              Tem certeza que deseja remover{" "}
              <strong className="text-[var(--gmax-text)]">
                {deleteTarget.name}
              </strong>
              ? Esta ação não pode ser desfeita.
            </p>
          ) : null
        }
      />
    </div>
  );
}
