"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarClock,
  ChevronDown,
  History,
  ImageIcon,
  Maximize2,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useQa } from "@/context/QaContext";
import { AnimatedCollapse } from "@/components/ui/AnimatedCollapse";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import {
  RichDescriptionEditor,
  type RichDescriptionHandle,
} from "@/components/boards/RichDescriptionEditor";
import {
  addBoardCardHistoryNote,
  createBoardCard,
  deleteBoardCard,
  deleteBoardCardAttachment,
  updateBoardCard,
} from "@/lib/board-api";
import {
  BOARD_PRIORITY_META,
  BOARD_TYPE_META,
  type QaBoardCard,
  type QaBoardCardAttachment,
  type QaBoardColumn,
  type QaBoardLane,
  type QaBoardPriority,
  type QaBoardWorkItemType,
} from "@/lib/types";
import { cn, formatDateTimeBr, formatShortDateBr } from "@/lib/utils";

interface BoardCardDrawerProps {
  open: boolean;
  card: QaBoardCard | null;
  columns: QaBoardColumn[];
  lanes: QaBoardLane[];
  defaultColumnId: string;
  defaultLaneId: string;
  defaultScreenKey?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function toLocalDateTimeInput(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function BoardCardDrawer({
  open,
  card,
  columns,
  lanes,
  defaultColumnId,
  defaultLaneId,
  defaultScreenKey = "",
  onClose,
  onSaved,
}: BoardCardDrawerProps) {
  const { developers, allScreens, findScreenByKey, notify } = useQa();
  const descEditorRef = useRef<RichDescriptionHandle | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [workItemType, setWorkItemType] =
    useState<QaBoardWorkItemType>("bug");
  const [priority, setPriority] = useState<QaBoardPriority>("alta");
  const [columnId, setColumnId] = useState("");
  const [laneId, setLaneId] = useState("");
  const [screenKey, setScreenKey] = useState("");
  const [developerId, setDeveloperId] = useState("");
  const [occurredAt, setOccurredAt] = useState(toLocalDateTimeInput());
  const [tagsText, setTagsText] = useState("");

  const [uploadingInline, setUploadingInline] = useState(false);
  const [saving, setSaving] = useState(false);
  const [historyNote, setHistoryNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (card) {
      setTitle(card.title);
      setDescription(card.description);
      setWorkItemType(card.work_item_type);
      setPriority(card.priority);
      setColumnId(card.column_id);
      setLaneId(card.lane_id ?? lanes[0]?.id ?? "");
      setScreenKey(card.screen_key ?? "");
      setDeveloperId(card.developer_id ?? "");
      setOccurredAt(toLocalDateTimeInput(card.occurred_at));
      setTagsText((card.tags ?? []).join(", "));
    } else {
      setTitle("");
      setDescription("");
      setWorkItemType("bug");
      setPriority("alta");
      setColumnId(defaultColumnId || columns[0]?.id || "");
      setLaneId(defaultLaneId || lanes[0]?.id || "");
      setScreenKey(defaultScreenKey);
      setDeveloperId("");
      setOccurredAt(toLocalDateTimeInput());
      setTagsText("");
    }
    setUploadingInline(false);
    setHistoryNote("");
  }, [
    open,
    card,
    defaultColumnId,
    defaultLaneId,
    defaultScreenKey,
    columns,
    lanes,
  ]);

  // Se colar Ctrl+V com foco fora do textarea da descrição, encaminha direto para dentro da descrição
  useEffect(() => {
    if (!open) return;

    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest?.("[data-rich-desc-editor='true']")) return;

      const items = e.clipboardData?.items;
      if (!items || items.length === 0) return;

      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
            files.push(
              new File(
                [blob],
                blob.name && blob.name !== "image.png"
                  ? blob.name
                  : `print-${Date.now()}.${ext}`,
                { type: blob.type }
              )
            );
          }
        }
      }

      if (files.length > 0) {
        e.preventDefault();
        descEditorRef.current?.insertPastedFiles(files);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !lightboxUrl) {
        onClose();
      }
    };

    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, lightboxUrl, onClose]);

  const typeOptions: SelectOption[] = useMemo(
    () =>
      (Object.keys(BOARD_TYPE_META) as QaBoardWorkItemType[]).map((k) => ({
        value: k,
        label: BOARD_TYPE_META[k].label,
        dotColor: BOARD_TYPE_META[k].dotClass,
      })),
    []
  );

  const priorityOptions: SelectOption[] = useMemo(
    () =>
      (Object.keys(BOARD_PRIORITY_META) as QaBoardPriority[]).map((k) => ({
        value: k,
        label: BOARD_PRIORITY_META[k].label,
        dotColor: BOARD_PRIORITY_META[k].dotClass,
      })),
    []
  );

  const columnOptions: SelectOption[] = useMemo(
    () =>
      columns.map((c) => ({
        value: c.id,
        label: c.title,
        avatarText: c.title.slice(0, 1).toUpperCase(),
        avatarColor: c.color,
      })),
    [columns]
  );

  const laneOptions: SelectOption[] = useMemo(
    () =>
      lanes.map((l) => ({
        value: l.id,
        label: l.title,
        avatarText: l.title.slice(0, 1).toUpperCase(),
        avatarColor: l.color,
      })),
    [lanes]
  );

  const screenOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Geral (sem tela específica)" },
      ...allScreens.map((s) => ({
        value: s.screenKey,
        label: s.label,
        description: `${s.moduleName} • ${s.screenKey}`,
      })),
    ],
    [allScreens]
  );

  const devOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Sem Dev atribuído" },
      ...developers
        .filter((d) => d.active || d.id === developerId)
        .map((d) => ({
          value: d.id,
          label: d.name,
          description: d.role,
          avatarText: d.name.slice(0, 2).toUpperCase(),
          avatarColor: d.avatar_color,
        })),
    ],
    [developers, developerId]
  );

  const devMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of developers) map.set(d.id, d.name);
    return map;
  }, [developers]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingInline) {
      notify("Aguarde o envio do print terminar antes de salvar.", "info");
      return;
    }
    if (!title.trim()) {
      notify("Informe o título do bug ou alteração.", "error");
      return;
    }
    const targetCol = columns.find((c) => c.id === columnId) ?? columns[0];
    if (!targetCol) {
      notify("Nenhuma coluna disponível no board.", "error");
      return;
    }
    const targetLane = lanes.find((l) => l.id === laneId) ?? lanes[0];

    const screenMeta = screenKey ? findScreenByKey(screenKey) : undefined;
    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const isoOccurred = occurredAt
      ? new Date(occurredAt).toISOString()
      : new Date().toISOString();
    const devName = developerId ? devMap.get(developerId) : undefined;

    setSaving(true);
    try {
      if (card) {
        const oldCol = columns.find((c) => c.id === card.column_id);
        const oldLane = lanes.find((l) => l.id === card.lane_id);
        await updateBoardCard(card, {
          column_id: targetCol.id,
          column_title: targetCol.title,
          old_column_title: oldCol?.title ?? "",
          lane_id: targetLane?.id ?? null,
          lane_title: targetLane?.title ?? "Sem status",
          old_lane_title: oldLane?.title ?? "Sem status",
          title,
          description,
          work_item_type: workItemType,
          priority,
          screen_key: screenKey || null,
          screen_name: screenMeta?.label ?? "",
          module_name: screenMeta?.moduleName ?? "",
          developer_id: developerId || null,
          developer_name: devName,
          occurred_at: isoOccurred,
          due_date: null,
          tags,
        });
        notify(`Card #${card.code} atualizado!`);
      } else {
        await createBoardCard({
          column_id: targetCol.id,
          column_title: targetCol.title,
          lane_id: targetLane?.id ?? null,
          lane_title: targetLane?.title ?? "Sem status",
          title,
          description,
          work_item_type: workItemType,
          priority,
          screen_key: screenKey || null,
          screen_name: screenMeta?.label ?? "",
          module_name: screenMeta?.moduleName ?? "",
          developer_id: developerId || null,
          developer_name: devName,
          occurred_at: isoOccurred,
          due_date: null,
          tags,
          position: 1,
        });
        notify("Card criado no board!");
      }
      await onSaved();
      onClose();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao salvar card.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCard = async () => {
    if (!card) return;
    try {
      await deleteBoardCard(card);
      await onSaved();
      onClose();
      notify(`Card #${card.code} excluído.`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao excluir card.",
        "error"
      );
    }
  };

  const handleDeleteExistingAtt = async (att: QaBoardCardAttachment) => {
    try {
      await deleteBoardCardAttachment(att);
      await onSaved();
      notify("Imagem removida.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao remover imagem.",
        "error"
      );
    }
  };

  const handleAddHistoryNote = async () => {
    if (!card || !historyNote.trim()) return;
    setAddingNote(true);
    try {
      await addBoardCardHistoryNote({
        card_id: card.id,
        summary: historyNote,
        developer_id: developerId || null,
      });
      setHistoryNote("");
      await onSaved();
      notify("Registro adicionado ao histórico!");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao registrar histórico.",
        "error"
      );
    } finally {
      setAddingNote(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 sm:p-6 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
          >
            {/* Header do Modal */}
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div className="flex items-center gap-3">
                <span
                  className="h-9 w-1.5 rounded-full"
                  style={{
                    backgroundColor: BOARD_TYPE_META[workItemType].accentColor,
                  }}
                />
                <div>
                  <h2 className="text-lg font-extrabold text-[var(--gmax-text)]">
                    {card
                      ? `${BOARD_TYPE_META[card.work_item_type].label} #${card.code}`
                      : "Novo Card / Bug no Board"}
                  </h2>
                  <p className="text-xs text-[var(--gmax-text-muted)]">
                    {card
                      ? `Criado em ${formatShortDateBr(card.created_at)}`
                      : "Descreva o bug e cole prints diretamente dentro da descrição com Ctrl+V"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {card && (
                  <button
                    type="button"
                    onClick={handleDeleteCard}
                    title="Excluir card"
                    className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-4.5 w-4.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl p-2 text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Corpo em 2 colunas */}
            <form
              id="board-card-form"
              onSubmit={handleSubmit}
              className="qa-scroll flex-1 overflow-y-auto p-6"
            >
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* COLUNA ESQUERDA: Título + Descrição com Imagens Inline Ctrl+V */}
                <div className="space-y-5 lg:col-span-7">
                  <div>
                    <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                      Título do Bug / Alteração{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ex: Botão salvar não valida placa no cadastro de veículos"
                      className="min-h-[44px] w-full rounded-xl border bg-[var(--gmax-bg)] px-4 py-2.5 text-sm font-medium text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                      Descrição / Passos para Reproduzir (cole prints com Ctrl+V)
                    </label>
                    <RichDescriptionEditor
                      ref={descEditorRef}
                      value={description}
                      onChange={setDescription}
                      onOpenLightbox={setLightboxUrl}
                      onUploadingChange={setUploadingInline}
                      placeholder="Descreva o comportamento observado, o esperado e cole prints direto aqui com Ctrl+V..."
                    />
                  </div>

                  {/* Caso algum card antigo tenha anexos legados separados */}
                  {card && (card.attachments?.length ?? 0) > 0 && (
                    <div className="space-y-2.5 rounded-2xl border bg-[var(--gmax-bg)]/50 p-4">
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--gmax-text-muted)]">
                        <ImageIcon className="h-4 w-4 text-[var(--gmax-blue)]" />
                        <span>
                          Anexos anteriores ({card.attachments?.length ?? 0})
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {(card.attachments ?? []).map((att) => (
                          <div
                            key={att.id}
                            className="group relative overflow-hidden rounded-xl border bg-[var(--gmax-surface)]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={att.public_url}
                              alt={att.file_name}
                              onClick={() => setLightboxUrl(att.public_url)}
                              className="aspect-video w-full cursor-pointer object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => setLightboxUrl(att.public_url)}
                              className="absolute left-1.5 top-1.5 rounded-lg bg-black/65 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
                            >
                              <Maximize2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteExistingAtt(att)}
                              className="absolute right-1.5 top-1.5 rounded-lg bg-black/70 p-1 text-white hover:bg-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* COLUNA DIREITA: Campos de Classificação, Dev, Tela, Data e Tags */}
                <div className="space-y-4 lg:col-span-5">
                  <div>
                    <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                      Coluna (Etapa)
                    </label>
                    <CustomSelect
                      value={columnId}
                      onChange={setColumnId}
                      options={columnOptions}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                      Linha de Status (Swimlane)
                    </label>
                    <CustomSelect
                      value={laneId}
                      onChange={setLaneId}
                      options={laneOptions}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                        Tipo
                      </label>
                      <CustomSelect
                        value={workItemType}
                        onChange={(v) =>
                          setWorkItemType(v as QaBoardWorkItemType)
                        }
                        options={typeOptions}
                        menuMinWidth={160}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                        Prioridade
                      </label>
                      <CustomSelect
                        value={priority}
                        onChange={(v) => setPriority(v as QaBoardPriority)}
                        options={priorityOptions}
                        menuMinWidth={160}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                      Quem fez a alteração / Dev Responsável
                    </label>
                    <CustomSelect
                      value={developerId}
                      onChange={setDeveloperId}
                      options={devOptions}
                      placeholder="Selecionar Dev..."
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                      Tela do Sistema (ERP)
                    </label>
                    <CustomSelect
                      searchable
                      value={screenKey}
                      onChange={setScreenKey}
                      options={screenOptions}
                      placeholder="Vincular tela..."
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                      Data & Hora do Registro / Alteração
                    </label>
                    <div className="relative flex items-center">
                      <CalendarClock className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--gmax-text-muted)]" />
                      <input
                        type="datetime-local"
                        value={occurredAt}
                        onChange={(e) => setOccurredAt(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] py-2 pr-3 pl-10 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[13px] font-bold text-[var(--gmax-text)]">
                      Tags (separadas por vírgula)
                    </label>
                    <input
                      type="text"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      placeholder="Ex: regressão, validação"
                      className="min-h-[42px] w-full rounded-xl border bg-[var(--gmax-bg)] px-3.5 py-2 text-sm text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Histórico do Card (em modo edição) */}
              {card && (
                <div className="mt-6 rounded-2xl border bg-[var(--gmax-bg)]/40 p-4">
                  <button
                    type="button"
                    onClick={() => setHistoryOpen((v) => !v)}
                    className="flex w-full items-center justify-between text-left"
                  >
                    <div className="flex items-center gap-2">
                      <History className="h-4.5 w-4.5 text-[var(--gmax-blue)]" />
                      <h3 className="text-sm font-bold text-[var(--gmax-text)]">
                        Histórico de Alterações ({card.history?.length ?? 0})
                      </h3>
                    </div>
                    <ChevronDown
                      className={cn(
                        "h-4.5 w-4.5 text-[var(--gmax-text-muted)] transition-transform",
                        historyOpen && "rotate-180"
                      )}
                    />
                  </button>

                  <AnimatedCollapse open={historyOpen}>
                    <div className="mt-3 space-y-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={historyNote}
                          onChange={(e) => setHistoryNote(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleAddHistoryNote();
                            }
                          }}
                          placeholder="Registrar anotação ou alteração no histórico..."
                          className="min-h-[38px] flex-1 rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-xs focus:border-[var(--gmax-blue)] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={addingNote || !historyNote.trim()}
                          onClick={handleAddHistoryNote}
                          className="inline-flex h-[38px] items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)] disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Registrar</span>
                        </button>
                      </div>

                      <div className="qa-scroll max-h-48 space-y-2 overflow-y-auto">
                        {(card.history ?? []).map((h) => (
                          <div
                            key={h.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-[var(--gmax-surface)] px-3.5 py-2 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-semibold text-[var(--gmax-text)]">
                                {h.summary}
                              </span>
                              {h.developer_id && (
                                <span className="ml-2 text-[var(--gmax-text-muted)]">
                                  • Dev: {devMap.get(h.developer_id) ?? "—"}
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 text-[11px] text-[var(--gmax-text-muted)]">
                              {formatDateTimeBr(h.created_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </AnimatedCollapse>
                </div>
              )}
            </form>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t bg-[var(--gmax-bg)]/60 px-6 py-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border bg-[var(--gmax-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--gmax-text)] hover:bg-[var(--gmax-surface-muted)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="board-card-form"
                disabled={saving || uploadingInline}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--gmax-blue)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-transform hover:bg-[var(--gmax-blue-hover)] active:scale-97 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>
                  {uploadingInline
                    ? "Enviando imagem..."
                    : saving
                    ? "Salvando..."
                    : card
                    ? "Salvar Alterações"
                    : "Criar Card no Board"}
                </span>
              </button>
            </div>
          </motion.div>

          {lightboxUrl && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                setLightboxUrl(null);
              }}
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-6"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxUrl}
                alt="Evidência"
                className="max-h-[88vh] max-w-full rounded-xl object-contain"
              />
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
