"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { ClipboardPaste, Loader2, Maximize2, X } from "lucide-react";
import { uploadBoardInlineImage } from "@/lib/board-api";
import { useQa } from "@/context/QaContext";
import { cn } from "@/lib/utils";

type DescBlock =
  | { kind: "text"; id: string; text: string }
  | {
      kind: "image";
      id: string;
      url: string;
      alt: string;
      uploading?: boolean;
    };

export interface RichDescriptionHandle {
  insertPastedFiles: (files: File[]) => void;
}

interface RichDescriptionEditorProps {
  value: string;
  onChange: (markdown: string) => void;
  onOpenLightbox: (url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  placeholder?: string;
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function parseMarkdownToBlocks(md: string): DescBlock[] {
  if (!md) return [{ kind: "text", id: uid(), text: "" }];

  const blocks: DescBlock[] = [];
  const regex = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(md)) !== null) {
    const before = md.slice(lastIdx, match.index);
    const cleanedBefore = before.replace(/\n+$/, "");
    blocks.push({ kind: "text", id: uid(), text: cleanedBefore });
    blocks.push({
      kind: "image",
      id: uid(),
      alt: match[1] || "print",
      url: match[2],
    });
    lastIdx = regex.lastIndex;
    // Consume leading newlines immediately after the image tag
    if (md.slice(lastIdx).startsWith("\n\n")) lastIdx += 2;
    else if (md.slice(lastIdx).startsWith("\n")) lastIdx += 1;
  }

  const tail = md.slice(lastIdx);
  blocks.push({ kind: "text", id: uid(), text: tail });

  return blocks.length > 0 ? blocks : [{ kind: "text", id: uid(), text: "" }];
}

function serializeBlocksToMarkdown(blocks: DescBlock[]): string {
  const parts: string[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === "text") {
      if (b.text.length > 0) parts.push(b.text);
    } else if (!b.uploading && !b.url.startsWith("blob:")) {
      parts.push(`![${b.alt || "print"}](${b.url})`);
    }
  }
  return parts.join("\n\n").trim();
}

