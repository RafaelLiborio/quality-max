"use client";

import React, { useRef, useState } from "react";
import { Camera, Loader2, Trash2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

interface AvatarUploaderProps {
  value: string | null;
  name?: string;
  accentColor?: string;
  onChange: (url: string | null) => void;
  size?: "md" | "lg";
  disabled?: boolean;
}

export function getInitials(name?: string): string {
  const clean = (name || "").trim();
  if (!clean) return "QA";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AvatarUploader({
  value,
  name,
  accentColor = "#4c38ab",
  onChange,
  size = "lg",
  disabled = false,
}: AvatarUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | null | undefined) => {
    if (!file || disabled || uploading) return;
    setError(null);

    if (!file.type.startsWith("image/")) {
      setError("Escolha uma imagem PNG, JPG, WEBP ou GIF.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("A imagem deve ter no máximo 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/users/avatar", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        public_url?: string;
        error?: string;
      };
      if (!res.ok || !data?.ok || !data.public_url) {
        throw new Error(data?.error || "Falha ao enviar foto de perfil.");
      }
      onChange(data.public_url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao enviar foto de perfil."
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const dimClass = size === "lg" ? "h-24 w-24" : "h-18 w-18";

  return (
    <div className="flex flex-col items-center gap-2.5 sm:flex-row sm:items-center sm:gap-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const dropped = e.dataTransfer.files?.[0];
          void handleFile(dropped);
        }}
        onClick={() => !disabled && !uploading && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!disabled && !uploading) inputRef.current?.click();
          }
        }}
        title="Clique ou arraste uma foto de perfil"
        className={cn(
          "group relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 transition-all",
          dimClass,
          dragging
            ? "scale-105 border-[var(--gmax-blue)] ring-4 ring-[var(--gmax-blue)]/25"
            : "border-[var(--gmax-border)] hover:border-[var(--gmax-blue)]"
        )}
        style={{
          background: value
            ? "var(--gmax-surface-muted)"
            : `linear-gradient(135deg, ${accentColor}, color-mix(in oklab, ${accentColor} 65%, #06b6d4))`,
        }}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt={name || "Foto de perfil"}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-xl font-extrabold tracking-tight text-white">
            {getInitials(name)}
          </span>
        )}

        <div
          className={cn(
            "absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white transition-opacity",
            uploading ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          )}
        >
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <>
              <Camera className="h-5 w-5" />
              <span className="mt-0.5 text-[10px] font-bold">Alterar</span>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center gap-1.5 text-center sm:items-start sm:text-left">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border bg-[var(--gmax-surface)] px-3 py-1.5 text-xs font-bold text-[var(--gmax-text)] transition-colors hover:border-[var(--gmax-blue)] hover:text-[var(--gmax-blue)] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{value ? "Trocar foto" : "Enviar foto"}</span>
          </button>

          {value && (
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remover</span>
            </button>
          )}
        </div>
        <p className="text-[11px] text-[var(--gmax-text-muted)]">
          PNG, JPG, WEBP ou GIF até 5 MB.
        </p>
        {error && (
          <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
    </div>
  );
}
