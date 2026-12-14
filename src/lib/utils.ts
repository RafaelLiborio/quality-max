import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const val = bytes / Math.pow(1024, index);
  return `${val.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

const DATE_TIME_BR_FMT = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const SHORT_DATE_BR_FMT = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateTimeBr(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return DATE_TIME_BR_FMT.format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatShortDateBr(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return SHORT_DATE_BR_FMT.format(new Date(iso));
  } catch {
    return iso;
  }
}

export function normalizeSearchText(value?: string | null): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function matchesSearchQuery(
  query: string,
  ...fields: (string | null | undefined)[]
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(fields.filter(Boolean).join(" "));
  return tokens.every((token) => haystack.includes(token));
}

export interface HighlightSegment {
  text: string;
  matched: boolean;
}

export function getHighlightSegments(
  text: string,
  query?: string | null
): HighlightSegment[] {
  if (!text) return [];
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [{ text, matched: false }];

  const normChars: string[] = [];
  const origIdxMap: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const stripped = text[i]
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    for (let j = 0; j < stripped.length; j++) {
      normChars.push(stripped[j]);
      origIdxMap.push(i);
    }
  }
  const normText = normChars.join("");
  const matchedFlags = new Array<boolean>(text.length).fill(false);

  const markMatches = (needle: string) => {
    if (!needle) return;
    let start = 0;
    while (start <= normText.length - needle.length) {
      const idx = normText.indexOf(needle, start);
      if (idx === -1) break;
      for (let k = idx; k < idx + needle.length; k++) {
        matchedFlags[origIdxMap[k]] = true;
      }
      start = idx + needle.length;
    }
  };

  markMatches(normalizedQuery);
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    for (const token of tokens) {
      markMatches(token);
    }
  }

  const segments: HighlightSegment[] = [];
  let segStart = 0;
  for (let i = 1; i <= text.length; i++) {
    if (i === text.length || matchedFlags[i] !== matchedFlags[segStart]) {
      segments.push({
        text: text.slice(segStart, i),
        matched: matchedFlags[segStart],
      });
      segStart = i;
    }
  }
  return segments;
}
