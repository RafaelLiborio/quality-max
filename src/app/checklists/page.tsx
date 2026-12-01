"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckSquare,
  ClipboardList,
  Edit3,
  Plus,
  Rocket,
  Save,
  Search,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import {
  deleteChecklistTemplate,
  launchChecklistToScreens,
  saveChecklistTemplate,
} from "@/lib/qa-api";
import type { QaChecklist } from "@/lib/types";
import { cn, formatShortDateBr } from "@/lib/utils";

interface DraftItem {
  key: string;
  title: string;
  description: string;
  required: boolean;
}

const makeDraftItem = (
  title = "",
  description = "",
  required = true
): DraftItem => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  title,
  description,
  required,
});

export default function ChecklistsPage() {
  const {
    allScreens,
    checklists,
    runs,
    developers,
    findScreenByKey,
    refreshAll,
    notify,
  } = useQa();

  // Editor de modelo
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Funcional");
  const [description, setDescription] = useState("");
  const [items, setItems] = useState<DraftItem[]>([makeDraftItem()]);
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Lançador para telas
  const [launchChecklistId, setLaunchChecklistId] = useState("");
  const [launchDeveloperId, setLaunchDeveloperId] = useState("");
  const [launchNotes, setLaunchNotes] = useState("");
  const [screenSearch, setScreenSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [selectedScreenKeys, setSelectedScreenKeys] = useState<string[]>([]);
  const [launching, setLaunching] = useState(false);

  const moduleOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of allScreens) set.add(s.moduleName);
    return Array.from(set);
  }, [allScreens]);

  const categorySelectOptions: SelectOption[] = useMemo(
    () => [
      { value: "Funcional", label: "Funcional", dotColor: "bg-blue-500" },
      { value: "UI / UX", label: "UI / UX", dotColor: "bg-violet-500" },
      { value: "Regressão", label: "Regressão", dotColor: "bg-amber-500" },
      {
        value: "Fiscal / Regras",
        label: "Fiscal / Regras",
        dotColor: "bg-emerald-500",
      },
      { value: "Geral", label: "Geral", dotColor: "bg-slate-400" },
    ],
    []
  );

  const checklistSelectOptions: SelectOption[] = useMemo(
    () =>
      checklists.map((c) => ({
        value: c.id,
        label: c.title,
        description: c.category,
        badge: `${c.items?.length ?? 0} itens`,
      })),
    [checklists]
  );

  const devSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Sem dev inicial" },
      ...developers.map((d) => ({
        value: d.id,
        label: d.name,
        description: d.role,
        avatarText: d.name.slice(0, 2).toUpperCase(),
        avatarColor: d.avatar_color,
      })),
    ],
    [developers]
  );

  const moduleSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: "all", label: "Todos módulos" },
      ...moduleOptions.map((m) => ({ value: m, label: m })),
    ],
    [moduleOptions]
  );

  const filteredScreens = useMemo(() => {
    const q = screenSearch.trim().toLowerCase();
    return allScreens.filter((s) => {
      if (moduleFilter !== "all" && s.moduleName !== moduleFilter) return false;
      if (!q) return true;
      return (
        s.label.toLowerCase().includes(q) ||
        s.screenKey.toLowerCase().includes(q) ||
        s.moduleName.toLowerCase().includes(q)
      );
    });
  }, [allScreens, screenSearch, moduleFilter]);

  const selectedScreenSet = useMemo(
    () => new Set(selectedScreenKeys),
    [selectedScreenKeys]
  );

  const resetEditor = () => {
    setEditingId(undefined);
    setTitle("");
    setCategory("Funcional");
    setDescription("");
    setItems([makeDraftItem()]);
  };

  const loadTemplateToEdit = (c: QaChecklist) => {
    setEditingId(c.id);
    setTitle(c.title);
    setCategory(c.category);
    setDescription(c.description);
    setItems(
      c.items && c.items.length > 0
        ? c.items.map((i) => makeDraftItem(i.title, i.description, i.required))
        : [makeDraftItem()]
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      notify("Informe um título para o checklist.", "error");
      return;
    }
    const validItems = items.filter((i) => i.title.trim().length > 0);
    if (validItems.length === 0) {
      notify("Adicione pelo menos 1 pergunta ao checklist.", "error");
      return;
    }

    setSavingTemplate(true);
    try {
      const saved = await saveChecklistTemplate({
        id: editingId,
        title,
        category,
        description,
        items: validItems.map(({ title: t, description: d, required: r }) => ({
          title: t,
          description: d,
          required: r,
        })),
      });
      await refreshAll();
      setLaunchChecklistId(saved.id);
      resetEditor();
      notify(
        editingId
          ? "Modelo de checklist atualizado!"
          : "Novo checklist criado com sucesso!"
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar checklist.",
        "error"
      );
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await deleteChecklistTemplate(id);
      await refreshAll();
      if (editingId === id) resetEditor();
      notify("Checklist excluído.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao excluir checklist.",
        "error"
      );
    }
  };

  const toggleScreenSelection = (key: string) => {
    setSelectedScreenKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleLaunch = async () => {
    const template =
      checklists.find((c) => c.id === launchChecklistId) ?? checklists[0];
    if (!template) {
      notify("Crie ou selecione um modelo de checklist primeiro.", "error");
      return;
    }
    if (selectedScreenKeys.length === 0) {
      notify("Selecione pelo menos uma tela para vincular.", "error");
      return;
    }

    const targets = selectedScreenKeys
      .map((k) => findScreenByKey(k))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .map((s) => ({
        screen_key: s.screenKey,
        screen_name: s.label,
        module_name: s.moduleName,
      }));

    setLaunching(true);
    try {
      await launchChecklistToScreens({
        checklist: template,
        screens: targets,
        developer_id: launchDeveloperId || null,
        notes: launchNotes,
      });
      await refreshAll();
      setSelectedScreenKeys([]);
      setLaunchNotes("");
      notify(
        `Checklist "${template.title}" lançado em ${targets.length} tela(s)!`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao lançar checklist.",
        "error"
      );
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[var(--gmax-text)]">
            Checklists & Lançamentos QA
          </h1>
          <p className="mt-0.5 text-sm text-[var(--gmax-text-muted)]">
            Crie modelos reutilizáveis de checklist e lance-os diretamente nas telas da sidebar do ERP.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Criador / Editor de Checklist */}
        <form
          onSubmit={handleSaveTemplate}
          className="space-y-4 rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs lg:col-span-6"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ClipboardList className="h-5 w-5 text-[var(--gmax-blue)]" />
              <h2 className="text-base font-bold text-[var(--gmax-text)]">
                {editingId ? "Editar Checklist" : "Criar Novo Checklist"}
              </h2>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetEditor}
                className="text-xs font-semibold text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              >
                Cancelar edição
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
                Título do Checklist *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Homologação de Cadastro de Frota"
                className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
                Categoria
              </label>
              <CustomSelect
                value={category}
                onChange={setCategory}
                options={categorySelectOptions}
                placeholder="Categoria..."
                menuMinWidth={180}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Descrição
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Objetivo deste checklist..."
              className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[13px] font-semibold text-[var(--gmax-text)]">
                Perguntas do Checklist ({items.length})
              </label>
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => setItems((prev) => [...prev, makeDraftItem()])}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--gmax-blue)]"
              >
                <Plus className="h-4 w-4" />
                <span>Adicionar Pergunta</span>
              </motion.button>
            </div>

            <div className="qa-scroll max-h-96 space-y-3 overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {items.map((item, idx) => (
                  <motion.div
                    key={item.key}
                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, height: 0, overflow: "hidden" }}
                    transition={{ duration: 0.16 }}
                    className="space-y-2.5 rounded-xl border bg-[var(--gmax-bg)]/60 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Square className="h-4 w-4 shrink-0 text-[var(--gmax-blue)]" />
                        <span className="text-xs font-bold text-[var(--gmax-text)]">
                          Pergunta {idx + 1}
                        </span>
                        <span className="rounded-md bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-blue)]">
                          Checkbox
                        </span>
                      </div>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          title="Remover pergunta"
                          className="rounded-lg p-1 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-[11.5px] font-semibold text-[var(--gmax-text-muted)]">
                        Pergunta *
                      </label>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, title: val } : it
                            )
                          );
                        }}
                        placeholder="Ex: O botão salvar valida todos os campos obrigatórios?"
                        className="w-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11.5px] font-semibold text-[var(--gmax-text-muted)]">
                        Descrição da resposta
                      </label>
                      <textarea
                        rows={2}
                        value={item.description}
                        onChange={(e) => {
                          const val = e.target.value;
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, description: val } : it
                            )
                          );
                        }}
                        placeholder="Descreva a resposta esperada ou o que validar ao marcar o checkbox..."
                        className="w-full rounded-xl border bg-[var(--gmax-surface)] px-3 py-2 text-xs text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={savingTemplate}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
          >
            <Save className="h-4.5 w-4.5" />
            <span>
              {savingTemplate
                ? "Salvando..."
                : editingId
                ? "Atualizar Modelo de Checklist"
                : "Salvar Modelo de Checklist"}
            </span>
          </motion.button>
        </form>

        {/* Lançador para Telas */}
        <div className="space-y-4 rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs lg:col-span-6">
          <div className="flex items-center gap-2.5">
            <Rocket className="h-5 w-5 text-[var(--gmax-blue)]" />
            <h2 className="text-base font-bold text-[var(--gmax-text)]">
              Lançar & Vincular Checklist às Telas
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
                Modelo de Checklist
              </label>
              <CustomSelect
                value={launchChecklistId || checklists[0]?.id || ""}
                onChange={setLaunchChecklistId}
                options={checklistSelectOptions}
                placeholder="Selecionar modelo..."
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
                Dev Responsável (opcional)
              </label>
              <CustomSelect
                value={launchDeveloperId}
                onChange={setLaunchDeveloperId}
                options={devSelectOptions}
                placeholder="Sem dev inicial"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
              <input
                type="text"
                value={screenSearch}
                onChange={(e) => setScreenSearch(e.target.value)}
                placeholder="Filtrar telas do ERP..."
                className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] py-2 pl-9 pr-3 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
              />
            </div>

            <CustomSelect
              value={moduleFilter}
              onChange={setModuleFilter}
              options={moduleSelectOptions}
              placeholder="Todos módulos"
              className="w-48"
            />
          </div>

          <div className="qa-scroll max-h-64 space-y-1 overflow-y-auto rounded-xl border bg-[var(--gmax-bg)]/50 p-2.5">
            {filteredScreens.map((s) => {
              const checked = selectedScreenSet.has(s.screenKey);
              return (
                <button
                  key={s.screenKey}
                  type="button"
                  onClick={() => toggleScreenSelection(s.screenKey)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors",
                    checked
                      ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                      : "hover:bg-[var(--gmax-surface)]"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {checked ? (
                      <CheckSquare className="h-4.5 w-4.5 shrink-0 text-[var(--gmax-blue)]" />
                    ) : (
                      <Square className="h-4.5 w-4.5 shrink-0 text-[var(--gmax-text-muted)]" />
                    )}
                    <span className="truncate">{s.label}</span>
                  </span>
                  <span className="ml-2 shrink-0 text-xs text-[var(--gmax-text-muted)]">
                    {s.moduleName}
                  </span>
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={launchNotes}
            onChange={(e) => setLaunchNotes(e.target.value)}
            placeholder="Nota de lançamento (ex: Sprint 14 / Release Homolog)..."
            className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
          />

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="button"
            disabled={launching || selectedScreenKeys.length === 0}
            onClick={handleLaunch}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            <Rocket className="h-4.5 w-4.5" />
            <span>
              {launching
                ? "Lançando..."
                : `Lançar em ${selectedScreenKeys.length} tela(s) selecionada(s)`}
            </span>
          </motion.button>
        </div>
      </div>

      {/* Modelos salvos */}
      <section className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs">
        <h2 className="mb-4 text-base font-bold text-[var(--gmax-text)]">
          Modelos de Checklist Cadastrados ({checklists.length})
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {checklists.map((c) => {
            const templateItems = c.items ?? [];
            const previewItems = templateItems.slice(0, 3);
            return (
              <div
                key={c.id}
                className="flex flex-col justify-between rounded-2xl border bg-[var(--gmax-bg)]/50 p-5 transition-colors hover:border-[var(--gmax-blue)]/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-md bg-[var(--gmax-blue-soft)] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[var(--gmax-blue)]">
                        {c.category}
                      </span>
                      <h3 className="mt-2 text-base font-bold text-[var(--gmax-text)]">
                        {c.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => loadTemplateToEdit(c)}
                        title="Editar modelo"
                        className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-blue)]"
                      >
                        <Edit3 className="h-4.5 w-4.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(c.id)}
                        title="Excluir modelo"
                        className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-4.5 w-4.5" />
                      </button>
                    </div>
                  </div>
                  {c.description && (
                    <p className="mt-1.5 text-sm text-[var(--gmax-text-muted)]">
                      {c.description}
                    </p>
                  )}

                  {previewItems.length > 0 && (
                    <ul className="mt-3 space-y-1.5 rounded-xl border bg-[var(--gmax-surface)]/80 p-3">
                      {previewItems.map((it) => (
                        <li
                          key={it.id}
                          className="flex items-start gap-2 text-xs text-[var(--gmax-text)]"
                        >
                          <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--gmax-blue)]" />
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold">{it.title}</span>
                            {it.description && (
                              <span className="block truncate text-[11px] text-[var(--gmax-text-muted)]">
                                {it.description}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                      {templateItems.length > 3 && (
                        <li className="pt-0.5 text-[11px] font-semibold text-[var(--gmax-blue)]">
                          +{templateItems.length - 3} pergunta(s)
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-[var(--gmax-text-muted)]">
                  <span>
                    {templateItems.length}{" "}
                    {templateItems.length === 1 ? "pergunta" : "perguntas"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLaunchChecklistId(c.id)}
                    className="font-semibold text-[var(--gmax-blue)] hover:underline"
                  >
                    Selecionar para lançar ↑
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Checklists lançados */}
      <section className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs">
        <h2 className="mb-4 text-base font-bold text-[var(--gmax-text)]">
          Checklists Lançados nas Telas ({runs.length})
        </h2>
        {runs.length === 0 ? (
          <p className="text-sm text-[var(--gmax-text-muted)]">
            Nenhum checklist foi lançado nas telas ainda.
          </p>
        ) : (
          <div className="space-y-2.5">
            {runs.map((r) => {
              const statusInfo =
                r.status === "concluido"
                  ? {
                      label: "Concluído",
                      cls: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
                    }
                  : r.status === "reprovado"
                  ? {
                      label: "Com reprovação",
                      cls: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
                    }
                  : {
                      label: "Em andamento",
                      cls: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
                    };

              return (
                <Link
                  key={r.id}
                  href={`/tela?key=${encodeURIComponent(r.screen_key)}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-bg)]/50 px-4 py-3 text-sm transition-colors hover:border-[var(--gmax-blue)]"
                >
                  <div>
                    <span className="font-bold text-[var(--gmax-text)]">
                      {r.title}
                    </span>
                    <span className="mx-2 text-[var(--gmax-text-muted)]">
                      →
                    </span>
                    <span className="font-semibold text-[var(--gmax-blue)]">
                      {r.screen_name}
                    </span>
                    <span className="ml-2 text-xs text-[var(--gmax-text-muted)]">
                      ({r.module_name})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[var(--gmax-text-muted)]">
                    <span>{formatShortDateBr(r.launched_at)}</span>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 font-semibold",
                        statusInfo.cls
                      )}
                    >
                      {statusInfo.label}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
