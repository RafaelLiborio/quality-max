const RICH_HTML_TAG_REGEX =
  /<(?:p|div|br|span|strong|b|em|i|u|s|strike|mark|h[1-4]|ul|ol|li|blockquote|pre|code|hr|a|img|font)\b/i;

const IMG_MARKDOWN_REGEX = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
const IMG_HTML_SRC_REGEX = /<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;

const ALLOWED_TAGS = new Set([
  "p",
  "div",
  "br",
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "mark",
  "h1",
  "h2",
  "h3",
  "h4",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "code",
  "hr",
  "a",
  "img",
  "font",
]);

const VOID_TAGS = new Set(["br", "hr", "img"]);

const ALLOWED_STYLE_PROPS = new Set([
  "color",
  "background-color",
  "font-size",
  "text-align",
  "max-width",
  "border-radius",
  "font-weight",
  "font-style",
  "text-decoration",
]);

export function isRichHtml(raw?: string | null): boolean {
  if (!raw) return false;
  return RICH_HTML_TAG_REGEX.test(raw);
}

export function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function decodeBasicHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function sanitizeInlineStyle(styleRaw: string): string {
  const safeDecl: string[] = [];
  for (const part of styleRaw.split(";")) {
    const colon = part.indexOf(":");
    if (colon <= 0) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    if (!ALLOWED_STYLE_PROPS.has(prop)) continue;
    if (!val || /url\s*\(|expression\s*\(|javascript:/i.test(val)) continue;
    safeDecl.push(`${prop}: ${val}`);
  }
  return safeDecl.join("; ");
}

function sanitizeHref(raw: string): string {
  const trimmed = decodeBasicHtmlEntities(raw).trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("#")
  ) {
    return trimmed;
  }
  return "";
}

function sanitizeImgSrc(raw: string): string {
  const trimmed = decodeBasicHtmlEntities(raw).trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/api/") ||
    trimmed.startsWith("data:image/")
  ) {
    return trimmed;
  }
  return "";
}

/**
 * Sanitiza HTML rico estilo Word garantindo segurança contra XSS tanto no cliente quanto no servidor.
 */
