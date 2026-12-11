"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { uploadBoardInlineImage } from "@/lib/board-api";
import {
  extractRichClipboardSegments,
  hasInlineDataImageHtml,
} from "@/lib/clipboard-html";
import {
  escapeHtmlText,
  markdownToEditorHtml,
  sanitizeRichHtml,
} from "@/lib/rich-text";
import { useQa } from "@/context/QaContext";
import { cn } from "@/lib/utils";

export interface RichDescriptionHandle {
  insertPastedFiles: (files: File[]) => void;
  insertPastedHtml: (html: string) => void;
}

interface RichDescriptionEditorProps {
  value: string;
  onChange: (htmlOrMarkdown: string) => void;
  onOpenLightbox: (url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  placeholder?: string;
  className?: string;
}

const TEXT_COLORS = [
  { label: "Padrão", value: "" },
  { label: "Grafite", value: "#181a20" },
  { label: "Cinza", value: "#64748b" },
  { label: "Azul", value: "#0052A5" },
  { label: "Roxo", value: "#4c38ab" },
  { label: "Verde", value: "#059669" },
  { label: "Âmbar", value: "#D97706" },
  { label: "Vermelho", value: "#E11D48" },
];

const HIGHLIGHT_COLORS = [
  { label: "Sem destaque", value: "transparent" },
  { label: "Amarelo", value: "#fef08a" },
  { label: "Verde", value: "#bbf7d0" },
  { label: "Azul", value: "#bae6fd" },
  { label: "Rosa", value: "#fbcfe8" },
  { label: "Laranja", value: "#fed7aa" },
];

const FONT_SIZE_OPTIONS = [
  { label: "12 px", execValue: "2", cssPx: "12px" },
  { label: "14 px", execValue: "3", cssPx: "14px" },
  { label: "16 px", execValue: "4", cssPx: "16px" },
  { label: "18 px", execValue: "5", cssPx: "18px" },
  { label: "22 px", execValue: "6", cssPx: "22px" },
];

interface ActiveFormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  ul: boolean;
  ol: boolean;
  block: "p" | "h1" | "h2" | "h3" | "blockquote" | "pre";
  align: "left" | "center" | "right" | "justify";
}

const INITIAL_FORMAT_STATE: ActiveFormatState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  ul: false,
  ol: false,
  block: "p",
  align: "left",
};

function ToolbarBtn({
  active = false,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs transition-colors",
        active
          ? "bg-[var(--gmax-blue)] text-white shadow-2xs"
          : "text-[var(--gmax-text-muted)] hover:bg-[var(--gmax-surface-muted)] hover:text-[var(--gmax-text)]"
      )}
    >
      {children}
    </button>
  );
}

