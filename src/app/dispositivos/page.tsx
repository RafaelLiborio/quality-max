"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AppWindow,
  CheckCircle2,
  Chrome,
  CircleDot,
  Compass,
  Cpu,
  Edit3,
  Flame,
  Globe,
  Laptop,
  Monitor,
  MonitorSmartphone,
  Plus,
  Save,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Tablet,
  Trash2,
  Tv,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useQa } from "@/context/QaContext";
import { createDevice, deleteDevice, updateDevice } from "@/lib/qa-api";
import type { QaDevice, QaDeviceCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

const CATEGORY_TABS: {
  id: QaDeviceCategory;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  placeholderName: string;
  placeholderDesc: string;
  defaultIcon: string;
}[] = [
  {
    id: "dispositivo",
    label: "Dispositivos / Tipos de Tela",
    subtitle: "Ex: PC, Celular, Tablet, Televisão, Totem PDV",
    icon: MonitorSmartphone,
    placeholderName: "Ex: Celular Android / iPhone 15",
    placeholderDesc: "Ex: Tela 6.1 pol • Responsivo Mobile",
    defaultIcon: "smartphone",
  },
  {
    id: "navegador",
    label: "Navegadores",
    subtitle: "Ex: Chrome, Edge, Firefox, Safari, App Mobile",
    icon: Globe,
    placeholderName: "Ex: Google Chrome",
    placeholderDesc: "Ex: Versão mais recente • Desktop / Mobile",
    defaultIcon: "chrome",
  },
  {
    id: "sistema",
    label: "Sistemas Testados",
    subtitle: "Ex: GerenteMax Web (Produção), Homologação, Max Frota",
    icon: Cpu,
    placeholderName: "Ex: GerenteMax Web v2.15 (Homologação)",
    placeholderDesc: "Ex: Ambiente de homologação pré-release",
    defaultIcon: "app-window",
  },
];

const DEVICE_ICON_OPTIONS: {
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "monitor", label: "Monitor / PC", Icon: Monitor },
  { id: "smartphone", label: "Celular", Icon: Smartphone },
  { id: "tablet", label: "Tablet", Icon: Tablet },
  { id: "tv", label: "Televisão", Icon: Tv },
  { id: "laptop", label: "Notebook", Icon: Laptop },
  { id: "chrome", label: "Chrome", Icon: Chrome },
  { id: "globe", label: "Navegador", Icon: Globe },
  { id: "flame", label: "Firefox", Icon: Flame },
  { id: "compass", label: "Safari", Icon: Compass },
  { id: "circle-dot", label: "Opera", Icon: CircleDot },
  { id: "shield", label: "Brave", Icon: Shield },
  { id: "app-window", label: "Sistema Web", Icon: AppWindow },
  { id: "cpu", label: "Ambiente", Icon: Cpu },
  { id: "sliders", label: "Painel", Icon: SlidersHorizontal },
];

function renderDeviceIcon(iconName: string, className = "h-4 w-4") {
  const found = DEVICE_ICON_OPTIONS.find((i) => i.id === iconName);
  const IconComp = found?.Icon ?? Monitor;
  return <IconComp className={className} />;
}

