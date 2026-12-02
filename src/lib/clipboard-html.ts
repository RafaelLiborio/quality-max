export type RichClipboardSegment =
  | { type: "text"; value: string }
  | { type: "image"; file: File; alt?: string };

const DATA_IMAGE_SRC_HTML_REGEX =
  /<img\b[^>]*\bsrc\s*=\s*["']\s*data:image\/(?:png|jpe?g|webp|gif)\s*;base64,/i;

const DATA_IMAGE_URL_REGEX =
  /^data:(image\/(?:png|jpe?g|webp|gif));base64,([\s\S]+)$/i;

const SKIPPED_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "META",
  "LINK",
  "NOSCRIPT",
  "HEAD",
  "TITLE",
]);

const BLOCK_TAGS = new Set([
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
  "SECTION",
  "ARTICLE",
  "HEADER",
  "FOOTER",
  "ASIDE",
  "MAIN",
  "PRE",
  "FIGURE",
  "FIGCAPTION",
  "ADDRESS",
]);

/**
 * Detecta de forma síncrona se o HTML da área de transferência contém
 * ao menos uma imagem `data:image/...;base64,...` embutida.
 */
export function hasInlineDataImageHtml(html: string): boolean {
  if (!html) return false;
  return DATA_IMAGE_SRC_HTML_REGEX.test(html);
}

/**
 * Converte uma data URL base64 (`png`, `jpg`/`jpeg`, `webp`, `gif`) em `File`.
 */
export function dataUrlToImageFile(dataUrl: string, index: number): File | null {
  const match = dataUrl.trim().match(DATA_IMAGE_URL_REGEX);
  if (!match) return null;

  const rawMime = match[1].toLowerCase();
  const mime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const ext =
    mime === "image/jpeg"
      ? "jpg"
      : mime.split("/")[1] || "png";
  const b64 = match[2].replace(/\s+/g, "");
  if (!b64) return null;

  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], `print-${Date.now()}-${index + 1}.${ext}`, {
      type: mime,
    });
  } catch {
    return null;
  }
}

function isPreformattedElement(el: HTMLElement): boolean {
  if (el.tagName === "PRE" || el.tagName === "CODE") return true;
  const ws = el.style?.whiteSpace?.toLowerCase() ?? "";
  return ws === "pre" || ws === "pre-wrap" || ws === "break-spaces";
}

function normalizeTextSegment(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "");
}

/**
 * Percorre o DOM do HTML colado na ordem exata, extraindo blocos de texto
 * (preservando parágrafos, títulos, listas, `<br>`, `<hr>` e tabs/recuos)
 * intercalados com as imagens `data:image/...` convertidas em `File`.
 */
export function extractRichClipboardSegments(
  html: string
): RichClipboardSegment[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const segments: RichClipboardSegment[] = [];

  let textBuffer = "";
  let imageCounter = 0;

  const appendText = (chunk: string) => {
    if (!chunk) return;
    textBuffer += chunk;
  };

  const ensureNewline = () => {
    if (textBuffer.length > 0 && !textBuffer.endsWith("\n")) {
      textBuffer += "\n";
    }
  };

  const ensureBlankLine = () => {
    if (textBuffer.length === 0) return;
    if (!textBuffer.endsWith("\n")) {
      textBuffer += "\n\n";
    } else if (!textBuffer.endsWith("\n\n")) {
      textBuffer += "\n";
    }
  };

  const flushText = () => {
    if (!textBuffer) return;
    const normalized = normalizeTextSegment(textBuffer);
    textBuffer = "";
    if (!normalized) return;

    const prev = segments[segments.length - 1];
    if (prev && prev.type === "text") {
      prev.value = `${prev.value}\n\n${normalized}`;
    } else {
      segments.push({ type: "text", value: normalized });
    }
  };

  const listStack: Array<{ type: "ul" | "ol"; index: number }> = [];

  const walk = (node: Node, inPre: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.textContent ?? "";
      if (!raw) return;
      if (inPre) {
        appendText(raw.replace(/\r\n?/g, "\n"));
        return;
      }
      // Ignora quebras puras de formatação do HTML entre tags quando não há conteúdo
      if (/^\s*[\r\n]\s*$/.test(raw)) {
        return;
      }
      // Preserva tabs e espaços iniciais úteis, normalizando apenas quebras de linha HTML cruas
      const cleaned = raw.replace(/\r\n?/g, "\n").replace(/\n[ \t]*/g, " ");
      appendText(cleaned);
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName;

    if (SKIPPED_TAGS.has(tag)) return;

    if (tag === "BR") {
      appendText("\n");
      return;
    }

    if (tag === "HR") {
      ensureBlankLine();
      appendText("---");
      ensureBlankLine();
      return;
    }

    if (tag === "IMG") {
      const src = el.getAttribute("src") ?? "";
      const file = dataUrlToImageFile(src, imageCounter);
      if (file) {
        imageCounter += 1;
        flushText();
        const alt = el.getAttribute("alt")?.trim() || undefined;
        segments.push({ type: "image", file, alt });
      }
      return;
    }

    const nextPre = inPre || isPreformattedElement(el);

    if (tag === "UL" || tag === "OL") {
      if (listStack.length === 0) {
        ensureBlankLine();
      } else {
        ensureNewline();
      }
      listStack.push({ type: tag === "OL" ? "ol" : "ul", index: 0 });
      Array.from(el.childNodes).forEach((child) => walk(child, nextPre));
      listStack.pop();
      if (listStack.length === 0) {
        ensureBlankLine();
      } else {
        ensureNewline();
      }
      return;
    }

    if (tag === "LI") {
      ensureNewline();
      const depth = listStack.length;
      const currentList = listStack[depth - 1];
      const indent = depth > 1 ? "\t".repeat(depth - 1) : "";
      if (currentList) {
        currentList.index += 1;
        const prefix =
          currentList.type === "ol" ? `${currentList.index}. ` : "- ";
        appendText(`${indent}${prefix}`);
      } else {
        appendText("- ");
      }
      Array.from(el.childNodes).forEach((child) => walk(child, nextPre));
      ensureNewline();
      return;
    }

    if (tag === "TR") {
      ensureNewline();
      const cells = Array.from(el.children).filter(
        (c) => c.tagName === "TD" || c.tagName === "TH"
      );
      if (cells.length > 0) {
        cells.forEach((cell, idx) => {
          if (idx > 0) appendText("\t");
          Array.from(cell.childNodes).forEach((child) => walk(child, nextPre));
        });
      } else {
        Array.from(el.childNodes).forEach((child) => walk(child, nextPre));
      }
      ensureNewline();
      return;
    }

    if (tag === "TD" || tag === "TH") {
      Array.from(el.childNodes).forEach((child) => walk(child, nextPre));
      return;
    }

    const isBlock = BLOCK_TAGS.has(tag);
    if (isBlock) {
      ensureNewline();
    }

    Array.from(el.childNodes).forEach((child) => walk(child, nextPre));

    if (isBlock) {
      ensureNewline();
    }
  };

  Array.from(doc.body.childNodes).forEach((child) => walk(child, false));
  flushText();

  return segments;
}