export const RichDescriptionEditor = React.memo(
  forwardRef<RichDescriptionHandle, RichDescriptionEditorProps>(
    function RichDescriptionEditor(
      {
        value,
        onChange,
        onOpenLightbox,
        onUploadingChange,
        placeholder = "Descreva o bug, passos para reproduzir ou cole um print com Ctrl+V...",
        className = "",
      },
      ref
    ) {
      const { notify } = useQa();
      const editorRef = useRef<HTMLDivElement | null>(null);
      const imageInputRef = useRef<HTMLInputElement | null>(null);
      const savedRangeRef = useRef<Range | null>(null);
      const lastEmittedValueRef = useRef<string | null>(null);
      const lastPasteTimestampRef = useRef<number>(0);

      const [uploadProgress, setUploadProgress] = useState<{
        completed: number;
        total: number;
      } | null>(null);
      const [isDragOver, setIsDragOver] = useState(false);
      const [formats, setFormats] =
        useState<ActiveFormatState>(INITIAL_FORMAT_STATE);
      const [fontSizeUi, setFontSizeUi] = useState("3");
      const [colorMenuOpen, setColorMenuOpen] = useState<"text" | "bg" | null>(
        null
      );
      const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
      const [linkUrl, setLinkUrl] = useState("");
      const [selectedImageEl, setSelectedImageEl] =
        useState<HTMLImageElement | null>(null);
      const [isExpanded, setIsExpanded] = useState(false);
      const [mounted, setMounted] = useState(false);
      const colorMenuRef = useRef<HTMLDivElement | null>(null);

      useEffect(() => {
        setMounted(true);
      }, []);

      useEffect(() => {
        onUploadingChange?.(uploadProgress !== null);
      }, [uploadProgress, onUploadingChange]);

      // Sincroniza DOM quando `value` muda externamente ou ao expandir/recolher
      useEffect(() => {
        const el = editorRef.current;
        if (!el) return;
        if (lastEmittedValueRef.current === value) return;
        const nextHtml = markdownToEditorHtml(value);
        if (el.innerHTML !== nextHtml) {
          el.innerHTML = nextHtml;
        }
        lastEmittedValueRef.current = value;
        setSelectedImageEl(null);
      }, [value, isExpanded]);

      const toggleExpanded = useCallback(
        (nextExpanded?: boolean) => {
          const el = editorRef.current;
          if (el) {
            el.querySelectorAll("img.qa-img-selected").forEach((img) =>
              img.classList.remove("qa-img-selected")
            );
            const rawHtml = el.innerHTML;
            const plain = (el.textContent || "").trim();
            const hasImg = Boolean(el.querySelector("img"));
            const currentClean =
              !plain && !hasImg ? "" : sanitizeRichHtml(rawHtml);
            if (currentClean !== value) {
              onChange(currentClean);
            }
          }
          // Força reidratação limpa no DOM montado (inline <-> portal)
          lastEmittedValueRef.current = null;
          setSelectedImageEl(null);
          setColorMenuOpen(null);
          setLinkPopoverOpen(false);
          setIsExpanded((prev) =>
            nextExpanded !== undefined ? nextExpanded : !prev
          );
        },
        [value, onChange]
      );

      useEffect(() => {
        if (!isExpanded) return;
        const onKeyCapture = (e: KeyboardEvent) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            toggleExpanded(false);
          }
        };
        window.addEventListener("keydown", onKeyCapture, true);
        return () => window.removeEventListener("keydown", onKeyCapture, true);
      }, [isExpanded, toggleExpanded]);

      useEffect(() => {
        if (!colorMenuOpen && !linkPopoverOpen) return;
        const onPointerDown = (e: MouseEvent) => {
          if (
            colorMenuRef.current &&
            !colorMenuRef.current.contains(e.target as Node)
          ) {
            setColorMenuOpen(null);
            setLinkPopoverOpen(false);
          }
        };
        document.addEventListener("mousedown", onPointerDown);
        return () => document.removeEventListener("mousedown", onPointerDown);
      }, [colorMenuOpen, linkPopoverOpen]);

      const readCleanEditorHtml = useCallback((): string => {
        const el = editorRef.current;
        if (!el) return "";
        // Remove classe visual temporária de seleção antes de persistir
        el.querySelectorAll("img.qa-img-selected").forEach((img) => {
          img.classList.remove("qa-img-selected");
        });
        const rawHtml = el.innerHTML;
        const plain = (el.textContent || "").trim();
        const hasImg = Boolean(el.querySelector("img"));
        if (!plain && !hasImg) {
          return "";
        }
        return sanitizeRichHtml(rawHtml);
      }, []);

      const emitEditorChange = useCallback(() => {
        const next = readCleanEditorHtml();
        lastEmittedValueRef.current = next;
        onChange(next);
      }, [readCleanEditorHtml, onChange]);

      const saveSelection = useCallback(() => {
        const el = editorRef.current;
        const sel = window.getSelection();
        if (!el || !sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        if (el.contains(range.commonAncestorContainer)) {
          savedRangeRef.current = range.cloneRange();
        }
      }, []);

      const restoreSelectionOrEnd = useCallback(() => {
        const el = editorRef.current;
        if (!el) return;
        el.focus();
        const sel = window.getSelection();
        if (!sel) return;
        if (
          savedRangeRef.current &&
          el.contains(savedRangeRef.current.commonAncestorContainer)
        ) {
          sel.removeAllRanges();
          sel.addRange(savedRangeRef.current);
        } else {
          const range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
          savedRangeRef.current = range;
        }
      }, []);

      const refreshFormatState = useCallback(() => {
        const el = editorRef.current;
        if (!el) return;
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const anchor = sel.anchorNode;
        if (!anchor || !el.contains(anchor)) return;

        saveSelection();

        let blockTag: ActiveFormatState["block"] = "p";
        let node: Node | null = anchor;
        while (node && node !== el) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const t = (node as HTMLElement).tagName.toLowerCase();
            if (
              t === "h1" ||
              t === "h2" ||
              t === "h3" ||
              t === "blockquote" ||
              t === "pre"
            ) {
              blockTag = t;
              break;
            }
          }
          node = node.parentNode;
        }

        const qState = (cmd: string) => {
          try {
            return document.queryCommandState(cmd);
          } catch {
            return false;
          }
        };

        let align: ActiveFormatState["align"] = "left";
        if (qState("justifyCenter")) align = "center";
        else if (qState("justifyRight")) align = "right";
        else if (qState("justifyFull")) align = "justify";

        setFormats({
          bold: qState("bold"),
          italic: qState("italic"),
          underline: qState("underline"),
          strike: qState("strikeThrough"),
          ul: qState("insertUnorderedList"),
          ol: qState("insertOrderedList"),
          block: blockTag,
          align,
        });
      }, [saveSelection]);

      useEffect(() => {
        const onSelChange = () => refreshFormatState();
        document.addEventListener("selectionchange", onSelChange);
        return () => document.removeEventListener("selectionchange", onSelChange);
      }, [refreshFormatState]);

      const execCmd = useCallback(
        (command: string, commandVal?: string) => {
          restoreSelectionOrEnd();
          try {
            document.execCommand("styleWithCSS", false, "true");
          } catch {
            // ignore
          }
          document.execCommand(command, false, commandVal);
          saveSelection();
          refreshFormatState();
          emitEditorChange();
        },
        [
          restoreSelectionOrEnd,
          saveSelection,
          refreshFormatState,
          emitEditorChange,
        ]
      );

      const applyFontSize = useCallback(
        (execVal: string) => {
          setFontSizeUi(execVal);
          restoreSelectionOrEnd();
          try {
            document.execCommand("styleWithCSS", false, "false");
          } catch {
            // ignore
          }
          document.execCommand("fontSize", false, execVal);
          const meta = FONT_SIZE_OPTIONS.find((f) => f.execValue === execVal);
          const el = editorRef.current;
          if (el && meta) {
            el.querySelectorAll(`font[size="${execVal}"]`).forEach((fontEl) => {
              const span = document.createElement("span");
              span.style.fontSize = meta.cssPx;
              span.innerHTML = fontEl.innerHTML;
              fontEl.replaceWith(span);
            });
          }
          saveSelection();
          emitEditorChange();
        },
        [restoreSelectionOrEnd, saveSelection, emitEditorChange]
      );

      const applyTextColor = useCallback(
        (color: string) => {
          setColorMenuOpen(null);
          if (!color) {
            execCmd("removeFormat");
            return;
          }
          execCmd("foreColor", color);
        },
        [execCmd]
      );

      const applyHighlightColor = useCallback(
        (color: string) => {
          setColorMenuOpen(null);
          restoreSelectionOrEnd();
          try {
            document.execCommand("styleWithCSS", false, "true");
          } catch {
            // ignore
          }
          const ok = document.execCommand("hiliteColor", false, color);
          if (!ok) {
            document.execCommand("backColor", false, color);
          }
          saveSelection();
          emitEditorChange();
        },
        [restoreSelectionOrEnd, saveSelection, emitEditorChange]
      );

      const insertHtmlFragment = useCallback(
        (htmlFragment: string) => {
          restoreSelectionOrEnd();
          document.execCommand("insertHTML", false, htmlFragment);
          saveSelection();
          refreshFormatState();
          emitEditorChange();
        },
        [
          restoreSelectionOrEnd,
          saveSelection,
          refreshFormatState,
          emitEditorChange,
        ]
      );

      const uploadFilesOrdered = useCallback(
        async (files: File[]): Promise<(string | null)[]> => {
          if (files.length === 0) return [];
          const results: (string | null)[] = new Array(files.length).fill(null);
          setUploadProgress({ completed: 0, total: files.length });

          let nextIndex = 0;
          const workerCount = Math.min(3, files.length);

          try {
            await Promise.all(
              Array.from({ length: workerCount }, async () => {
                while (nextIndex < files.length) {
                  const idx = nextIndex++;
                  try {
                    results[idx] = await uploadBoardInlineImage(files[idx]);
                  } catch {
                    results[idx] = null;
                  } finally {
                    setUploadProgress((prev) =>
                      prev
                        ? { ...prev, completed: prev.completed + 1 }
                        : null
                    );
                  }
                }
              })
            );
          } finally {
            setUploadProgress(null);
          }

          return results;
        },
        []
      );

      const insertImagesAtCursor = useCallback(
        async (files: File[]) => {
          if (files.length === 0) return;

          const now = Date.now();
          if (now - lastPasteTimestampRef.current < 250) {
            return;
          }
          lastPasteTimestampRef.current = now;

          setSelectedImageEl(null);
          saveSelection();

          const uploaded = await uploadFilesOrdered(files);
          const validUrls = uploaded.filter((u): u is string => Boolean(u));
          const failedCount = files.length - validUrls.length;

          if (validUrls.length === 0) {
            notify("Falha ao enviar imagem para o servidor.", "error");
            return;
          }

          const htmlImgs = validUrls
            .map(
              (url, idx) =>
                `<p><img src="${escapeHtmlText(url)}" alt="Print ${
                  idx + 1
                }" style="max-width: 100%; border-radius: 8px;" /></p>`
            )
            .join("");

          insertHtmlFragment(`${htmlImgs}<p><br /></p>`);

          if (failedCount > 0) {
            notify(
              `${validUrls.length} print(s) inseridos; ${failedCount} falhou no envio.`,
              "info"
            );
          } else {
            notify(
              validUrls.length > 1
                ? `${validUrls.length} prints inseridos na descrição.`
                : "Print inserido na descrição.",
              "success"
            );
          }
        },
        [saveSelection, uploadFilesOrdered, insertHtmlFragment, notify]
      );

      const insertRichHtmlAtCursor = useCallback(
        async (html: string) => {
          const now = Date.now();
          if (now - lastPasteTimestampRef.current < 250) {
            return;
          }
          lastPasteTimestampRef.current = now;

          const segments = extractRichClipboardSegments(html);
          if (segments.length === 0) return;

          setSelectedImageEl(null);
          saveSelection();

          const imageFiles: File[] = [];
          const segToImageIndex = new Map<number, number>();
          segments.forEach((seg, segIdx) => {
            if (seg.type === "image") {
              segToImageIndex.set(segIdx, imageFiles.length);
              imageFiles.push(seg.file);
            }
          });

          const uploadedUrls =
            imageFiles.length > 0
              ? await uploadFilesOrdered(imageFiles)
              : [];

          let printNum = 0;
          let failedCount = 0;
          const fragments: string[] = [];

          segments.forEach((seg, segIdx) => {
            if (seg.type === "text") {
              const lines = seg.value.split("\n");
              for (const line of lines) {
                fragments.push(
                  line.trim()
                    ? `<p>${escapeHtmlText(line)}</p>`
                    : "<p><br /></p>"
                );
              }
              return;
            }
            const imgIdx = segToImageIndex.get(segIdx);
            const url = imgIdx !== undefined ? uploadedUrls[imgIdx] : null;
            if (!url) {
              failedCount += 1;
              return;
            }
            printNum += 1;
            const alt = escapeHtmlText(seg.alt || `Print ${printNum}`);
            fragments.push(
              `<p><img src="${escapeHtmlText(
                url
              )}" alt="${alt}" style="max-width: 100%; border-radius: 8px;" /></p>`
            );
          });

          if (fragments.length > 0) {
            insertHtmlFragment(fragments.join(""));
          }

          if (printNum > 0 && failedCount === 0) {
            notify(
              printNum === 1
                ? "Texto e 1 print colados na ordem original."
                : `Texto e ${printNum} prints colados na ordem original.`,
              "success"
            );
          } else if (printNum > 0 && failedCount > 0) {
            notify(
              `Texto e ${printNum} print(s) colados; ${failedCount} imagem(ns) falhou no envio.`,
              "info"
            );
          } else if (failedCount > 0) {
            notify(
              "Texto colado, mas não foi possível enviar as imagens.",
              "error"
            );
          }
        },
        [saveSelection, uploadFilesOrdered, insertHtmlFragment, notify]
      );

      useImperativeHandle(
        ref,
        () => ({
          insertPastedFiles: (files: File[]) => {
            void insertImagesAtCursor(files);
          },
          insertPastedHtml: (html: string) => {
            void insertRichHtmlAtCursor(html);
          },
        }),
        [insertImagesAtCursor, insertRichHtmlAtCursor]
      );

      const handleRemoveSelectedImage = useCallback(() => {
        if (!selectedImageEl) return;
        const parent = selectedImageEl.parentElement;
        selectedImageEl.remove();
        if (
          parent &&
          (parent.tagName === "P" || parent.tagName === "DIV") &&
          !parent.textContent?.trim() &&
          parent.children.length === 0
        ) {
          parent.remove();
        }
        setSelectedImageEl(null);
        emitEditorChange();
      }, [selectedImageEl, emitEditorChange]);

      const handleApplyLink = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = linkUrl.trim();
        if (!trimmed) {
          setLinkPopoverOpen(false);
          return;
        }
        const normalized = /^https?:\/\//i.test(trimmed)
          ? trimmed
          : `https://${trimmed}`;
        restoreSelectionOrEnd();
        const sel = window.getSelection();
        if (sel && sel.isCollapsed) {
          insertHtmlFragment(
            `<a href="${escapeHtmlText(
              normalized
            )}" target="_blank" rel="noopener noreferrer">${escapeHtmlText(
              normalized
            )}</a>`
          );
        } else {
          execCmd("createLink", normalized);
        }
        setLinkUrl("");
        setLinkPopoverOpen(false);
      };

      const editorShell = (
        <div
          data-rich-desc-editor="true"
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes("Files")) {
              e.preventDefault();
              if (!isDragOver) setIsDragOver(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDragOver(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            const files = Array.from(e.dataTransfer?.files ?? []).filter((f) =>
              f.type.startsWith("image/")
            );
            if (files.length > 0) {
              void insertImagesAtCursor(files);
            }
          }}
          className={cn(
            "relative flex w-full flex-1 flex-col overflow-hidden rounded-xl border border-[var(--gmax-border)] bg-[var(--gmax-bg)] transition-colors hover:border-[var(--gmax-blue)]/55 focus-within:border-[var(--gmax-blue)] focus-within:ring-2 focus-within:ring-[var(--gmax-blue)]/15",
            !isExpanded &&
              "min-h-[300px] sm:min-h-[360px] lg:min-h-[420px] max-h-[64vh]",
            isExpanded && "h-full min-h-0 rounded-none border-0",
            isDragOver &&
              "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)]/30 ring-2 ring-[var(--gmax-blue)]/25",
            !isExpanded && className
          )}
        >
          {/* Barra de Ferramentas estilo Word */}
          <div
            ref={colorMenuRef}
            className="relative z-10 flex flex-wrap items-center gap-1 border-b border-[var(--gmax-border)] bg-[var(--gmax-surface)] px-2.5 py-1.5"
          >
            {/* Desfazer / Refazer */}
            <div className="flex items-center gap-0.5">
              <ToolbarBtn
                title="Desfazer (Ctrl+Z)"
                onClick={() => execCmd("undo")}
              >
                <Undo2 className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Refazer (Ctrl+Y)"
                onClick={() => execCmd("redo")}
              >
                <Redo2 className="h-3.5 w-3.5" />
              </ToolbarBtn>
            </div>

            <span className="mx-0.5 h-4 w-px bg-[var(--gmax-border)]" />

            {/* Estilo de Parágrafo */}
            <select
              aria-label="Estilo do texto"
              value={formats.block}
              onMouseDown={saveSelection}
              onChange={(e) => {
                const tag = e.target.value;
                execCmd("formatBlock", tag === "p" ? "<p>" : `<${tag}>`);
              }}
              className="h-7 rounded-md border border-[var(--gmax-border)] bg-[var(--gmax-bg)] px-2 text-[11.5px] font-semibold text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            >
              <option value="p">Normal</option>
              <option value="h1">Título 1</option>
              <option value="h2">Título 2</option>
              <option value="h3">Título 3</option>
              <option value="blockquote">Citação</option>
              <option value="pre">Código</option>
            </select>

            {/* Tamanho da Fonte */}
            <select
              aria-label="Tamanho da fonte"
              value={fontSizeUi}
              onMouseDown={saveSelection}
              onChange={(e) => applyFontSize(e.target.value)}
              className="h-7 rounded-md border border-[var(--gmax-border)] bg-[var(--gmax-bg)] px-1.5 text-[11.5px] font-semibold text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
            >
              {FONT_SIZE_OPTIONS.map((fs) => (
                <option key={fs.execValue} value={fs.execValue}>
                  {fs.label}
                </option>
              ))}
            </select>

            <span className="mx-0.5 h-4 w-px bg-[var(--gmax-border)]" />

            {/* Formatação Inline */}
            <div className="flex items-center gap-0.5">
              <ToolbarBtn
                active={formats.bold}
                title="Negrito (Ctrl+B)"
                onClick={() => execCmd("bold")}
              >
                <Bold className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={formats.italic}
                title="Itálico (Ctrl+I)"
                onClick={() => execCmd("italic")}
              >
                <Italic className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={formats.underline}
                title="Sublinhado (Ctrl+U)"
                onClick={() => execCmd("underline")}
              >
                <Underline className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={formats.strike}
                title="Tachado"
                onClick={() => execCmd("strikeThrough")}
              >
                <Strikethrough className="h-3.5 w-3.5" />
              </ToolbarBtn>
            </div>

            <span className="mx-0.5 h-4 w-px bg-[var(--gmax-border)]" />

            {/* Cor do texto & Realce */}
            <div className="relative flex items-center gap-0.5">
              <ToolbarBtn
                active={colorMenuOpen === "text"}
                title="Cor do texto"
                onClick={() => {
                  saveSelection();
                  setLinkPopoverOpen(false);
                  setColorMenuOpen((v) => (v === "text" ? null : "text"));
                }}
              >
                <Palette className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={colorMenuOpen === "bg"}
                title="Marca-texto (Destaque)"
                onClick={() => {
                  saveSelection();
                  setLinkPopoverOpen(false);
                  setColorMenuOpen((v) => (v === "bg" ? null : "bg"));
                }}
              >
                <Highlighter className="h-3.5 w-3.5" />
              </ToolbarBtn>

              {colorMenuOpen && (
                <div className="absolute top-full left-0 z-30 mt-1.5 w-48 rounded-xl border bg-[var(--gmax-surface)] p-2 shadow-xl">
                  <div className="mb-1.5 text-[10.5px] font-bold tracking-wide text-[var(--gmax-text-muted)] uppercase">
                    {colorMenuOpen === "text"
                      ? "Cor do texto"
                      : "Cor do marca-texto"}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(colorMenuOpen === "text"
                      ? TEXT_COLORS
                      : HIGHLIGHT_COLORS
                    ).map((c) => (
                      <button
                        key={c.label}
                        type="button"
                        title={c.label}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          colorMenuOpen === "text"
                            ? applyTextColor(c.value)
                            : applyHighlightColor(c.value)
                        }
                        className="flex h-7 items-center justify-center rounded-lg border border-[var(--gmax-border)] text-[10px] font-bold hover:border-[var(--gmax-blue)]"
                        style={{
                          backgroundColor:
                            c.value && c.value !== "transparent"
                              ? c.value
                              : "var(--gmax-bg)",
                        }}
                      >
                        {(!c.value || c.value === "transparent") && (
                          <X className="h-3 w-3 text-[var(--gmax-text-muted)]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <span className="mx-0.5 h-4 w-px bg-[var(--gmax-border)]" />

            {/* Alinhamento */}
            <div className="flex items-center gap-0.5">
              <ToolbarBtn
                active={formats.align === "left"}
                title="Alinhar à esquerda"
                onClick={() => execCmd("justifyLeft")}
              >
                <AlignLeft className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={formats.align === "center"}
                title="Centralizar"
                onClick={() => execCmd("justifyCenter")}
              >
                <AlignCenter className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={formats.align === "right"}
                title="Alinhar à direita"
                onClick={() => execCmd("justifyRight")}
              >
                <AlignRight className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={formats.align === "justify"}
                title="Justificar"
                onClick={() => execCmd("justifyFull")}
              >
                <AlignJustify className="h-3.5 w-3.5" />
              </ToolbarBtn>
            </div>

            <span className="mx-0.5 h-4 w-px bg-[var(--gmax-border)]" />

            {/* Listas e Blocos */}
            <div className="flex items-center gap-0.5">
              <ToolbarBtn
                active={formats.ul}
                title="Lista com marcadores"
                onClick={() => execCmd("insertUnorderedList")}
              >
                <List className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={formats.ol}
                title="Lista numerada"
                onClick={() => execCmd("insertOrderedList")}
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={formats.block === "blockquote"}
                title="Citação"
                onClick={() =>
                  execCmd(
                    "formatBlock",
                    formats.block === "blockquote" ? "<p>" : "<blockquote>"
                  )
                }
              >
                <Quote className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                active={formats.block === "pre"}
                title="Bloco de código"
                onClick={() =>
                  execCmd(
                    "formatBlock",
                    formats.block === "pre" ? "<p>" : "<pre>"
                  )
                }
              >
                <Code2 className="h-3.5 w-3.5" />
              </ToolbarBtn>
              <ToolbarBtn
                title="Linha divisória"
                onClick={() => execCmd("insertHorizontalRule")}
              >
                <Minus className="h-3.5 w-3.5" />
              </ToolbarBtn>
            </div>

            <span className="mx-0.5 h-4 w-px bg-[var(--gmax-border)]" />

            {/* Link, Imagem inline e Limpar Formatação */}
            <div className="relative flex items-center gap-0.5">
              <ToolbarBtn
                active={linkPopoverOpen}
                title="Inserir link"
                onClick={() => {
                  saveSelection();
                  setColorMenuOpen(null);
                  setLinkPopoverOpen((v) => !v);
                }}
              >
                <Link2 className="h-3.5 w-3.5" />
              </ToolbarBtn>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const picked = Array.from(e.target.files ?? []).filter((f) =>
                    f.type.startsWith("image/")
                  );
                  if (picked.length > 0) {
                    void insertImagesAtCursor(picked);
                  }
                  e.target.value = "";
                }}
              />
              <ToolbarBtn
                title="Inserir imagem / print no texto"
                onClick={() => {
                  saveSelection();
                  imageInputRef.current?.click();
                }}
              >
                <ImagePlus className="h-3.5 w-3.5" />
              </ToolbarBtn>

              <ToolbarBtn
                title="Limpar formatação"
                onClick={() => execCmd("removeFormat")}
              >
                <RemoveFormatting className="h-3.5 w-3.5" />
              </ToolbarBtn>

              {linkPopoverOpen && (
                <div
                  onMouseDown={(e) => e.stopPropagation()}
                  className="absolute top-full right-0 z-30 mt-1.5 flex w-64 items-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] p-2 shadow-xl"
                >
                  <input
                    type="text"
                    autoFocus
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleApplyLink(e);
                      } else if (e.key === "Escape") {
                        setLinkPopoverOpen(false);
                      }
                    }}
                    placeholder="https://..."
                    className="h-7 flex-1 rounded-lg border bg-[var(--gmax-bg)] px-2 text-xs text-[var(--gmax-text)] focus:border-[var(--gmax-blue)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleApplyLink}
                    className="h-7 rounded-lg bg-[var(--gmax-blue)] px-2.5 text-[11px] font-semibold text-white hover:bg-[var(--gmax-blue-hover)]"
                  >
                    Aplicar
                  </button>
                </div>
              )}
            </div>

            {/* Botão responsivo Expandir / Recolher descrição */}
            <div className="ml-auto flex shrink-0 items-center pl-1">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => toggleExpanded()}
                title={
                  isExpanded
                    ? "Recolher editor (Esc)"
                    : "Expandir campo de descrição em tela ampla"
                }
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-bold transition-colors",
                  isExpanded
                    ? "border-[var(--gmax-blue)] bg-[var(--gmax-blue)] text-white hover:bg-[var(--gmax-blue-hover)]"
                    : "border-[var(--gmax-border)] bg-[var(--gmax-bg)] text-[var(--gmax-text-muted)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                )}
              >
                {isExpanded ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">Recolher</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">Expandir</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Barra contextual quando uma imagem inline é selecionada */}
          {selectedImageEl && (
            <div className="flex items-center justify-between gap-2 border-b border-[var(--gmax-blue)]/25 bg-[var(--gmax-blue-soft)] px-3 py-1 text-xs">
              <span className="font-semibold text-[var(--gmax-blue)]">
                Imagem selecionada
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenLightbox(selectedImageEl.src)}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--gmax-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--gmax-text)] shadow-2xs hover:text-[var(--gmax-blue)]"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Ampliar</span>
                </button>
                <button
                  type="button"
                  onClick={handleRemoveSelectedImage}
                  className="inline-flex items-center gap-1 rounded-md bg-rose-500 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Remover</span>
                </button>
              </div>
            </div>
          )}

          {/* Área de Edição WYSIWYG */}
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            data-placeholder={placeholder}
            onInput={() => {
              saveSelection();
              refreshFormatState();
              emitEditorChange();
            }}
            onKeyUp={refreshFormatState}
            onMouseUp={refreshFormatState}
            onClick={(e) => {
              const target = e.target as HTMLElement;
              const prevSelected =
                editorRef.current?.querySelectorAll("img.qa-img-selected");
              prevSelected?.forEach((img) =>
                img.classList.remove("qa-img-selected")
              );

              if (target.tagName === "IMG") {
                const img = target as HTMLImageElement;
                img.classList.add("qa-img-selected");
                setSelectedImageEl(img);
              } else {
                setSelectedImageEl(null);
              }
            }}
            onDoubleClick={(e) => {
              const target = e.target as HTMLElement;
              if (target.tagName === "IMG") {
                onOpenLightbox((target as HTMLImageElement).src);
              }
            }}
            onKeyDown={(e) => {
              if (
                selectedImageEl &&
                (e.key === "Backspace" || e.key === "Delete")
              ) {
                e.preventDefault();
                handleRemoveSelectedImage();
                return;
              }
              if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
                const k = e.key.toLowerCase();
                if (k === "b") {
                  e.preventDefault();
                  execCmd("bold");
                } else if (k === "i") {
                  e.preventDefault();
                  execCmd("italic");
                } else if (k === "u") {
                  e.preventDefault();
                  execCmd("underline");
                }
              }
            }}
            onPaste={(e) => {
              const html = e.clipboardData?.getData("text/html") || "";
              if (hasInlineDataImageHtml(html)) {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                void insertRichHtmlAtCursor(html);
                return;
              }

              const items = e.clipboardData?.items;
              if (items) {
                const files: File[] = [];
                for (const item of Array.from(items)) {
                  if (item.kind === "file" && item.type.startsWith("image/")) {
                    const blob = item.getAsFile();
                    if (blob) {
                      const ext =
                        blob.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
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
                  e.stopPropagation();
                  e.nativeEvent.stopImmediatePropagation();
                  void insertImagesAtCursor(files);
                  return;
                }
              }

              // Se colar HTML rico do Word/Docs sem data images, sanitiza mantendo formatação limpa
              if (html.trim()) {
                e.preventDefault();
                const sanitized = sanitizeRichHtml(html);
                if (sanitized) {
                  insertHtmlFragment(sanitized);
                } else {
                  const text = e.clipboardData?.getData("text/plain") || "";
                  if (text) {
                    document.execCommand("insertText", false, text);
                    emitEditorChange();
                  }
                }
              }
            }}
            className="qa-scroll qa-rich-content flex-1 cursor-text overflow-y-auto px-4 py-3.5 focus:outline-none"
          />

          {uploadProgress !== null && (
            <div className="flex items-center gap-2 border-t border-[var(--gmax-blue)]/20 bg-[var(--gmax-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--gmax-blue)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>
                Enviando imagem ({uploadProgress.completed}/
                {uploadProgress.total})...
              </span>
            </div>
          )}

          {isDragOver && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-[var(--gmax-blue-soft)]/80 text-xs font-bold text-[var(--gmax-blue)]">
              Solte a imagem para inserir no texto
            </div>
          )}
        </div>
      );

      if (isExpanded && mounted) {
        return (
          <>
            <div className="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--gmax-blue)]/45 bg-[var(--gmax-blue-soft)]/25 p-5 text-center text-xs">
              <span className="font-bold text-[var(--gmax-text)]">
                Editor de Descrição aberto em tela expandida
              </span>
              <button
                type="button"
                onClick={() => toggleExpanded(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gmax-blue)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--gmax-blue-hover)]"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Voltar ao tamanho normal</span>
              </button>
            </div>
            {createPortal(
              <div
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    toggleExpanded(false);
                  }
                }}
                className="fixed inset-0 z-[75] flex items-center justify-center bg-black/55 p-2 backdrop-blur-[2px] sm:p-5 lg:p-8"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border bg-[var(--gmax-surface)] shadow-2xl"
                >
                  <div className="flex shrink-0 items-center justify-between gap-3 border-b bg-[var(--gmax-bg)]/70 px-4 py-2.5 sm:px-5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--gmax-text)] sm:text-sm">
                      <Maximize2 className="h-4 w-4 text-[var(--gmax-blue)]" />
                      <span>Editor de Descrição — Modo Expandido</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleExpanded(false)}
                      className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-xs font-bold text-[var(--gmax-text)] hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)]"
                    >
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span>Recolher (Esc)</span>
                    </button>
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col">
                    {editorShell}
                  </div>
                  <div className="flex shrink-0 items-center justify-between border-t bg-[var(--gmax-bg)]/60 px-4 py-2 text-[11px] text-[var(--gmax-text-muted)]">
                    <span>
                      Pressione <kbd className="font-mono font-bold">Ctrl+V</kbd> para colar prints ou clique em Recolher para voltar ao card.
                    </span>
                  </div>
                </div>
              </div>,
              document.body
            )}
          </>
        );
      }

      return editorShell;
    }
  )
);
