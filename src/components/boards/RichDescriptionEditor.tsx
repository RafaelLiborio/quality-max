"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Loader2, Maximize2, X } from "lucide-react";
import { uploadBoardInlineImage } from "@/lib/board-api";
import {
  extractRichClipboardSegments,
  hasInlineDataImageHtml,
} from "@/lib/clipboard-html";
import { useQa } from "@/context/QaContext";
import { cn } from "@/lib/utils";

export interface RichDescriptionHandle {
  insertPastedFiles: (files: File[]) => void;
  insertPastedHtml: (html: string) => void;
}

interface RichDescriptionEditorProps {
  value: string;
  onChange: (markdown: string) => void;
  onOpenLightbox: (url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  placeholder?: string;
  className?: string;
}

type DescBlock =
  | { kind: "text"; id: string; text: string }
  | { kind: "image"; id: string; url: string; alt: string };

const IMG_LINE_REGEX = /^!\[([^\]]*)\]\(([^)]+)\)$/;

function parseBlocks(markdown: string): DescBlock[] {
  const lines = (markdown || "").split("\n");
  const blocks: DescBlock[] = [];
  let textBuffer: string[] = [];
  let idx = 0;

  const flushText = () => {
    blocks.push({
      kind: "text",
      id: `t-${idx++}`,
      text: textBuffer.join("\n"),
    });
    textBuffer = [];
  };

  for (const line of lines) {
    const match = line.trim().match(IMG_LINE_REGEX);
    if (match) {
      flushText();
      blocks.push({
        kind: "image",
        id: `i-${idx++}`,
        alt: match[1] || "Print do bug",
        url: match[2],
      });
    } else {
      textBuffer.push(line);
    }
  }

  flushText();

  if (blocks.length === 0) {
    blocks.push({ kind: "text", id: "t-0", text: "" });
  }
  return blocks;
}

function serializeBlocks(blocks: DescBlock[]): string {
  const parts: string[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === "text") {
      parts.push(b.text);
    } else {
      parts.push(`![${b.alt || "Print"}](${b.url})`);
    }
  }
  return parts.join("\n");
}