export default function DispositivosPage() {
  const { devices, refreshDevices, notify } = useQa();

  const [activeCategory, setActiveCategory] =
    useState<QaDeviceCategory>("dispositivo");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("monitor");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<QaDevice | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeTabMeta =
    CATEGORY_TABS.find((t) => t.id === activeCategory) ?? CATEGORY_TABS[0];

  const filteredDevices = useMemo(
    () => devices.filter((d) => d.category === activeCategory),
    [devices, activeCategory]
  );

  const countsByCategory = useMemo(() => {
    const counts: Record<QaDeviceCategory, number> = {
      dispositivo: 0,
      navegador: 0,
      sistema: 0,
    };
    for (const d of devices) {
      counts[d.category] = (counts[d.category] ?? 0) + 1;
    }
    return counts;
  }, [devices]);

  const resetForm = (nextCategory: QaDeviceCategory = activeCategory) => {
    const tabMeta =
      CATEGORY_TABS.find((t) => t.id === nextCategory) ?? CATEGORY_TABS[0];
    setEditingId(null);
    setName("");
    setDescription("");
    setIcon(tabMeta.defaultIcon);
    setActive(true);
  };

  const handleCategorySwitch = (cat: QaDeviceCategory) => {
    setActiveCategory(cat);
    resetForm(cat);
  };

  const startEdit = (item: QaDevice) => {
    setActiveCategory(item.category);
    setEditingId(item.id);
    setName(item.name);
    setDescription(item.description || "");
    setIcon(item.icon || "monitor");
    setActive(item.active);
    const scroller = document.getElementById("qa-main-scroll");
    if (scroller) {
      scroller.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify("Informe o nome do item.", "error");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateDevice(editingId, {
          name: name.trim(),
          category: activeCategory,
          description: description.trim(),
          icon,
          active,
        });
        notify(`"${name.trim()}" atualizado com sucesso!`);
      } else {
        await createDevice({
          name: name.trim(),
          category: activeCategory,
          description: description.trim(),
          icon,
          active,
          position: filteredDevices.length + 1,
        });
        notify(`"${name.trim()}" cadastrado para seleção nos cards!`);
      }
      await refreshDevices();
      resetForm();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar item.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: QaDevice) => {
    try {
      await updateDevice(item.id, { active: !item.active });
      await refreshDevices();
      notify(
        !item.active
          ? `"${item.name}" ativado para seleção.`
          : `"${item.name}" desativado.`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao atualizar status.",
        "error"
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteDevice(deleteTarget.id);
      await refreshDevices();
      if (editingId === deleteTarget.id) resetForm();
      notify(`"${deleteTarget.name}" removido.`);
      setDeleteTarget(null);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao excluir item.",
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-[var(--gmax-surface)] p-5 shadow-xs sm:p-6">
        <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
            <MonitorSmartphone className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-[var(--gmax-text)] sm:text-xl">
              Cadastro de Dispositivos &amp; Ambiente QA
            </h1>
            <p className="mt-0.5 text-xs text-[var(--gmax-text-muted)] sm:text-sm">
              Cadastre dispositivos (tipos de tela), navegadores e sistemas exibidos nos selects de{" "}
              <strong>Ambiente de Teste &amp; Checklists</strong> dos cards e das telas.
            </p>
          </div>
        </div>
      </div>

      {/* Abas por Categoria */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-[var(--gmax-surface)] p-2 shadow-xs">
        {CATEGORY_TABS.map((tab) => {
          const IconComp = tab.icon;
          const isCurrent = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleCategorySwitch(tab.id)}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-colors sm:flex-initial sm:text-sm",
                isCurrent
                  ? "bg-[var(--gmax-blue)] text-white shadow-xs"
                  : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
              )}
            >
              <IconComp className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px]",
                  isCurrent
                    ? "bg-white/20 text-white"
                    : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)]"
                )}
              >
                {countsByCategory[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Formulário de Cadastro / Edição */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border bg-[var(--gmax-surface)] p-6 shadow-xs"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-[var(--gmax-blue)]" />
              <h2 className="text-base font-bold text-[var(--gmax-text)]">
                {editingId
                  ? `Editar em ${activeTabMeta.label}`
                  : `Novo item em ${activeTabMeta.label}`}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--gmax-text-muted)]">
              {activeTabMeta.subtitle}
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => resetForm()}
              className="text-xs font-semibold text-[var(--gmax-text-muted)] hover:text-[var(--gmax-text)]"
            >
              Cancelar edição
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Nome *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={activeTabMeta.placeholderName}
              className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--gmax-text)]">
              Descrição / Detalhes (opcional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={activeTabMeta.placeholderDesc}
              className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-2 block text-[13px] font-semibold text-[var(--gmax-text)]">
            Ícone de Identificação
          </label>
          <div className="flex flex-wrap gap-2">
            {DEVICE_ICON_OPTIONS.map((opt) => {
              const IconComp = opt.Icon;
              const selected = icon === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.label}
                  onClick={() => setIcon(opt.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
                    selected
                      ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]"
                      : "bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)]/50 hover:text-[var(--gmax-text)]"
                  )}
                >
                  <IconComp className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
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
            <span>Disponível nos selects de ambiente QA</span>
          </button>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[var(--gmax-blue-hover)] disabled:opacity-60"
          >
            {editingId ? (
              <Save className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>
              {saving
                ? "Salvando..."
                : editingId
                ? "Salvar Alterações"
                : "Cadastrar"}
            </span>
          </motion.button>
        </div>
      </form>

      {/* Listagem de Itens */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredDevices.map((item) => (
          <motion.div
            layout
            key={item.id}
            className={cn(
              "flex items-center justify-between gap-3 rounded-2xl border bg-[var(--gmax-surface)] p-4 shadow-xs transition-opacity",
              !item.active && "opacity-65"
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--gmax-blue-soft)] text-[var(--gmax-blue)]">
                {renderDeviceIcon(item.icon, "h-5 w-5")}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-bold text-[var(--gmax-text)]">
                    {item.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(item)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold transition-colors",
                      item.active
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                    )}
                    title="Alternar ativo/inativo"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>{item.active ? "Ativo" : "Inativo"}</span>
                  </button>
                </div>
                {item.description && (
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--gmax-text-muted)]">
                    {item.description}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => startEdit(item)}
                aria-label={`Editar ${item.name}`}
                title="Editar"
                className="rounded-lg p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-blue)]"
              >
                <Edit3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(item)}
                aria-label={`Excluir ${item.name}`}
                title="Excluir"
                className="rounded-lg p-2 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ))}

        {filteredDevices.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed bg-[var(--gmax-surface)] p-10 text-center text-sm text-[var(--gmax-text-muted)]">
            Nenhum item cadastrado nesta categoria ainda.
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Excluir item"
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
        description={
          deleteTarget ? (
            <p>
              Tem certeza que deseja excluir{" "}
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