export function sanitizeRichHtml(html?: string | null): string {
  if (!html) return "";

  let cleaned = html
    // Remove blocos perigosos completos
    .replace(/<(script|style|iframe|object|embed|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed)[^>]*\/?>/gi, "");

  // Preserva comentários delimitadores do bloco QA se existirem; remove demais comentários HTML
  cleaned = cleaned.replace(
    /<!--(?!QA_AUTO_START|QA_AUTO_END)[\s\S]*?-->/g,
    ""
  );

  // Converte <font color="..." size="..."> legado do execCommand em <span>
  cleaned = cleaned.replace(/<font\b([^>]*)>/gi, (_, attrs: string) => {
    const colorMatch = attrs.match(/\bcolor\s*=\s*["']([^"']+)["']/i);
    const styles: string[] = [];
    if (colorMatch?.[1] && !/javascript:/i.test(colorMatch[1])) {
      styles.push(`color: ${colorMatch[1].trim()}`);
    }
    return styles.length > 0 ? `<span style="${escapeHtmlText(styles.join("; "))}">` : "<span>";
  });
  cleaned = cleaned.replace(/<\/font>/gi, "</span>");

  cleaned = cleaned.replace(/<\/?([a-z0-9-]+)([^>]*)>/gi, (full, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";

    if (full.startsWith("</")) {
      return VOID_TAGS.has(tag) ? "" : `</${tag}>`;
    }

    const attrsOut: string[] = [];
    const dataBlockMatch = rawAttrs.match(/\bdata-qa-auto-block\s*=\s*["'](true|1)["']/i);
    if (dataBlockMatch && tag === "div") {
      attrsOut.push('data-qa-auto-block="true"');
    }

    const styleMatch = rawAttrs.match(/\bstyle\s*=\s*["']([^"']*)["']/i);
    if (styleMatch?.[1]) {
      const safeStyle = sanitizeInlineStyle(decodeBasicHtmlEntities(styleMatch[1]));
      if (safeStyle) {
        attrsOut.push(`style="${escapeHtmlText(safeStyle)}"`);
      }
    }

    if (tag === "a") {
      const hrefMatch = rawAttrs.match(/\bhref\s*=\s*["']([^"']*)["']/i);
      const safeHref = hrefMatch?.[1] ? sanitizeHref(hrefMatch[1]) : "";
      if (safeHref) {
        attrsOut.push(`href="${escapeHtmlText(safeHref)}"`);
        attrsOut.push('target="_blank"');
        attrsOut.push('rel="noopener noreferrer"');
      }
    }

    if (tag === "img") {
      const srcMatch = rawAttrs.match(/\bsrc\s*=\s*["']([^"']*)["']/i);
      const safeSrc = srcMatch?.[1] ? sanitizeImgSrc(srcMatch[1]) : "";
      if (!safeSrc) return "";
      attrsOut.push(`src="${escapeHtmlText(safeSrc)}"`);
      const altMatch = rawAttrs.match(/\balt\s*=\s*["']([^"']*)["']/i);
      const altVal = altMatch?.[1] ? decodeBasicHtmlEntities(altMatch[1]) : "Print QA";
      attrsOut.push(`alt="${escapeHtmlText(altVal)}"`);
      const hasStyle = attrsOut.some((a) => a.startsWith("style="));
      if (!hasStyle) {
        attrsOut.push('style="max-width: 100%; border-radius: 8px;"');
      }
      return `<img ${attrsOut.join(" ")} />`;
    }

    const attrStr = attrsOut.length > 0 ? ` ${attrsOut.join(" ")}` : "";
    if (VOID_TAGS.has(tag)) {
      return `<${tag}${attrStr} />`;
    }
    return `<${tag}${attrStr}>`;
  });

  return cleaned.trim();
}

/**
 * Converte Markdown/texto legado (com ![alt](url) e bloco QA) ou HTML já rico
 * em HTML seguro pronto para edição estilo Word.
 */
export function markdownToEditorHtml(raw?: string | null): string {
  if (!raw?.trim()) return "";
  if (isRichHtml(raw)) {
    return sanitizeRichHtml(raw);
  }

  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const parts: string[] = [];
  let insideQaBlock = false;
  let qaLines: string[] = [];

  const flushQaLines = () => {
    if (qaLines.length === 0) return;
    const inner = qaLines
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return "<br />";
        if (
          trimmed.startsWith("Tipo de tela:") ||
          trimmed.startsWith("Navegador:") ||
          trimmed.startsWith("Sistema testado:") ||
          trimmed.startsWith("Checklist:")
        ) {
          const idx = trimmed.indexOf(":");
          return `<div><strong>${escapeHtmlText(
            trimmed.slice(0, idx + 1)
          )}</strong>${escapeHtmlText(trimmed.slice(idx + 1))}</div>`;
        }
        return `<div>${escapeHtmlText(line)}</div>`;
      })
      .join("");
    parts.push(
      `<!--QA_AUTO_START--><div data-qa-auto-block="true" style="background-color: rgba(76, 56, 171, 0.05); border-radius: 8px;"><div><strong>--- Dados do Teste &amp; Checklist QA ---</strong></div>${inner}<div><strong>--- Fim Dados QA ---</strong></div></div><!--QA_AUTO_END-->`
    );
    qaLines = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "--- Dados do Teste & Checklist QA ---") {
      insideQaBlock = true;
      qaLines = [];
      continue;
    }
    if (trimmed === "--- Fim Dados QA ---") {
      insideQaBlock = false;
      flushQaLines();
      continue;
    }
    if (insideQaBlock) {
      qaLines.push(line);
      continue;
    }

    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (imgMatch) {
      const alt = escapeHtmlText(imgMatch[1] || "Print QA");
      const url = escapeHtmlText(imgMatch[2]);
      parts.push(
        `<p><img src="${url}" alt="${alt}" style="max-width: 100%; border-radius: 8px;" /></p>`
      );
      continue;
    }

    if (!trimmed) {
      parts.push("<p><br /></p>");
      continue;
    }

    parts.push(`<p>${escapeHtmlText(line)}</p>`);
  }

  if (insideQaBlock) {
    flushQaLines();
  }

  return parts.join("");
}

/**
 * Extrai todas as URLs de imagens (tanto de Markdown ![alt](url) quanto de <img src="url">), deduplicadas na ordem.
 */
export function extractAllImageUrls(raw?: string | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const urls: string[] = [];

  const mdRegex = new RegExp(IMG_MARKDOWN_REGEX.source, "g");
  let m: RegExpExecArray | null;
  while ((m = mdRegex.exec(raw)) !== null) {
    const url = m[2]?.trim();
    if (url && !seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }

  const htmlRegex = new RegExp(IMG_HTML_SRC_REGEX.source, "gi");
  while ((m = htmlRegex.exec(raw)) !== null) {
    const url = decodeBasicHtmlEntities(m[1] || "").trim();
    if (url && !seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }

  return urls;
}

/**
 * Remove imagens e tags HTML para gerar previews limpos em cards, histórico, busca e detector de telas.
 */
export function richTextToPlainText(raw?: string | null): string {
  if (!raw) return "";
  let text = raw
    .replace(/<!--QA_AUTO_START-->|<!--QA_AUTO_END-->/g, "")
    .replace(IMG_MARKDOWN_REGEX, "")
    .replace(/<img\b[^>]*>/gi, "");

  if (isRichHtml(text)) {
    text = text
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|tr|h[1-6]|blockquote|pre)>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<hr\s*\/?>/gi, "\n---\n")
      .replace(/<[^>]+>/g, "");
    text = decodeBasicHtmlEntities(text);
  }

  return text
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
