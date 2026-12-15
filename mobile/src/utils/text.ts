export function normText(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function stripHtmlToText(html?: string | null): string {
  if (!html) return "";
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function extractCheckedChecklistLines(plainText: string): string[] {
  if (!plainText) return [];
  const lines = plainText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.filter((line) => /^(\[\s*x\s*\]|x\s)/i.test(line));
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return "";
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  const diffMin = Math.floor((Date.now() - time) / 60000);
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `há ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "ontem";
  if (diffDay < 7) return `há ${diffDay} d`;
  return new Date(iso).toLocaleDateString("pt-BR");
}

export function getDeadlineBadgeInfo(
  dueDate?: string | null,
  owner?: "dev" | "qa" | null
): {
  label: string;
  tone: "danger" | "warning" | "neutral";
} | null {
  if (!dueDate) return null;
  const d = new Date(dueDate.length === 10 ? `${dueDate}T12:00:00` : dueDate);
  if (Number.isNaN(d.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);

  const diffDays = Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  const prefix = owner === "qa" ? "Prazo QA" : "Prazo Dev";

  if (diffDays < 0) {
    return {
      label: `${prefix}: Atrasado (${Math.abs(diffDays)}d)`,
      tone: "danger",
    };
  }
  if (diffDays === 0) {
    return { label: `${prefix}: Hoje`, tone: "danger" };
  }
  if (diffDays === 1) {
    return { label: `${prefix}: Amanhã`, tone: "warning" };
  }
  return {
    label: `${prefix}: ${target.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
    })}`,
    tone: "neutral",
  };
}

export function isRejectedColumnTitle(title?: string | null): boolean {
  return /reprovad/i.test(normText(title));
}

export function isQaColumnTitle(title?: string | null): boolean {
  return /aguardando\s*test|pronto\s*para\s*test|em\s*test/i.test(
    normText(title)
  );
}

export function isApprovedColumnTitle(title?: string | null): boolean {
  return /aprovad|publicad|validacao\s*po|concluid/i.test(normText(title));
}

export function isDevColumnTitle(title?: string | null): boolean {
  return /desenvolv|a\s*fazer|code\s*review|refinamento|doing|todo/i.test(
    normText(title)
  );
}

export function getInitials(name?: string | null): string {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "QM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
