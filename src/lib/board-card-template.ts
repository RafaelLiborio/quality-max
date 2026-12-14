import {
  escapeHtmlText,
  isRichHtml,
  markdownToEditorHtml,
} from "./rich-text";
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

interface CheckedChecklistItem {
  title: string;
  options: string[];
  hasOptions: boolean;
  note?: string;
}

interface CheckedChecklistGroup {
  title: string;
  items: CheckedChecklistItem[];
}

function extractCheckedChecklists(
  checklists: QaCardChecklistSnapshot[]
): CheckedChecklistGroup[] {
  const result: CheckedChecklistGroup[] = [];
  for (const ck of checklists) {
    const items: CheckedChecklistItem[] = [];
    for (const item of ck.items) {
      if (item.options && item.options.length > 0) {
        const checkedSet = new Set(item.checked_options ?? []);
        const selectedOptions = item.options.filter((_, idx) =>
          checkedSet.has(idx)
        );
        if (selectedOptions.length > 0) {
          items.push({
            title: item.title,
            options: selectedOptions,
            hasOptions: true,
            note: item.note?.trim() || undefined,
          });
        }
      } else if ((item.checked_options ?? []).includes(0)) {
        items.push({
          title: item.title,
          options: [],
          hasOptions: false,
          note: item.note?.trim() || undefined,
        });
      }
    }
    if (items.length > 0) {
      result.push({ title: ck.title, items });
    }
  }
  return result;
}

export function formatQaAutoBlock(data: QaAutoTemplateInput): string {
  const screenTypes = (data.screenTypes ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
  const browsers = (data.browsers ?? []).map((b) => b.trim()).filter(Boolean);
  const testedSystem = (data.testedSystem ?? "").trim();
  const checkedChecklists = extractCheckedChecklists(data.checklists ?? []);

  if (
    screenTypes.length === 0 &&
    browsers.length === 0 &&
    !testedSystem &&
    checkedChecklists.length === 0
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

  for (const ck of checkedChecklists) {
    if (lines.length > 1) lines.push("");
    lines.push(`Checklist: ${ck.title}`);
    for (const item of ck.items) {
      if (item.hasOptions) {
        lines.push(item.title);
        for (const opt of item.options) {
          lines.push(`[x] ${opt}`);
        }
      } else {
        lines.push(`[x] ${item.title}`);
      }
      if (item.note) {
        lines.push(`Obs: ${item.note}`);
      }
    }
  }

  lines.push(QA_AUTO_BLOCK_END);
  return lines.join("\n");
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const QA_AUTO_BLOCK_REGEX = new RegExp(
  `\\n*${escapeRegExp(QA_AUTO_BLOCK_START)}[\\s\\S]*?${escapeRegExp(
    QA_AUTO_BLOCK_END
  )}\\n*`,
  "g"
);

const QA_AUTO_HTML_COMMENT_REGEX =
  /<!--QA_AUTO_START-->[\s\S]*?<!--QA_AUTO_END-->/g;

export function formatQaAutoBlockHtml(data: QaAutoTemplateInput): string {
  const screenTypes = (data.screenTypes ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
  const browsers = (data.browsers ?? []).map((b) => b.trim()).filter(Boolean);
  const testedSystem = (data.testedSystem ?? "").trim();
  const checkedChecklists = extractCheckedChecklists(data.checklists ?? []);

  if (
    screenTypes.length === 0 &&
    browsers.length === 0 &&
    !testedSystem &&
    checkedChecklists.length === 0
  ) {
    return "";
  }

  const rows: string[] = [
    `<div><strong>${escapeHtmlText(QA_AUTO_BLOCK_START)}</strong></div>`,
  ];

  if (screenTypes.length > 0) {
    rows.push(
      `<div><strong>Tipo de tela:</strong> ${escapeHtmlText(
        screenTypes.join(", ")
      )}</div>`
    );
  }
  if (browsers.length > 0) {
    rows.push(
      `<div><strong>Navegador:</strong> ${escapeHtmlText(
        browsers.join(", ")
      )}</div>`
    );
  }
  if (testedSystem) {
    rows.push(
      `<div><strong>Sistema testado:</strong> ${escapeHtmlText(
        testedSystem
      )}</div>`
    );
  }

  for (const ck of checkedChecklists) {
    if (rows.length > 1) rows.push("<div><br /></div>");
    rows.push(
      `<div><strong>Checklist:</strong> ${escapeHtmlText(ck.title)}</div>`
    );
    for (const item of ck.items) {
      if (item.hasOptions) {
        rows.push(`<div>${escapeHtmlText(item.title)}</div>`);
        for (const opt of item.options) {
          rows.push(
            `<div><strong>[x]</strong> ${escapeHtmlText(opt)}</div>`
          );
        }
      } else {
        rows.push(
          `<div><strong>[x]</strong> ${escapeHtmlText(item.title)}</div>`
        );
      }
      if (item.note) {
        rows.push(
          `<div><em>Obs: ${escapeHtmlText(item.note)}</em></div>`
        );
      }
    }
  }

  rows.push(
    `<div><strong>${escapeHtmlText(QA_AUTO_BLOCK_END)}</strong></div>`
  );

  return `<!--QA_AUTO_START--><div data-qa-auto-block="true" style="background-color: rgba(76, 56, 171, 0.05); border-radius: 8px;">${rows.join(
    ""
  )}</div><!--QA_AUTO_END-->`;
}

function stripLegacyQaHtmlContainer(html: string): string {
  // Remove bloco <div data-qa-auto-block="true"> sem comentários ou marcadores de texto em parágrafos/divs
  return html
    .replace(QA_AUTO_HTML_COMMENT_REGEX, "")
    .replace(
      /<div[^>]*data-qa-auto-block\s*=\s*["'](?:true|1)["'][^>]*>[\s\S]*?--- Fim Dados QA ---<\/strong><\/div><\/div>/gi,
      ""
    )
    .replace(
      /(?:<[^>]+>)*\s*--- Dados do Teste &amp; Checklist QA ---[\s\S]*?--- Fim Dados QA ---\s*(?:<\/[^>]+>)*/gi,
      ""
    )
    .trim();
}

export function syncQaAutoBlockIntoDescription(
  currentDescription: string,
  data: QaAutoTemplateInput
): string {
  const base = currentDescription || "";

  if (isRichHtml(base)) {
    const htmlBlock = formatQaAutoBlockHtml(data);
    const cleanBody = stripLegacyQaHtmlContainer(base);
    if (!htmlBlock) return cleanBody;
    return cleanBody ? `${htmlBlock}<p><br /></p>${cleanBody}` : `${htmlBlock}<p><br /></p>`;
  }

  const block = formatQaAutoBlock(data);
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
  // Se houver conteúdo ou se já estamos iniciando, mantém Markdown compatível; o editor converte suavemente para HTML
  if (!trimmed) return formatQaAutoBlockHtml(data) || block;
  const existingAsHtml = markdownToEditorHtml(trimmed);
  const htmlBlock = formatQaAutoBlockHtml(data);
  return htmlBlock ? `${htmlBlock}<p><br /></p>${existingAsHtml}` : existingAsHtml;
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
