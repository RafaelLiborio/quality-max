"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Edit3,
  ExternalLink,
  FolderPlus,
  Layers,
  Link2,
  Loader2,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Search,
  Square,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { ErpIcon } from "@/components/ui/ErpIcon";
import {
  ERP_ICON_CATALOG,
  type ErpIconName,
  type FlatErpScreen,
} from "@/data/erp-navigation";
import {
  createCustomNode,
  deleteCustomNode,
  hideSidebarScreen,
  restoreSidebarScreen,
  updateCustomNode,
} from "@/lib/qa-api";
import type { QaCustomNode, QaHiddenScreen } from "@/lib/types";
import { cn, formatShortDateBr, matchesSearchQuery } from "@/lib/utils";

type SidebarDeleteTarget =
  | { kind: "erp-screen"; screen: FlatErpScreen }
  | { kind: "custom-node"; node: QaCustomNode };

export default function ModulesManagerPage() {
  const {
    customNodes,
    hiddenScreens,
    parentTargets,
    allScreens,
    findScreenByKey,
    refreshAll,
    notify,
  } = useQa();

  // 4 campos solicitados:
  // 1) Nome da tela ou módulo
  // 2) Boolean se é Tela (false) ou Módulo (true)
  // 3) Vincular com que módulo ou telas
  // 4) Etiqueta com os ícones das outras telas
  const [editingNode, setEditingNode] = useState<QaCustomNode | null>(null);
  const [name, setName] = useState("");
  const [isModule, setIsModule] = useState(false);
  const [parentId, setParentId] = useState<string>("cad-group-util");
  const [linkedScreenKeys, setLinkedScreenKeys] = useState<string[]>([]);
  const [icon, setIcon] = useState<ErpIconName>("box");

  const [iconSearch, setIconSearch] = useState("");
  const [screenSearch, setScreenSearch] = useState("");
  const [saving, setSaving] = useState(false);

  // Gerenciamento de telas ativas e excluídas da sidebar
  const [sidebarTab, setSidebarTab] = useState<"active" | "hidden">("active");
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [sidebarModuleFilter, setSidebarModuleFilter] = useState("all");
  const [sidebarOriginFilter, setSidebarOriginFilter] = useState<
    "all" | "erp" | "custom"
  >("all");
  const [restoringKey, setRestoringKey] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SidebarDeleteTarget | null>(
    null
  );
  const [deletingTarget, setDeletingTarget] = useState(false);
  const deleteBackdropDownRef = useRef(false);

  useEffect(() => {
    if (!deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deletingTarget) {
        setDeleteTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteTarget, deletingTarget]);

  const resetForm = () => {
    setEditingNode(null);
    setName("");
    setIsModule(false);
    setParentId("cad-group-util");
    setLinkedScreenKeys([]);
    setIcon("box");
    setScreenSearch("");
  };

  const handleToggleType = (nextIsModule: boolean) => {
    setIsModule(nextIsModule);
    if (nextIsModule) {
      // Módulo pode ficar direto no Rail (vazio) ou vinculado a outro módulo
      if (parentId === "cad-group-util" && !editingNode) {
        setParentId("");
      }
    } else if (!parentId) {
      setParentId("cad-group-util");
    }
  };

  const parentSelectOptions: SelectOption[] = useMemo(() => {
    const filteredTargets = editingNode
      ? parentTargets.filter((t) => t.id !== editingNode.id)
      : parentTargets;

    const base = filteredTargets.map((t) => ({
      value: t.id,
      label: t.label,
      description: t.breadcrumb,
      badge: t.isCustom ? "Custom" : "ERP",
    }));

    if (isModule) {
      return [
        {
          value: "",
          label: "Módulo Principal (barra azul lateral)",
          description: "Exibe direto na barra lateral esquerda junto aos módulos",
          dotColor: "bg-[var(--gmax-blue)]",
        },
        ...base,
      ];
    }

    return base;
  }, [parentTargets, isModule, editingNode]);

  const filteredIcons = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    if (!q) return ERP_ICON_CATALOG;
    return ERP_ICON_CATALOG.filter(
      (ic) =>
        ic.label.toLowerCase().includes(q) || ic.name.toLowerCase().includes(q)
    );
  }, [iconSearch]);

  const filteredScreensForLink = useMemo(() => {
    const q = screenSearch.trim().toLowerCase();
    return allScreens.filter((s) => {
      if (!q) return true;
      return (
        s.label.toLowerCase().includes(q) ||
        s.screenKey.toLowerCase().includes(q) ||
        s.moduleName.toLowerCase().includes(q)
      );
    });
  }, [allScreens, screenSearch]);

  const toggleLinkedScreen = (key: string) => {
    setLinkedScreenKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const startEdit = (node: QaCustomNode) => {
    setEditingNode(node);
    setName(node.name);
    setIsModule(node.is_module);
    setParentId(node.parent_id ?? "");
    setLinkedScreenKeys(node.linked_screen_keys ?? []);
    setIcon((node.icon as ErpIconName) || "box");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify("Informe o nome da tela ou módulo.", "error");
      return;
    }
    if (!isModule && !parentId) {
      notify("Selecione a qual módulo vincular esta nova tela.", "error");
      return;
    }

    setSaving(true);
    try {
      if (editingNode) {
        await updateCustomNode(editingNode.id, {
          name,
          is_module: isModule,
          screen_key: editingNode.screen_key,
          parent_id: parentId || null,
          linked_screen_keys: isModule ? linkedScreenKeys : [],
          icon,
        });
        notify(
          `${isModule ? "Módulo" : "Tela"} "${name.trim()}" atualizado(a)!`
        );
      } else {
        await createCustomNode({
          name,
          is_module: isModule,
          parent_id: parentId || null,
          linked_screen_keys: isModule ? linkedScreenKeys : [],
          icon,
        });
        notify(
          `${isModule ? "Módulo" : "Tela"} "${name.trim()}" cadastrado(a) e vinculado(a) à sidebar!`
        );
      }
      await refreshAll();
      resetForm();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar cadastro.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const customNodeByScreenKey = useMemo(() => {
    const map = new Map<string, QaCustomNode>();
    for (const node of customNodes) {
      if (!node.is_module && node.screen_key) {
        map.set(node.screen_key, node);
      }
    }
    return map;
  }, [customNodes]);

  const sidebarModuleOptions: SelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of allScreens) {
      if (!s.moduleName) continue;
      counts.set(s.moduleName, (counts.get(s.moduleName) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], "pt-BR")
    );
    return [
      {
        value: "all",
        label: "Todos os módulos",
        badge: String(allScreens.length),
      },
      ...sorted.map(([modName, cnt]) => ({
        value: modName,
        label: modName,
        badge: String(cnt),
      })),
    ];
  }, [allScreens]);

  const filteredSidebarScreens = useMemo(() => {
    return allScreens.filter((s) => {
      const isCustom = customNodeByScreenKey.has(s.screenKey);
      if (sidebarOriginFilter === "erp" && isCustom) return false;
      if (sidebarOriginFilter === "custom" && !isCustom) return false;
      if (sidebarModuleFilter !== "all" && s.moduleName !== sidebarModuleFilter) {
        return false;
      }
      if (sidebarSearch.trim()) {
        return matchesSearchQuery(
          sidebarSearch,
          s.label,
          s.moduleName,
          s.screenKey,
          s.breadcrumb.join(" ")
        );
      }
      return true;
    });
  }, [
    allScreens,
    customNodeByScreenKey,
    sidebarOriginFilter,
    sidebarModuleFilter,
    sidebarSearch,
  ]);

  const filteredHiddenScreens = useMemo(() => {
    if (!sidebarSearch.trim()) return hiddenScreens;
    return hiddenScreens.filter((h) =>
      matchesSearchQuery(sidebarSearch, h.label, h.module_name, h.screen_key)
    );
  }, [hiddenScreens, sidebarSearch]);

  const hasSidebarFilters =
    Boolean(sidebarSearch.trim()) ||
    sidebarModuleFilter !== "all" ||
    sidebarOriginFilter !== "all";

  const clearSidebarFilters = () => {
    setSidebarSearch("");
    setSidebarModuleFilter("all");
    setSidebarOriginFilter("all");
  };

  const confirmDeleteTarget = async () => {
    if (!deleteTarget || deletingTarget) return;
    setDeletingTarget(true);
    try {
      if (deleteTarget.kind === "custom-node") {
        const targetNode = deleteTarget.node;
        await deleteCustomNode(targetNode.id);
        await refreshAll();
        if (editingNode?.id === targetNode.id) resetForm();
        notify(`"${targetNode.name}" excluído(a) da sidebar.`);
      } else {
        const targetScreen = deleteTarget.screen;
        await hideSidebarScreen({
          screen_key: targetScreen.screenKey,
          label: targetScreen.label,
          module_name: targetScreen.moduleName,
        });
        await refreshAll();
        notify(`Tela "${targetScreen.label}" removida da sidebar.`);
      }
      setDeleteTarget(null);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao excluir item da sidebar.",
        "error"
      );
    } finally {
      setDeletingTarget(false);
    }
  };

  const handleRestoreHiddenScreen = async (item: QaHiddenScreen) => {
    if (restoringKey) return;
    setRestoringKey(item.screen_key);
    try {
      await restoreSidebarScreen(item.screen_key);
      await refreshAll();
      notify(`Tela "${item.label || item.screen_key}" restaurada na sidebar.`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao restaurar tela.",
        "error"
      );
    } finally {
      setRestoringKey(null);
    }
  };

  const parentLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of parentTargets) {
      map.set(p.id, p.breadcrumb);
    }
    return map;
  }, [parentTargets]);

  const previewSlug = useMemo(() => {
    const base = name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return `/custom/${base || "nova-tela"}`;
  }, [name]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <Layers className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[var(--gmax-text)]">
              Cadastro de Telas & Módulos
            </h1>
            <p className="text-sm text-[var(--gmax-text-muted)]">
              Cadastre novas telas ou módulos e vincule-os imediatamente à estrutura da sidebar do Quality Max.
            </p>
          </div>
        </div>
      </div>

      {/* Formulário com os 4 campos */}
      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-2.5">
            <FolderPlus className="h-5 w-5 text-[var(--gmax-blue)]" />
            <h2 className="text-base font-bold text-[var(--gmax-text)]">
              {editingNode
                ? `Editando: ${editingNode.name}`
                : "Novo Cadastro na Sidebar"}
            </h2>
          </div>

          {/* Preview ao vivo da etiqueta */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--gmax-text-muted)]">
              Preview:
            </span>
            <span className="inline-flex items-center gap-2 rounded-xl border bg-[var(--gmax-blue-soft)] px-3 py-1.5 text-sm font-semibold text-[var(--gmax-blue)]">
              <ErpIcon name={icon} className="h-4 w-4" />
              <span>{name.trim() || (isModule ? "Novo Módulo" : "Nova Tela")}</span>
              <span className="rounded bg-[var(--gmax-surface)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--gmax-text-muted)]">
                {isModule ? "Módulo" : "Tela"}
              </span>
            </span>
            {editingNode && (
              <button
                type="button"
                onClick={resetForm}
                className="ml-2 text-xs font-semibold text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              >
                Cancelar edição
              </button>
            )}
          </div>
        </div>

        {/* Linha 1: Campo 1 (Nome) + Campo 2 (Boolean Tela ou Módulo) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* CAMPO 1: Nome da tela ou módulo */}
          <div className="lg:col-span-7">
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              1. Nome da tela ou módulo *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                isModule
                  ? "Ex: Auditoria Fiscal, Portaria, RH..."
                  : "Ex: Conferência de Notas, Relatório de Pneus..."
              }
              className="min-h-[44px] w-full rounded-xl border bg-[var(--gmax-bg)] px-4 py-2.5 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
            {!isModule && (
              <p className="mt-1.5 text-xs text-[var(--gmax-text-muted)]">
                Rota QA gerada:{" "}
                <code className="rounded bg-[var(--gmax-bg)] px-1.5 py-0.5 font-mono text-[11.5px]">
                  {editingNode?.screen_key || previewSlug}
                </code>
              </p>
            )}
          </div>

          {/* CAMPO 2: Boolean se é Tela ou Módulo */}
          <div className="lg:col-span-5">
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              2. Tipo (Tela ou Módulo) *
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-xl border bg-[var(--gmax-bg)] p-1.5">
              <button
                type="button"
                onClick={() => handleToggleType(false)}
                className={cn(
                  "relative flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                  !isModule
                    ? "text-white"
                    : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                {!isModule && (
                  <motion.span
                    layoutId="custom-node-type-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-lg bg-[var(--gmax-blue)] shadow-xs"
                  />
                )}
                <Monitor className="relative z-10 h-4 w-4" />
                <span className="relative z-10">Tela</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleType(true)}
                className={cn(
                  "relative flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                  isModule
                    ? "text-white"
                    : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                )}
              >
                {isModule && (
                  <motion.span
                    layoutId="custom-node-type-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-lg bg-[var(--gmax-blue)] shadow-xs"
                  />
                )}
                <Layers className="relative z-10 h-4 w-4" />
                <span className="relative z-10">Módulo</span>
              </button>
            </div>
            <p className="mt-1.5 text-xs text-[var(--gmax-text-muted)]">
              {isModule
                ? "Módulo agrupa telas e outros submódulos na sidebar."
                : "Tela abre uma página de verificação QA (status, checklist e Ctrl+V)."}
            </p>
          </div>
        </div>

        {/* CAMPO 3: Vincular com qual módulo ou telas */}
        <div className="space-y-4 rounded-2xl border bg-[var(--gmax-bg)]/50 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Link2 className="h-4.5 w-4.5 text-[var(--gmax-blue)]" />
            <h3 className="text-sm font-bold text-[var(--gmax-text)]">
              3. Vincular com qual módulo ou telas
            </h3>
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              {isModule
                ? "Onde este novo módulo vai aparecer?"
                : "Vincular esta tela dentro de qual módulo / submódulo? *"}
            </label>
            <CustomSelect
              searchable
              value={parentId}
              onChange={setParentId}
              options={parentSelectOptions}
              placeholder="Selecionar módulo de destino..."
            />
          </div>

          {isModule && (
            <div className="space-y-3 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[13px] font-semibold text-[var(--gmax-text)]">
                  Vincular telas existentes dentro deste módulo (opcional —{" "}
                  {linkedScreenKeys.length} selecionada(s))
                </label>
                {linkedScreenKeys.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLinkedScreenKeys([])}
                    className="text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Limpar seleção
                  </button>
                )}
              </div>

              {linkedScreenKeys.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {linkedScreenKeys.map((key) => {
                    const meta = findScreenByKey(key);
                    return (
                      <span
                        key={key}
                        className="inline-flex items-center gap-1.5 rounded-full border bg-[var(--gmax-surface)] px-3 py-1 text-xs font-semibold text-[var(--gmax-text)]"
                      >
                        {meta && (
                          <ErpIcon
                            name={meta.icon}
                            className="h-3.5 w-3.5 text-[var(--gmax-blue)]"
                          />
                        )}
                        <span>{meta?.label ?? key}</span>
                        <button
                          type="button"
                          onClick={() => toggleLinkedScreen(key)}
                          className="rounded-full p-0.5 text-[var(--gmax-text-muted)] hover:text-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
                <input
                  type="text"
                  value={screenSearch}
                  onChange={(e) => setScreenSearch(e.target.value)}
                  placeholder="Buscar telas existentes do ERP para vincular a este módulo..."
                  className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-surface)] py-2 pl-9 pr-3 text-sm focus:border-[var(--gmax-blue)] focus:outline-none"
                />
              </div>

              <div className="qa-scroll max-h-52 space-y-1 overflow-y-auto rounded-xl border bg-[var(--gmax-surface)] p-2">
                {filteredScreensForLink.map((s) => {
                  const checked = linkedScreenKeys.includes(s.screenKey);
                  return (
                    <button
                      key={s.screenKey}
                      type="button"
                      onClick={() => toggleLinkedScreen(s.screenKey)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors",
                        checked
                          ? "bg-[var(--gmax-blue-soft)] font-semibold text-[var(--gmax-blue)]"
                          : "hover:bg-[var(--gmax-surface-muted)]"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {checked ? (
                          <CheckSquare className="h-4 w-4 shrink-0 text-[var(--gmax-blue)]" />
                        ) : (
                          <Square className="h-4 w-4 shrink-0 text-[var(--gmax-text-muted)]" />
                        )}
                        <ErpIcon
                          name={s.icon}
                          className="h-4 w-4 shrink-0 opacity-75"
                        />
                        <span className="truncate">{s.label}</span>
                      </span>
                      <span className="ml-2 shrink-0 text-xs text-[var(--gmax-text-muted)]">
                        {s.moduleName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* CAMPO 4: Etiqueta com os ícones das outras telas */}
        <div className="space-y-3.5 rounded-2xl border bg-[var(--gmax-bg)]/50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Tag className="h-4.5 w-4.5 text-[var(--gmax-blue)]" />
              <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                4. Etiqueta de Ícone (ícones oficiais do ERP)
              </h3>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--gmax-text-muted)]" />
              <input
                type="text"
                value={iconSearch}
                onChange={(e) => setIconSearch(e.target.value)}
                placeholder="Filtrar ícone..."
                className="w-full rounded-xl border bg-[var(--gmax-surface)] py-1.5 pl-9 pr-3 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {filteredIcons.map((ic) => {
              const selected = icon === ic.name;
              return (
                <motion.button
                  key={ic.name}
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => setIcon(ic.name)}
                  className={cn(
                    "relative flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 text-center transition-all",
                    selected
                      ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)] shadow-xs ring-2 ring-[var(--gmax-blue)]/20"
                      : "bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/50 hover:text-[var(--gmax-text)]"
                  )}
                >
                  {selected && (
                    <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--gmax-blue)] text-white">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                  <ErpIcon name={ic.name} className="h-5 w-5" />
                  <span className="line-clamp-1 w-full text-[11px] font-semibold">
                    {ic.label}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
          >
            {editingNode ? (
              <Save className="h-4.5 w-4.5" />
            ) : (
              <Plus className="h-4.5 w-4.5" />
            )}
            <span>
              {saving
                ? "Salvando..."
                : editingNode
                ? "Salvar Alterações"
                : `Cadastrar ${isModule ? "Módulo" : "Tela"} na Sidebar`}
            </span>
          </motion.button>
        </div>
      </form>

      {/* Gerenciar / Excluir Telas da Sidebar */}
      <section className="space-y-4 rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--gmax-text)]">
                Gerenciar Telas da Sidebar
              </h2>
              <p className="text-xs text-[var(--gmax-text-muted)]">
                Exclua telas que não fazem mais parte da sidebar ou restaure telas removidas quando precisar.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border bg-[var(--gmax-bg)] p-1">
            <button
              type="button"
              onClick={() => setSidebarTab("active")}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-bold transition-colors",
                sidebarTab === "active"
                  ? "bg-[var(--gmax-blue)] text-white shadow-xs"
                  : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              )}
            >
              Telas na Sidebar ({allScreens.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab("hidden")}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-bold transition-colors",
                sidebarTab === "hidden"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              )}
            >
              Excluídas ({hiddenScreens.length})
            </button>
          </div>
        </div>

        {/* Barra de busca e filtros */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-12">
          <div
            className={cn(
              "relative flex items-center",
              sidebarTab === "active"
                ? "md:col-span-2 lg:col-span-5"
                : "md:col-span-2 lg:col-span-12"
            )}
          >
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--gmax-text-muted)]" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Buscar tela por nome, módulo ou rota..."
              className="min-h-[40px] w-full rounded-xl border bg-[var(--gmax-bg)] py-2 pr-9 pl-9 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
            {sidebarSearch && (
              <button
                type="button"
                onClick={() => setSidebarSearch("")}
                title="Limpar busca"
                className="absolute right-2.5 rounded-lg p-1 text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {sidebarTab === "active" && (
            <>
              <div className="min-w-0 lg:col-span-4">
                <CustomSelect
                  size="sm"
                  searchable
                  value={sidebarModuleFilter}
                  onChange={setSidebarModuleFilter}
                  options={sidebarModuleOptions}
                  placeholder="Todos os módulos"
                />
              </div>

              <div className="flex min-w-0 items-center gap-1.5 lg:col-span-3">
                <div className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-xl border bg-[var(--gmax-bg)] p-1">
                  {(
                    [
                      { id: "all", label: "Todas" },
                      { id: "erp", label: "ERP" },
                      { id: "custom", label: "Custom" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSidebarOriginFilter(opt.id)}
                      className={cn(
                        "rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors",
                        sidebarOriginFilter === opt.id
                          ? "bg-[var(--gmax-blue)] text-white"
                          : "text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {sidebarTab === "active" && hasSidebarFilters && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--gmax-text-muted)]">
            <span>
              Exibindo <strong>{filteredSidebarScreens.length}</strong> de{" "}
              <strong>{allScreens.length}</strong> tela(s) na sidebar
            </span>
            <button
              type="button"
              onClick={clearSidebarFilters}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold hover:border-rose-300 hover:text-rose-600"
            >
              <X className="h-3 w-3" />
              <span>Limpar filtros</span>
            </button>
          </div>
        )}

        {sidebarTab === "active" ? (
          filteredSidebarScreens.length === 0 ? (
            <div className="rounded-2xl border border-dashed py-12 text-center text-sm text-[var(--gmax-text-muted)]">
              Nenhuma tela encontrada na sidebar com este filtro.
            </div>
          ) : (
            <div className="qa-scroll max-h-[440px] space-y-2 overflow-y-auto pr-1">
              {filteredSidebarScreens.map((scr) => {
                const customNode = customNodeByScreenKey.get(scr.screenKey);
                const breadcrumbText = scr.breadcrumb.join(" › ");
                return (
                  <div
                    key={scr.screenKey}
                    className="flex flex-col gap-3 rounded-xl border bg-[var(--gmax-bg)]/55 px-3.5 py-3 transition-colors hover:border-[var(--gmax-blue)]/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                        <ErpIcon name={scr.icon} className="h-4.5 w-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-bold text-[var(--gmax-text)]">
                            {scr.label}
                          </span>
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase",
                              customNode
                                ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                                : "border-[var(--gmax-border)] bg-[var(--gmax-surface)] text-[var(--gmax-text-muted)]"
                            )}
                          >
                            {customNode ? "Personalizada" : "ERP"}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--gmax-text-muted)]">
                          <span className="truncate">{breadcrumbText}</span>
                          <span className="hidden sm:inline">•</span>
                          <code className="truncate font-mono text-[11px] opacity-80">
                            {scr.screenKey}
                          </code>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 self-end sm:self-center">
                      <Link
                        href={`/tela?key=${encodeURIComponent(scr.screenKey)}`}
                        className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Abrir</span>
                      </Link>
                      {customNode && (
                        <button
                          type="button"
                          onClick={() => startEdit(customNode)}
                          className="inline-flex items-center gap-1 rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget(
                            customNode
                              ? { kind: "custom-node", node: customNode }
                              : { kind: "erp-screen", screen: scr }
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Excluir</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : filteredHiddenScreens.length === 0 ? (
          <div className="rounded-2xl border border-dashed py-12 text-center text-sm text-[var(--gmax-text-muted)]">
            {hiddenScreens.length === 0
              ? "Nenhuma tela foi excluída da sidebar."
              : "Nenhuma tela excluída encontrada para esta busca."}
          </div>
        ) : (
          <div className="qa-scroll max-h-[400px] space-y-2 overflow-y-auto pr-1">
            {filteredHiddenScreens.map((item) => {
              const isRestoring = restoringKey === item.screen_key;
              return (
                <div
                  key={item.screen_key}
                  className="flex flex-col gap-3 rounded-xl border border-rose-200/70 bg-rose-50/35 px-3.5 py-3 dark:border-rose-900/50 dark:bg-rose-950/15 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold text-[var(--gmax-text)]">
                        {item.label || item.screen_key}
                      </span>
                      {item.module_name && (
                        <span className="rounded-full border bg-[var(--gmax-surface)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--gmax-text-muted)]">
                          {item.module_name}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--gmax-text-muted)]">
                      <code className="truncate font-mono text-[11px]">
                        {item.screen_key}
                      </code>
                      <span>•</span>
                      <span>Excluída em {formatShortDateBr(item.hidden_at)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(restoringKey)}
                    onClick={() => void handleRestoreHiddenScreen(item)}
                    className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 sm:self-center"
                  >
                    {isRestoring ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    <span>{isRestoring ? "Restaurando..." : "Restaurar"}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Lista de Telas e Módulos Cadastrados */}
      <section className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--gmax-text)]">
              Telas & Módulos Personalizados ({customNodes.length})
            </h2>
            <p className="text-xs text-[var(--gmax-text-muted)]">
              Todos os itens abaixo são carregados do Supabase e aparecem automaticamente na sidebar.
            </p>
          </div>
        </div>

        {customNodes.length === 0 ? (
          <div className="rounded-2xl border border-dashed py-12 text-center text-sm text-[var(--gmax-text-muted)]">
            Nenhuma tela ou módulo customizado cadastrado ainda. Use o formulário acima para criar o primeiro!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <AnimatePresence initial={false}>
              {customNodes.map((node) => {
                const parentName = node.parent_id
                  ? parentLabelById.get(node.parent_id) ?? "Módulo vinculado"
                  : "Barra Lateral Principal (Rail)";
                return (
                  <motion.div
                    layout
                    key={node.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className="flex flex-col justify-between rounded-2xl border bg-[var(--gmax-bg)]/50 p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                            <ErpIcon
                              name={(node.icon as ErpIconName) || "box"}
                              className="h-5 w-5"
                            />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-[var(--gmax-text)]">
                                {node.name}
                              </h3>
                              <span
                                className={cn(
                                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                                  node.is_module
                                    ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300"
                                    : "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                                )}
                              >
                                {node.is_module ? "Módulo" : "Tela"}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--gmax-text-muted)]">
                              Vinculado em: <strong>{parentName}</strong>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(node)}
                            title="Editar"
                            className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface)] hover:text-[var(--gmax-blue)]"
                          >
                            <Edit3 className="h-4.5 w-4.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({ kind: "custom-node", node })
                            }
                            title="Excluir"
                            className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                          >
                            <Trash2 className="h-4.5 w-4.5" />
                          </button>
                        </div>
                      </div>

                      {node.is_module &&
                        (node.linked_screen_keys?.length ?? 0) > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {node.linked_screen_keys.map((k) => {
                              const meta = findScreenByKey(k);
                              return (
                                <Link
                                  key={k}
                                  href={`/tela?key=${encodeURIComponent(k)}`}
                                  className="rounded-lg border bg-[var(--gmax-surface)] px-2.5 py-1 text-xs font-medium text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                                >
                                  {meta?.label ?? k}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-[var(--gmax-text-muted)]">
                      <span>Criado em {formatShortDateBr(node.created_at)}</span>
                      {!node.is_module && node.screen_key && (
                        <Link
                          href={`/tela?key=${encodeURIComponent(
                            node.screen_key
                          )}`}
                          className="inline-flex items-center gap-1 font-semibold text-[var(--gmax-blue)] hover:underline"
                        >
                          <span>Abrir Tela QA</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* Modal estilizado de confirmação de exclusão da sidebar */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              deleteBackdropDownRef.current =
                e.target === e.currentTarget &&
                e.button === 0 &&
                !e.ctrlKey &&
                !e.metaKey;
            }}
            onClick={(e) => {
              if (
                deleteBackdropDownRef.current &&
                e.target === e.currentTarget &&
                !e.ctrlKey &&
                !e.metaKey &&
                !deletingTarget
              ) {
                setDeleteTarget(null);
              }
              deleteBackdropDownRef.current = false;
            }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.14 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
            >
              <div className="flex items-start gap-3.5 border-b px-5 py-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-extrabold text-[var(--gmax-text)]">
                    {deleteTarget.kind === "custom-node" &&
                    deleteTarget.node.is_module
                      ? "Excluir módulo da sidebar"
                      : "Excluir tela da sidebar"}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--gmax-text-muted)]">
                    Tem certeza que deseja excluir{" "}
                    <strong className="text-[var(--gmax-text)]">
                      {deleteTarget.kind === "custom-node"
                        ? deleteTarget.node.name
                        : deleteTarget.screen.label}
                    </strong>{" "}
                    da sidebar?
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deletingTarget}
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-lg p-1.5 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-[var(--gmax-text-muted)]">
                {deleteTarget.kind === "erp-screen" ? (
                  <p>
                    Esta tela será removida da barra lateral e das buscas do sistema. Caso precise dela novamente no futuro, você poderá restaurá-la na aba{" "}
                    <strong className="text-[var(--gmax-text)]">Excluídas</strong>.
                  </p>
                ) : (
                  <p>
                    Esta ação removerá o item personalizado da sidebar e das buscas do sistema.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t bg-[var(--gmax-bg)]/60 px-5 py-3.5">
                <button
                  type="button"
                  disabled={deletingTarget}
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-xl border bg-[var(--gmax-surface)] px-4 py-2 text-xs font-bold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)] disabled:opacity-60"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deletingTarget}
                  onClick={() => void confirmDeleteTarget()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-rose-700 disabled:opacity-60"
                >
                  {deletingTarget ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {deletingTarget ? "Excluindo..." : "Excluir da sidebar"}
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