function AutoTextarea({
  value,
  placeholder,
  textareaRef,
  onFocus,
  onChange,
  onPaste,
  onKeyDown,
  minRows = 1,
}: {
  value: string;
  placeholder?: string;
  textareaRef: (el: HTMLTextAreaElement | null) => void;
  onFocus: () => void;
  onChange: (val: string) => void;
  onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  minRows?: number;
}) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minRows * 22)}px`;
  }, [value, minRows]);

  return (
    <textarea
      ref={(el) => {
        localRef.current = el;
        textareaRef(el);
      }}
      rows={minRows}
      value={value}
      placeholder={placeholder}
      onFocus={onFocus}
      onChange={(e) => onChange(e.target.value)}
      onPaste={onPaste}
      onKeyDown={onKeyDown}
      className="w-full resize-none overflow-hidden bg-transparent text-sm leading-relaxed text-[var(--gmax-text)] placeholder:text-[var(--gmax-text-muted)] focus:outline-none"
    />
  );
}

export const RichDescriptionEditor = forwardRef<
  RichDescriptionHandle,
  RichDescriptionEditorProps
>(function RichDescriptionEditor(
  { value, onChange, onOpenLightbox, onUploadingChange, placeholder },
  ref
) {
  const { notify } = useQa();
  const [blocks, setBlocks] = useState<DescBlock[]>(() =>
    parseMarkdownToBlocks(value)
  );
  const [justPasted, setJustPasted] = useState(false);

  const lastSerializedRef = useRef<string>(value);
  const focusedBlockIdRef = useRef<string | null>(null);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  // Sync external reset (ex: abrindo outro card)
  useEffect(() => {
    if (value !== lastSerializedRef.current) {
      lastSerializedRef.current = value;
      setBlocks(parseMarkdownToBlocks(value));
    }
  }, [value]);

  const commitBlocks = useCallback(
    (updater: (prev: DescBlock[]) => DescBlock[]) => {
      setBlocks((prev) => {
        const next = updater(prev);
        const uploadingNow = next.some((b) => b.kind === "image" && b.uploading);
        onUploadingChange?.(uploadingNow);
        const serialized = serializeBlocksToMarkdown(next);
        lastSerializedRef.current = serialized;
        onChange(serialized);
        return next;
      });
    },
    [onChange, onUploadingChange]
  );

  const insertImagesAtCursor = useCallback(
    (files: File[], explicitBlockId?: string, cursorPos?: number) => {
      const images = files.filter((f) => f.type.startsWith("image/"));
      if (images.length === 0) return;

      setJustPasted(true);
      setTimeout(() => setJustPasted(false), 1000);

      const createdEntries: {
        imgId: string;
        file: File;
        blobUrl: string;
      }[] = images.map((f) => ({
        imgId: uid(),
        file: f,
        blobUrl: URL.createObjectURL(f),
      }));

      let nextFocusId: string | null = null;

      commitBlocks((prev) => {
        const targetId =
          explicitBlockId ??
          focusedBlockIdRef.current ??
          prev[prev.length - 1]?.id;
        const idx = prev.findIndex((b) => b.id === targetId);
        const targetIdx = idx >= 0 ? idx : prev.length - 1;
        const targetBlock = prev[targetIdx];

        const inserted: DescBlock[] = [];
        for (const entry of createdEntries) {
          inserted.push({
            kind: "image",
            id: entry.imgId,
            url: entry.blobUrl,
            alt: entry.file.name || "print",
            uploading: true,
          });
        }

        if (targetBlock && targetBlock.kind === "text") {
          const splitAt =
            typeof cursorPos === "number"
              ? cursorPos
              : targetBlock.text.length;
          const beforeText = targetBlock.text
            .slice(0, splitAt)
            .replace(/\n+$/, "");
          const afterText = targetBlock.text
            .slice(splitAt)
            .replace(/^\n+/, "");
          const tailId = uid();
          nextFocusId = tailId;

          const replacement: DescBlock[] = [
            { kind: "text", id: targetBlock.id, text: beforeText },
            ...inserted,
            { kind: "text", id: tailId, text: afterText },
          ];

          return [
            ...prev.slice(0, targetIdx),
            ...replacement,
            ...prev.slice(targetIdx + 1),
          ];
        }

        const tailId = uid();
        nextFocusId = tailId;
        return [
          ...prev,
          ...inserted,
          { kind: "text", id: tailId, text: "" },
        ];
      });

      if (nextFocusId) {
        const idToFocus = nextFocusId;
        setTimeout(() => {
          const el = textareaRefs.current[idToFocus];
          if (el) {
            el.focus();
            el.setSelectionRange(0, 0);
          }
        }, 20);
      }

      // Upload assíncrono para o Supabase Storage preservando o texto que o usuário continuar digitando
      createdEntries.forEach(async (entry) => {
        try {
          const publicUrl = await uploadBoardInlineImage(entry.file);
          URL.revokeObjectURL(entry.blobUrl);
          commitBlocks((prev) =>
            prev.map((b) =>
              b.kind === "image" && b.id === entry.imgId
                ? { ...b, url: publicUrl, uploading: false }
                : b
            )
          );
        } catch (err) {
          URL.revokeObjectURL(entry.blobUrl);
          notify(
            err instanceof Error
              ? err.message
              : "Erro ao enviar imagem colada.",
            "error"
          );
          commitBlocks((prev) => prev.filter((b) => b.id !== entry.imgId));
        }
      });
    },
    [commitBlocks, notify]
  );

  useImperativeHandle(
    ref,
    () => ({
      insertPastedFiles: (files: File[]) => {
        insertImagesAtCursor(files);
      },
    }),
    [insertImagesAtCursor]
  );

  const removeImageBlock = useCallback(
    (imgIndex: number) => {
      commitBlocks((prev) => {
        const target = prev[imgIndex];
        if (!target || target.kind !== "image") return prev;
        if (target.url.startsWith("blob:")) {
          URL.revokeObjectURL(target.url);
        }

        const next = prev.filter((_, i) => i !== imgIndex);
        // Merge adjacent text blocks cleanly so there are no awkward gaps
        const merged: DescBlock[] = [];
        for (const b of next) {
          const last = merged[merged.length - 1];
          if (b.kind === "text" && last && last.kind === "text") {
            const combined = [last.text, b.text]
              .filter((s) => s.length > 0)
              .join("\n");
            merged[merged.length - 1] = { ...last, text: combined };
          } else {
            merged.push(b);
          }
        }
        return merged.length > 0
          ? merged
          : [{ kind: "text", id: uid(), text: "" }];
      });
    },
    [commitBlocks]
  );

  const imageCount = blocks.filter((b) => b.kind === "image").length;
  const isUploading = blocks.some((b) => b.kind === "image" && b.uploading);

  return (
    <div
      className={cn(
        "rounded-xl border bg-[var(--gmax-bg)] transition-colors focus-within:border-[var(--gmax-blue)] focus-within:ring-2 focus-within:ring-[var(--gmax-blue)]/15",
        justPasted && "border-[var(--gmax-blue)] bg-[var(--gmax-blue-soft)]/30"
      )}
    >
      <div className="min-h-[180px] space-y-2.5 p-3.5">
        {blocks.map((block, index) => {
          if (block.kind === "text") {
            const isOnlyBlock = blocks.length === 1;
            const prevIsImage = index > 0 && blocks[index - 1]?.kind === "image";

            return (
              <AutoTextarea
                key={block.id}
                value={block.text}
                minRows={isOnlyBlock ? 6 : 1}
                placeholder={
                  index === 0
                    ? placeholder
                    : prevIsImage
                    ? "Continue escrevendo ou cole outro print com Ctrl+V..."
                    : ""
                }
                textareaRef={(el) => {
                  textareaRefs.current[block.id] = el;
                }}
                onFocus={() => {
                  focusedBlockIdRef.current = block.id;
                }}
                onChange={(nextText) => {
                  commitBlocks((prev) =>
                    prev.map((b) =>
                      b.id === block.id && b.kind === "text"
                        ? { ...b, text: nextText }
                        : b
                    )
                  );
                }}
                onPaste={(e) => {
                  const items = e.clipboardData?.items;
                  if (!items) return;
                  const imgFiles: File[] = [];
                  for (const item of Array.from(items)) {
                    if (
                      item.kind === "file" &&
                      item.type.startsWith("image/")
                    ) {
                      const blob = item.getAsFile();
                      if (blob) {
                        const ext =
                          blob.type.split("/")[1]?.replace("jpeg", "jpg") ||
                          "png";
                        imgFiles.push(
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
                  if (imgFiles.length > 0) {
                    e.preventDefault();
                    e.stopPropagation();
                    const cursor =
                      e.currentTarget.selectionStart ?? block.text.length;
                    insertImagesAtCursor(imgFiles, block.id, cursor);
                  }
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === "Backspace" &&
                    prevIsImage &&
                    e.currentTarget.selectionStart === 0 &&
                    e.currentTarget.selectionEnd === 0
                  ) {
                    e.preventDefault();
                    removeImageBlock(index - 1);
                  }
                }}
              />
            );
          }

          return (
            <div
              key={block.id}
              className="group relative inline-flex max-w-full flex-col overflow-hidden rounded-xl border bg-[var(--gmax-surface)] shadow-2xs"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={block.url}
                alt={block.alt}
                onClick={() => {
                  if (!block.uploading) onOpenLightbox(block.url);
                }}
                className="block max-h-[240px] w-auto max-w-full cursor-pointer object-contain"
              />

              {block.uploading && (
                <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/50 text-xs font-semibold text-white">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Enviando print...</span>
                </div>
              )}

              {!block.uploading && (
                <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => onOpenLightbox(block.url)}
                    title="Ampliar imagem"
                    className="rounded-lg bg-black/70 p-1.5 text-white hover:bg-black"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeImageBlock(index)}
                    title="Remover imagem"
                    className="rounded-lg bg-black/70 p-1.5 text-white hover:bg-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Rodapé discreto dentro da própria descrição */}
      <div className="flex items-center justify-between border-t px-3.5 py-2 text-[11.5px] text-[var(--gmax-text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <ClipboardPaste className="h-3.5 w-3.5 text-[var(--gmax-blue)]" />
          <span>
            {isUploading
              ? "Enviando imagem colada para o Supabase..."
              : "Cole imagens direto aqui dentro com Ctrl+V"}
          </span>
        </span>
        {imageCount > 0 && (
          <span className="rounded-md bg-[var(--gmax-blue-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--gmax-blue)]">
            {imageCount} {imageCount === 1 ? "print" : "prints"}
          </span>
        )}
      </div>
    </div>
  );
});