function AutoTextarea({
  value,
  placeholder,
  textareaRef,
  onChange,
  onFocus,
  onPasteImage,
  onPasteRichHtml,
  onKeyDown,
}: {
  value: string;
  placeholder?: string;
  textareaRef: (el: HTMLTextAreaElement | null) => void;
  onChange: (next: string) => void;
  onFocus: () => void;
  onPasteImage: (files: File[]) => void;
  onPasteRichHtml: (html: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
}) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);
  const lastResizedValueRef = useRef<string | null>(null);

  const resize = useCallback(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(28, el.scrollHeight)}px`;
  }, []);

  useEffect(() => {
    if (lastResizedValueRef.current === value) return;
    lastResizedValueRef.current = value;
    resize();
  }, [value, resize]);

  return (
    <textarea
      ref={(el) => {
        localRef.current = el;
        textareaRef(el);
      }}
      rows={1}
      value={value}
      placeholder={placeholder}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      onChange={(e) => {
        onChange(e.target.value);
        resize();
      }}
      onPaste={(e) => {
        // 1. Leitura síncrona do HTML para capturar notas com texto + imagens base64 intercaladas
        const html = e.clipboardData?.getData("text/html") || "";
        if (hasInlineDataImageHtml(html)) {
          e.preventDefault();
          e.stopPropagation();
          e.nativeEvent.stopImmediatePropagation();
          onPasteRichHtml(html);
          return;
        }

        // 2. Fluxo padrão para prints únicos ou arquivos de imagem via clipboardData.items
        const items = e.clipboardData?.items;
        if (!items) return;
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
          e.stopPropagation();
          e.nativeEvent.stopImmediatePropagation();
          onPasteImage(files);
        }
      }}
      className="w-full resize-none overflow-hidden bg-transparent text-[13.5px] leading-relaxed text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:outline-none"
    />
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
      const [uploadProgress, setUploadProgress] = useState<{
        completed: number;
        total: number;
      } | null>(null);
      const [focusedTextIndex, setFocusedTextIndex] = useState<number>(0);
      const [selectedImageId, setSelectedImageId] = useState<string | null>(
        null
      );
      const [isDragOver, setIsDragOver] = useState(false);
      const lastPasteTimestampRef = useRef<number>(0);
      const textareaRefs = useRef<Map<number, HTMLTextAreaElement>>(new Map());
      const pendingFocusRef = useRef<{ index: number; cursorPos: number } | null>(
        null
      );
      const valueRef = useRef(value);
      valueRef.current = value;

      const blocks = useMemo(() => parseBlocks(value), [value]);
      const isCompletelyEmpty =
        blocks.length === 1 &&
        blocks[0].kind === "text" &&
        blocks[0].text === "";

      useEffect(() => {
        onUploadingChange?.(uploadProgress !== null);
      }, [uploadProgress, onUploadingChange]);

      useEffect(() => {
        const pending = pendingFocusRef.current;
        if (!pending) return;
        const el = textareaRefs.current.get(pending.index);
        if (el) {
          pendingFocusRef.current = null;
          requestAnimationFrame(() => {
            el.focus();
            const pos = Math.min(pending.cursorPos, el.value.length);
            el.setSelectionRange(pos, pos);
          });
        }
      }, [blocks]);

      const updateBlockText = useCallback(
        (blockIndex: number, nextText: string) => {
          const current = parseBlocks(valueRef.current);
          if (!current[blockIndex] || current[blockIndex].kind !== "text") {
            return;
          }
          current[blockIndex] = { ...current[blockIndex], text: nextText };
          onChange(serializeBlocks(current));
        },
        [onChange]
      );

      const removeImageBlock = useCallback(
        (blockIndex: number) => {
          const current = parseBlocks(valueRef.current);
          const target = current[blockIndex];
          if (!target || target.kind !== "image") return;

          const prev = current[blockIndex - 1];
          const next = current[blockIndex + 1];

          if (prev?.kind === "text" && next?.kind === "text") {
            const prevText = prev.text;
            const nextText = next.text;
            const merged =
              prevText && nextText
                ? `${prevText}\n${nextText}`
                : prevText || nextText;
            const cursorPos = prevText.length;
            const nextBlocks = [
              ...current.slice(0, blockIndex - 1),
              { ...prev, text: merged },
              ...current.slice(blockIndex + 2),
            ];
            pendingFocusRef.current = { index: blockIndex - 1, cursorPos };
            setFocusedTextIndex(blockIndex - 1);
            setSelectedImageId(null);
            onChange(serializeBlocks(nextBlocks));
          } else {
            const nextBlocks = current.filter((_, i) => i !== blockIndex);
            if (nextBlocks.length === 0) {
              nextBlocks.push({ kind: "text", id: "t-0", text: "" });
            }
            const focusIdx = Math.max(0, blockIndex - 1);
            const focusBlock = nextBlocks[focusIdx];
            pendingFocusRef.current = {
              index: focusIdx,
              cursorPos:
                focusBlock?.kind === "text" ? focusBlock.text.length : 0,
            };
            setFocusedTextIndex(focusIdx);
            setSelectedImageId(null);
            onChange(serializeBlocks(nextBlocks));
          }
        },
        [onChange]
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

      const resolveInsertionAnchor = useCallback(
        (current: DescBlock[]): {
          targetIdx: number;
          selStart: number;
          selEnd: number;
        } => {
          let targetIdx = focusedTextIndex;
          if (!current[targetIdx] || current[targetIdx].kind !== "text") {
            targetIdx = current.findLastIndex((b) => b.kind === "text");
            if (targetIdx === -1) {
              current.push({
                kind: "text",
                id: `t-${Date.now()}`,
                text: "",
              });
              targetIdx = current.length - 1;
            }
          }

          const textarea = textareaRefs.current.get(targetIdx);
          const targetBlock = current[targetIdx] as Extract<
            DescBlock,
            { kind: "text" }
          >;
          const isFocused =
            Boolean(textarea) && document.activeElement === textarea;
          const selStart = isFocused
            ? textarea!.selectionStart ?? targetBlock.text.length
            : targetBlock.text.length;
          const selEnd = isFocused
            ? textarea!.selectionEnd ?? selStart
            : selStart;

          return { targetIdx, selStart, selEnd };
        },
        [focusedTextIndex]
      );

      const insertImagesAtCursor = useCallback(
        async (files: File[]) => {
          if (files.length === 0) return;

          // Bloqueia eventos duplicados disparados no mesmo Ctrl+V
          const now = Date.now();
          if (now - lastPasteTimestampRef.current < 250) {
            return;
          }
          lastPasteTimestampRef.current = now;

          setSelectedImageId(null);
          const initialBlocks = parseBlocks(valueRef.current);
          const { targetIdx, selStart, selEnd } =
            resolveInsertionAnchor(initialBlocks);

          const uploaded = await uploadFilesOrdered(files);
          const validUrls = uploaded.filter((u): u is string => Boolean(u));
          const failedCount = files.length - validUrls.length;

          if (validUrls.length === 0) {
            notify("Falha ao enviar imagem para o servidor.", "error");
            return;
          }

          const current = parseBlocks(valueRef.current);
          const safeIdx =
            current[targetIdx] && current[targetIdx].kind === "text"
              ? targetIdx
              : Math.max(
                  0,
                  current.findLastIndex((b) => b.kind === "text")
                );
          if (!current[safeIdx] || current[safeIdx].kind !== "text") {
            current.push({ kind: "text", id: `t-${Date.now()}`, text: "" });
          }

          const targetBlock = current[safeIdx] as Extract<
            DescBlock,
            { kind: "text" }
          >;
          const beforeText = targetBlock.text
            .slice(0, Math.min(selStart, targetBlock.text.length))
            .replace(/\n+$/, "");
          const afterText = targetBlock.text
            .slice(Math.min(selEnd, targetBlock.text.length))
            .replace(/^\n+/, "");

          const stamp = Date.now();
          const inserted: DescBlock[] = [
            { kind: "text", id: `t-b-${stamp}`, text: beforeText },
          ];
          validUrls.forEach((url, idx) => {
            inserted.push({
              kind: "image",
              id: `i-${stamp}-${idx}`,
              url,
              alt: `Print ${idx + 1}`,
            });
          });
          inserted.push({
            kind: "text",
            id: `t-a-${stamp}`,
            text: afterText,
          });

          const nextBlocks = [
            ...current.slice(0, safeIdx),
            ...inserted,
            ...current.slice(safeIdx + 1),
          ];

          const nextFocusIdx = safeIdx + inserted.length - 1;
          pendingFocusRef.current = { index: nextFocusIdx, cursorPos: 0 };
          setFocusedTextIndex(nextFocusIdx);
          onChange(serializeBlocks(nextBlocks));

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
        [notify, onChange, resolveInsertionAnchor, uploadFilesOrdered]
      );

      const insertRichHtmlAtCursor = useCallback(
        async (html: string) => {
          // Trava única por colagem (não bloqueia o lote interno de imagens deste HTML)
          const now = Date.now();
          if (now - lastPasteTimestampRef.current < 250) {
            return;
          }
          lastPasteTimestampRef.current = now;

          const segments = extractRichClipboardSegments(html);
          if (segments.length === 0) return;

          setSelectedImageId(null);
          const initialBlocks = parseBlocks(valueRef.current);
          const { targetIdx, selStart, selEnd } =
            resolveInsertionAnchor(initialBlocks);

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

          const current = parseBlocks(valueRef.current);
          let safeIdx = targetIdx;
          if (!current[safeIdx] || current[safeIdx].kind !== "text") {
            safeIdx = current.findLastIndex((b) => b.kind === "text");
            if (safeIdx === -1) {
              current.push({
                kind: "text",
                id: `t-${Date.now()}`,
                text: "",
              });
              safeIdx = current.length - 1;
            }
          }

          const targetBlock = current[safeIdx] as Extract<
            DescBlock,
            { kind: "text" }
          >;
          const beforeText = targetBlock.text.slice(
            0,
            Math.min(selStart, targetBlock.text.length)
          );
          const afterText = targetBlock.text.slice(
            Math.min(selEnd, targetBlock.text.length)
          );

          const stamp = Date.now();
          const inserted: DescBlock[] = [];
          let textAcc = beforeText;
          let printNum = 0;
          let failedCount = 0;
          let uid = 0;

          const appendToTextAcc = (chunk: string) => {
            if (!chunk) return;
            if (!textAcc) {
              textAcc = chunk;
            } else if (textAcc.endsWith("\n") || chunk.startsWith("\n")) {
              textAcc = `${textAcc}${chunk}`;
            } else {
              textAcc = `${textAcc}\n${chunk}`;
            }
          };

          segments.forEach((seg, segIdx) => {
            if (seg.type === "text") {
              appendToTextAcc(seg.value);
              return;
            }
            const imgIdx = segToImageIndex.get(segIdx);
            const url = imgIdx !== undefined ? uploadedUrls[imgIdx] : null;
            if (!url) {
              failedCount += 1;
              return;
            }

            printNum += 1;
            inserted.push({
              kind: "text",
              id: `t-h-${stamp}-${uid++}`,
              text: textAcc.replace(/\n+$/, ""),
            });
            textAcc = "";
            inserted.push({
              kind: "image",
              id: `i-h-${stamp}-${uid++}`,
              url,
              alt: seg.alt || `Print ${printNum}`,
            });
          });

          const cleanTrailingAfter = afterText.replace(/^\n+/, "");
          const cleanTextBeforeAfter = textAcc;
          const mergedTailText = cleanTrailingAfter
            ? cleanTextBeforeAfter
              ? `${cleanTextBeforeAfter}\n${cleanTrailingAfter}`
              : cleanTrailingAfter
            : cleanTextBeforeAfter;
          const tailCursorPos = cleanTextBeforeAfter.length;

          inserted.push({
            kind: "text",
            id: `t-h-${stamp}-${uid++}`,
            text: mergedTailText,
          });

          const nextBlocks = [
            ...current.slice(0, safeIdx),
            ...inserted,
            ...current.slice(safeIdx + 1),
          ];

          const nextFocusIdx = safeIdx + inserted.length - 1;
          pendingFocusRef.current = {
            index: nextFocusIdx,
            cursorPos: tailCursorPos,
          };
          setFocusedTextIndex(nextFocusIdx);
          onChange(serializeBlocks(nextBlocks));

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
        [notify, onChange, resolveInsertionAnchor, uploadFilesOrdered]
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

      const focusLastTextBlock = useCallback(() => {
        setSelectedImageId(null);
        let lastTextIdx = -1;
        for (let i = blocks.length - 1; i >= 0; i--) {
          if (blocks[i].kind === "text") {
            lastTextIdx = i;
            break;
          }
        }
        if (lastTextIdx >= 0) {
          const el = textareaRefs.current.get(lastTextIdx);
          if (el) {
            el.focus();
            const len = el.value.length;
            el.setSelectionRange(len, len);
            setFocusedTextIndex(lastTextIdx);
          }
        }
      }, [blocks]);

      return (
        <div
          data-rich-desc-editor="true"
          tabIndex={0}
          onKeyDown={(e) => {
            if (
              selectedImageId &&
              (e.key === "Backspace" || e.key === "Delete")
            ) {
              e.preventDefault();
              const idx = blocks.findIndex((b) => b.id === selectedImageId);
              if (idx >= 0) {
                removeImageBlock(idx);
              }
            }
          }}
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
          onClick={(e) => {
            // Clicar no fundo vazio do editor foca o último bloco de texto (padrão ClipNote)
            if (e.target === e.currentTarget) {
              focusLastTextBlock();
            }
          }}
          className={cn(
            "qa-scroll relative flex min-h-[280px] sm:min-h-[340px] lg:min-h-[400px] max-h-[62vh] w-full flex-1 cursor-text flex-col overflow-y-auto rounded-xl border border-[var(--gmax-border)] bg-[var(--gmax-bg)] px-4 py-3.5 transition-colors hover:border-[var(--gmax-blue)]/55 focus-within:border-[var(--gmax-blue)] focus-within:ring-2 focus-within:ring-[var(--gmax-blue)]/15 focus:outline-none",
            isDragOver &&
              "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)]/30 ring-2 ring-[var(--gmax-blue)]/25",
            className
          )}
        >
          <div
            className="flex-1 space-y-2"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                focusLastTextBlock();
              }
            }}
          >
            {blocks.map((block, index) => {
              if (block.kind === "text") {
                const showPlaceholder = isCompletelyEmpty && index === 0;
                return (
                  <AutoTextarea
                    key={block.id}
                    value={block.text}
                    placeholder={showPlaceholder ? placeholder : undefined}
                    textareaRef={(el) => {
                      if (el) textareaRefs.current.set(index, el);
                      else textareaRefs.current.delete(index);
                    }}
                    onFocus={() => {
                      setSelectedImageId(null);
                      setFocusedTextIndex(index);
                    }}
                    onChange={(next) => updateBlockText(index, next)}
                    onPasteImage={(files) => void insertImagesAtCursor(files)}
                    onPasteRichHtml={(html) =>
                      void insertRichHtmlAtCursor(html)
                    }
                    onKeyDown={(e) => {
                      if (
                        e.key === "Backspace" &&
                        e.currentTarget.selectionStart === 0 &&
                        e.currentTarget.selectionEnd === 0 &&
                        index > 0 &&
                        blocks[index - 1]?.kind === "image"
                      ) {
                        e.preventDefault();
                        removeImageBlock(index - 1);
                      }
                    }}
                  />
                );
              }

              const isSelected = selectedImageId === block.id;
              return (
                <div
                  key={block.id}
                  className="group relative my-1.5 inline-flex max-w-full items-start"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedImageId(block.id);
                  }}
                >
                  <div
                    className={`relative overflow-hidden rounded-lg border bg-[var(--gmax-surface-muted)] shadow-xs transition-all ${
                      isSelected
                        ? "border-[var(--gmax-blue)] ring-2 ring-[var(--gmax-blue)]/35"
                        : "border-[var(--gmax-border)] hover:border-[var(--gmax-blue)]/60"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={block.url}
                      alt={block.alt}
                      onDoubleClick={() => onOpenLightbox(block.url)}
                      className="block max-h-[220px] w-auto max-w-full cursor-pointer object-contain"
                    />
                    <div
                      className={`absolute right-1.5 top-1.5 flex items-center gap-1 transition-opacity ${
                        isSelected
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenLightbox(block.url);
                        }}
                        title="Ampliar imagem"
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white shadow hover:bg-black"
                      >
                        <Maximize2 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeImageBlock(index);
                        }}
                        title="Remover imagem da descrição (ou Delete)"
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white shadow hover:bg-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {uploadProgress && (
            <div className="mt-2 inline-flex items-center gap-2 self-start rounded-md border border-[var(--gmax-blue)]/30 bg-[var(--gmax-blue-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--gmax-blue)]">
              <Loader2 className="h-3 w-3 animate-spin" />
              {uploadProgress.total > 1
                ? `Enviando prints (${uploadProgress.completed}/${uploadProgress.total})...`
                : "Enviando print..."}
            </div>
          )}
        </div>
      );
    }
  )
);
