import type {
  QaCardChecklistItemSnapshot,
  QaCardChecklistSnapshot,
  QaChecklist,
  QaChecklistRun,
  QaChecklistRunItem,
} from "./types";

export const QA_SCREEN_TYPE_PRESETS = [
  "PC",
  "Celular",
  "Tablet",
  "Televisão",
] as const;

export const QA_BROWSER_PRESETS = [
  "Chrome",
  "Edge",
  "Firefox",
  "Safari",
  "Opera",
  "Brave",
  "App Mobile",
] as const;

export const QA_AUTO_BLOCK_START = "--- Dados do Teste & Checklist QA ---";
export const QA_AUTO_BLOCK_END = "--- Fim Dados QA ---";

function extractRunItemOptions(item: QaChecklistRunItem): string[] {
  if (Array.isArray(item.options) && item.options.length > 0) {
    return item.options;
  }
  if (item.description?.trim()) {
    return [item.description.trim()];
  }
  return [];
}

function extractRunItemChecked(
  item: QaChecklistRunItem,
  optionCount: number
): number[] {
  if (Array.isArray(item.checked_options) && item.checked_options.length > 0) {
    return Array.from(
      new Set(
        item.checked_options.filter(
          (idx) => typeof idx === "number" && idx >= 0 && idx < optionCount
        )
      )
    ).sort((a, b) => a - b);
  }
  if (item.status === "aprovado") {
    return Array.from({ length: optionCount }, (_, idx) => idx);
  }
  return [];
}

export function checklistRunToCardSnapshot(
  run: QaChecklistRun
): QaCardChecklistSnapshot {
  const items: QaCardChecklistItemSnapshot[] = (run.items ?? []).map((it) => {
    const opts = extractRunItemOptions(it);
    return {
      id: it.id,
      title: it.title,
      options: opts,
      checked_options:
        opts.length > 0
          ? extractRunItemChecked(it, opts.length)
          : it.status === "aprovado"
          ? [0]
          : [],
      note: it.note?.trim() || undefined,
    };
  });

  return {
    id: `run-${run.id}`,
    checklist_id: run.checklist_id,
    run_id: run.id,
    title: run.title,
    items,
  };
}

export function checklistTemplateToCardSnapshot(
  checklist: QaChecklist
): QaCardChecklistSnapshot {
  const items: QaCardChecklistItemSnapshot[] = (checklist.items ?? []).map(
    (it) => {
      const opts =
        Array.isArray(it.options) && it.options.length > 0
          ? [...it.options]
          : it.description?.trim()
          ? [it.description.trim()]
          : [];
      return {
        id: it.id,
        title: it.title,
        options: opts,
        checked_options: [],
      };
    }
  );

  return {
    id: `tpl-${checklist.id}-${Date.now().toString(36).slice(-4)}`,
    checklist_id: checklist.id,
    run_id: null,
    title: checklist.title,
    items,
  };
}

export interface QaAutoTemplateInput {
  screenTypes: string[];
  browsers: string[];
  testedSystem: string;
  checklists: QaCardChecklistSnapshot[];
}

export function formatQaAutoBlock(data: QaAutoTemplateInput): string {
  const screenTypes = (data.screenTypes ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
  const browsers = (data.browsers ?? []).map((b) => b.trim()).filter(Boolean);
  const testedSystem = (data.testedSystem ?? "").trim();
  const checklists = data.checklists ?? [];

  if (
    screenTypes.length === 0 &&
    browsers.length === 0 &&
    !testedSystem &&
    checklists.length === 0
  ) {
    return "";
  }

  const lines: string[] = [QA_AUTO_BLOCK_START];

  if (screenTypes.length > 0) {
    lines.push(`Tipo de tela: ${screenTypes.join(", ")}`);
  }
  if (browsers.length > 0) {
    lines.push(`Navegador: ${browsers.join(", ")}`);
  }
  if (testedSystem) {
    lines.push(`Sistema testado: ${testedSystem}`);
  }

  for (const ck of checklists) {
    if (lines.length > 1) lines.push("");
    lines.push(`Checklist: ${ck.title}`);
    for (const item of ck.items) {
      if (item.options && item.options.length > 0) {
        lines.push(item.title);
        const checkedSet = new Set(item.checked_options ?? []);
        item.options.forEach((opt, idx) => {
          lines.push(`${opt} [${checkedSet.has(idx) ? "x" : " "}]`);
        });
      } else {
        const checked = (item.checked_options ?? []).includes(0);
        lines.push(`${item.title} [${checked ? "x" : " "}]`);
      }
      if (item.note?.trim()) {
        lines.push(`Obs: ${item.note.trim()}`);
      }
    }
  }

  lines.push(QA_AUTO_BLOCK_END);
  return lines.join("\n");
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const QA_AUTO_BLOCK_REGEX = new RegExp(
  `\\n*${escapeRegExp(QA_AUTO_BLOCK_START)}[\\s\\S]*?${escapeRegExp(
    QA_AUTO_BLOCK_END
  )}\\n*`,
  "g"
);

export function syncQaAutoBlockIntoDescription(
  currentDescription: string,
  data: QaAutoTemplateInput
): string {
  const block = formatQaAutoBlock(data);
  const base = currentDescription || "";

  if (QA_AUTO_BLOCK_REGEX.test(base)) {
    QA_AUTO_BLOCK_REGEX.lastIndex = 0;
    const stripped = base
      .replace(QA_AUTO_BLOCK_REGEX, "\n\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!block) return stripped;
    return stripped ? `${block}\n\n${stripped}` : block;
  }

  if (!block) return base;
  const trimmed = base.trim();
  return trimmed ? `${block}\n\n${trimmed}` : block;
}

export function parseAzureDevOpsBoardUrl(url: string): {
  organization: string;
  project: string;
  team: string;
  board_name: string;
} | null {
  if (!url?.trim()) return null;
  try {
    const parsed = new URL(url.trim());
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (
      parsed.hostname.toLowerCase() === "dev.azure.com" &&
      parts.length >= 6 &&
      parts[2] === "_boards" &&
      parts[3] === "board" &&
      parts[4] === "t"
    ) {
      return {
        organization: decodeURIComponent(parts[0]),
        project: decodeURIComponent(parts[1]),
        team: decodeURIComponent(parts[5]),
        board_name: decodeURIComponent(parts[6] || "Stories"),
      };
    }
    if (
      parsed.hostname.toLowerCase().endsWith(".visualstudio.com") &&
      parts.length >= 5 &&
      parts[1] === "_boards" &&
      parts[2] === "board" &&
      parts[3] === "t"
    ) {
      return {
        organization: parsed.hostname.split(".")[0],
        project: decodeURIComponent(parts[0]),
        team: decodeURIComponent(parts[4]),
        board_name: decodeURIComponent(parts[5] || "Stories"),
      };
    }
  } catch {
    return null;
  }
  return null;
}
