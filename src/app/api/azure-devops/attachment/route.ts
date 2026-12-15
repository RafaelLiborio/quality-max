import { NextResponse } from "next/server";
import { loadAzureSettingsRow, resolveEffectivePat } from "@/lib/azure-devops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".log": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".csv": "text/csv",
  ".zip": "application/zip",
};

function inferMimeType(
  upstreamType: string | null,
  fileName: string
): string {
  const cleanUpstream = (upstreamType || "").split(";")[0].trim().toLowerCase();
  if (
    cleanUpstream &&
    cleanUpstream !== "application/octet-stream" &&
    cleanUpstream !== "text/html"
  ) {
    return upstreamType!;
  }
  const dotIdx = fileName.lastIndexOf(".");
  if (dotIdx !== -1) {
    const ext = fileName.slice(dotIdx).toLowerCase();
    if (MIME_BY_EXT[ext]) return MIME_BY_EXT[ext];
  }
  return cleanUpstream || "application/octet-stream";
}

function sanitizeDispositionFilename(name: string): string {
  return (name || "anexo-devops")
    .replace(/[\r\n"\\]/g, "_")
    .replace(/[^\x20-\x7E]/g, "_");
}

function isAllowedAzureAttachmentUrl(
  parsed: URL,
  organization: string
): boolean {
  if (parsed.protocol !== "https:") return false;
  const org = organization.trim().toLowerCase();
  if (!org) return false;

  const host = parsed.hostname.toLowerCase();
  const pathLower = parsed.pathname.toLowerCase();

  const matchesHost =
    (host === "dev.azure.com" && pathLower.startsWith(`/${org}/`)) ||
    host === `${org}.visualstudio.com`;

  if (!matchesHost) return false;
  return /\/_apis\/wit\/attachments\/[0-9a-f-]+$/i.test(parsed.pathname);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawUrl = searchParams.get("url")?.trim() ?? "";
    const download = searchParams.get("download") === "1";

    if (!rawUrl) {
      return NextResponse.json(
        { error: "Parâmetro 'url' é obrigatório." },
        { status: 400 }
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return NextResponse.json(
        { error: "URL do anexo inválida." },
        { status: 400 }
      );
    }

    const config = await loadAzureSettingsRow();
    const { pat } = resolveEffectivePat(config);
    if (!pat) {
      return NextResponse.json(
        { error: "Token PAT do Azure DevOps não configurado." },
        { status: 401 }
      );
    }

    if (!isAllowedAzureAttachmentUrl(parsed, config.organization)) {
      return NextResponse.json(
        { error: "URL de anexo não autorizada para esta organização." },
        { status: 403 }
      );
    }

    const requestedName =
      searchParams.get("name")?.trim() ||
      parsed.searchParams.get("fileName")?.trim() ||
      "anexo-devops";

    const auth = Buffer.from(`:${pat}`).toString("base64");
    const fetchHeaders: Record<string, string> = {
      Authorization: `Basic ${auth}`,
      Accept: "*/*",
    };
    const rangeHeader = request.headers.get("range");
    if (rangeHeader) {
      fetchHeaders.Range = rangeHeader;
    }

    const upstream = await fetch(parsed.toString(), {
      method: "GET",
      headers: fetchHeaders,
      cache: "no-store",
    });

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: `Azure DevOps retornou HTTP ${upstream.status} ao carregar anexo.` },
        { status: upstream.status }
      );
    }

    const resolvedMime = inferMimeType(
      upstream.headers.get("content-type"),
      requestedName
    );
    const safeName = sanitizeDispositionFilename(requestedName);

    const responseHeaders = new Headers();
    responseHeaders.set("Content-Type", resolvedMime);
    responseHeaders.set(
      "Content-Disposition",
      `${download ? "attachment" : "inline"}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(requestedName)}`
    );
    responseHeaders.set("Cache-Control", "private, max-age=86400, immutable");
    responseHeaders.set("X-Content-Type-Options", "nosniff");

    const passHeaders = ["content-length", "content-range", "accept-ranges"];
    for (const h of passHeaders) {
      const val = upstream.headers.get(h);
      if (val) responseHeaders.set(h, val);
    }

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao buscar anexo do Azure DevOps.",
      },
      { status: 500 }
    );
  }
}
