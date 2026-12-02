"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Edit3,
  GitCommitHorizontal,
  Plus,
  Save,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import {
  createDeveloper,
  deleteDeveloper,
  updateDeveloper,
} from "@/lib/qa-api";
import type { QaDeveloper } from "@/lib/types";
import { cn } from "@/lib/utils";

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

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("Desenvolvedor Full Stack");
  const [email, setEmail] = useState("");
  const [avatarColor, setAvatarColor] = useState("#0052A5");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setRole("Desenvolvedor Full Stack");
    setEmail("");
    setAvatarColor("#0052A5");
    setActive(true);
  };

  const startEdit = (dev: QaDeveloper) => {
    setEditingId(dev.id);
    setName(dev.name);
    setRole(dev.role);
    setEmail(dev.email);
    setAvatarColor(dev.avatar_color);
    setActive(dev.active);
    window.scrollTo({ top: 0, behavior: "smooth" });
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
          role: role.trim(),
          email: email.trim(),
          avatar_color: avatarColor,
          active,
        });
        notify(`Desenvolvedor "${name}" atualizado!`);
      } else {
        await createDeveloper({
          name: name.trim(),
          role: role.trim(),
          email: email.trim(),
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

  const handleDelete = async (dev: QaDeveloper) => {
    try {
      await deleteDeveloper(dev.id);
      await refreshAll();
      if (editingId === dev.id) resetForm();
      notify(`Desenvolvedor "${dev.name}" removido.`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover desenvolvedor.",
        "error"
      );
    }
  };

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
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[var(--gmax-text)]">
              Cadastro de Desenvolvedores
            </h1>
            <p className="text-sm text-[var(--gmax-text-muted)]">
              Gerencie os Devs responsáveis pelas alterações nas telas do ERP (Alexandre, Felipe, Eduardo, Gil, Vinicius e novos cadastros).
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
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

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Cargo / Especialidade
            </label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Desenvolvedor Full Stack"
              className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
          </div>

          <div>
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

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Cor de Identificação
            </label>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {AVATAR_COLORS.map((c) => (
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  key={c}
                  type="button"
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
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {developers.map((dev) => {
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
              className="rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs transition-colors hover:border-[var(--gmax-blue)]/45 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-extrabold text-white shadow-xs"
                    style={{ backgroundColor: dev.avatar_color }}
                  >
                    {dev.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-[var(--gmax-text)]">
                        {dev.name}
                      </h3>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          dev.active
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        )}
                      >
                        {dev.active ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--gmax-text-muted)]">
                      {dev.role}
                    </p>
                    {dev.email && (
                      <p className="text-xs text-[var(--gmax-text-muted)]">
                        {dev.email}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(dev)}
                    title="Editar desenvolvedor"
                    className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-blue)]"
                  >
                    <Edit3 className="h-4.5 w-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(dev)}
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
                      className="rounded-lg border bg-[var(--gmax-bg)] px-2.5 py-1 text-xs font-medium text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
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
      </section>
    </div>
  );
}
