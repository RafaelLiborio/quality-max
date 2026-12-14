import crypto from "crypto";
import { NextResponse } from "next/server";
import { serverDb } from "@/lib/auth";
import { QA_ATTACHMENTS_BUCKET } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Selecione uma imagem válida." },
        { status: 400 }
      );
    }

    if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
      return NextResponse.json(
        {
          ok: false,
          error: "Formato não permitido. Envie PNG, JPG, WEBP ou GIF.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json(
        { ok: false, error: "A foto de perfil deve ter no máximo 5 MB." },
        { status: 400 }
      );
    }

    const ext =
      file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
        ? "webp"
        : file.type === "image/gif"
        ? "gif"
        : "jpg";

    const storagePath = `avatars/${crypto.randomUUID()}.${ext}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await serverDb.storage
      .from(QA_ATTACHMENTS_BUCKET)
      .upload(storagePath, bytes, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) throw uploadErr;

    const { data: urlData } = serverDb.storage
      .from(QA_ATTACHMENTS_BUCKET)
      .getPublicUrl(storagePath);

    return NextResponse.json({
      ok: true,
      public_url: urlData.publicUrl,
      storage_path: storagePath,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Erro ao enviar foto de perfil.",
      },
      { status: 500 }
    );
  }
}
