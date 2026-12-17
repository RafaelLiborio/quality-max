import { NextResponse } from "next/server";
import {
  getSessionUserFromRequest,
  serverDb,
  type QaUserRow,
} from "@/lib/auth";
import { sendExpoPushToUsers } from "@/lib/expo-push";
import { QA_ATTACHMENTS_BUCKET } from "@/lib/supabase";
import {
  isQaRoleUser,
  type QaBoardCard,
  type QaBoardCardMessage,
  type QaDeveloper,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const AUDIO_EXT_RE = /\.(webm|m4a|mp4|aac|ogg|opus|mp3|wav)$/i;

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === "object" && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

function norm(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function resolveAudioExtension(mime: string, fileName: string): string {
  const lowerName = fileName.toLowerCase();
  const extMatch = lowerName.match(/\.([a-z0-9]+)$/);
  if (extMatch && AUDIO_EXT_RE.test(lowerName)) {
    return extMatch[1];
  }
  const cleanMime = mime.split(";")[0].trim().toLowerCase();
  if (cleanMime.includes("mp4") || cleanMime.includes("m4a")) return "m4a";
  if (cleanMime.includes("ogg")) return "ogg";
  if (cleanMime.includes("mpeg") || cleanMime.includes("mp3")) return "mp3";
  if (cleanMime.includes("wav")) return "wav";
  if (cleanMime.includes("aac")) return "aac";
  return "webm";
}

async function resolveChatRecipients(
  card: QaBoardCard,
  excludeUserId: string
): Promise<string[]> {
  const [usersRes, devRes] = await Promise.all([
    serverDb
      .from("qa_users")
      .select("id, email, full_name, job_title")
      .eq("active", true)
      .eq("approval_status", "approved"),
    card.developer_id
      ? serverDb
          .from("qa_developers")
          .select("id, user_id, email, name")
          .eq("id", card.developer_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const users = (usersRes.data ?? []) as Array<
    Pick<QaUserRow, "id" | "email" | "full_name" | "job_title">
  >;
  const qaUsers = users.filter((u) => isQaRoleUser(u));
  const dev = (devRes.data ?? null) as Pick<
    QaDeveloper,
    "id" | "user_id" | "email" | "name"
  > | null;

  const recipients = new Set<string>();

  if (dev) {
    for (const u of users) {
      if (
        (dev.user_id && u.id === dev.user_id) ||
        (dev.email && u.email.trim().toLowerCase() === dev.email.trim().toLowerCase()) ||
        (dev.name && norm(u.full_name) === norm(dev.name))
      ) {
        recipients.add(u.id);
      }
    }
  }

  const qaEmail = (card.qa_responsible_email || "").trim().toLowerCase();
  const qaName = norm(card.qa_responsible_name);
  let matchedExplicitQa = false;

  for (const u of qaUsers) {
    if (
      (qaEmail && u.email.trim().toLowerCase() === qaEmail) ||
      (qaName && norm(u.full_name) === qaName)
    ) {
      recipients.add(u.id);
      matchedExplicitQa = true;
    }
  }

  if (!matchedExplicitQa) {
    for (const u of qaUsers) {
      recipients.add(u.id);
    }
  }

  recipients.delete(excludeUserId);
  return Array.from(recipients);
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { id: cardId } = await context.params;
    const { data: card, error: cardErr } = await serverDb
      .from("qa_board_cards")
      .select("id")
      .eq("id", cardId)
      .maybeSingle();

    if (cardErr) throw cardErr;
    if (!card) {
      return NextResponse.json(
        { ok: false, error: "Card não encontrado." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { data: messages, error: msgErr } = await serverDb
      .from("qa_board_card_messages")
      .select("*")
      .eq("card_id", cardId)
      .order("created_at", { ascending: true })
      .limit(200);

    if (msgErr) throw msgErr;

    return NextResponse.json(
      { ok: true, messages: (messages ?? []) as QaBoardCardMessage[] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: extractErrorMessage(err, "Erro ao carregar mensagens do chat."),
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { id: cardId } = await context.params;
    const { data: cardData, error: cardErr } = await serverDb
      .from("qa_board_cards")
      .select("*")
      .eq("id", cardId)
      .maybeSingle();

    if (cardErr) throw cardErr;
    const card = cardData as QaBoardCard | null;
    if (!card) {
      return NextResponse.json(
        { ok: false, error: "Card não encontrado." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    let insertedRow: QaBoardCardMessage;
    let notifyTitle = `Nova mensagem em #${card.code}`;
    let notifyBody = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const audioFile = formData.get("audio");
      const rawDuration = formData.get("duration_seconds");
      const rawCaption = formData.get("body");

      if (!(audioFile instanceof Blob) || audioFile.size <= 0) {
        return NextResponse.json(
          { ok: false, error: "Arquivo de áudio é obrigatório." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (audioFile.size > MAX_AUDIO_BYTES) {
        return NextResponse.json(
          { ok: false, error: "Áudio excede o limite de 15 MB." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const rawMime = (audioFile.type || "").split(";")[0].trim().toLowerCase();
      const fileName =
        "name" in audioFile && typeof audioFile.name === "string" && audioFile.name
          ? audioFile.name
          : "audio.m4a";
      const validAudio =
        rawMime.startsWith("audio/") ||
        rawMime === "video/mp4" ||
        rawMime === "video/webm" ||
        rawMime === "application/mp4" ||
        ((rawMime === "" || rawMime === "application/octet-stream") &&
          AUDIO_EXT_RE.test(fileName));

      if (!validAudio) {
        return NextResponse.json(
          { ok: false, error: "Formato de áudio não suportado." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const ext = resolveAudioExtension(rawMime, fileName);
      const storageMime =
        rawMime && rawMime !== "application/octet-stream"
          ? rawMime
          : ext === "m4a"
            ? "audio/mp4"
            : ext === "ogg"
              ? "audio/ogg"
              : ext === "mp3"
                ? "audio/mpeg"
                : ext === "wav"
                  ? "audio/wav"
                  : "audio/webm";

      const storagePath = `board-chat/${cardId}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.${ext}`;
      const buffer = Buffer.from(await audioFile.arrayBuffer());

      const { error: uploadErr } = await serverDb.storage
        .from(QA_ATTACHMENTS_BUCKET)
        .upload(storagePath, buffer, {
          contentType: storageMime,
          upsert: false,
        });

      if (uploadErr) throw uploadErr;

      const { data: urlData } = serverDb.storage
        .from(QA_ATTACHMENTS_BUCKET)
        .getPublicUrl(storagePath);

      const durationSec =
        rawDuration && !Number.isNaN(Number(rawDuration))
          ? Math.max(1, Math.min(3600, Math.round(Number(rawDuration))))
          : null;
      const caption =
        typeof rawCaption === "string" ? rawCaption.trim().slice(0, 1000) : "";

      const { data: msgData, error: insErr } = await serverDb
        .from("qa_board_card_messages")
        .insert({
          card_id: cardId,
          sender_user_id: sessionUser.id,
          sender_name: sessionUser.full_name,
          sender_email: sessionUser.email,
          sender_job_title: sessionUser.job_title || "QA",
          sender_avatar_url: sessionUser.avatar_url,
          message_type: "audio",
          body: caption,
          audio_url: urlData.publicUrl,
          audio_storage_path: storagePath,
          audio_mime_type: storageMime,
          audio_duration_seconds: durationSec,
        })
        .select("*")
        .single();

      if (insErr) throw insErr;
      insertedRow = msgData as QaBoardCardMessage;
      notifyTitle = `Novo áudio em #${card.code}`;
      notifyBody = `${sessionUser.full_name} enviou uma mensagem de voz`;
    } else {
      const payload = (await req.json().catch(() => ({}))) as { body?: string };
      const textBody = (payload.body || "").trim().slice(0, 4000);
      if (!textBody) {
        return NextResponse.json(
          { ok: false, error: "Digite uma mensagem antes de enviar." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const { data: msgData, error: insErr } = await serverDb
        .from("qa_board_card_messages")
        .insert({
          card_id: cardId,
          sender_user_id: sessionUser.id,
          sender_name: sessionUser.full_name,
          sender_email: sessionUser.email,
          sender_job_title: sessionUser.job_title || "QA",
          sender_avatar_url: sessionUser.avatar_url,
          message_type: "text",
          body: textBody,
        })
        .select("*")
        .single();

      if (insErr) throw insErr;
      insertedRow = msgData as QaBoardCardMessage;
      notifyBody = `${sessionUser.full_name}: ${textBody.slice(0, 140)}`;
    }

    try {
      const recipients = await resolveChatRecipients(card, sessionUser.id);
      if (recipients.length > 0) {
        await serverDb.from("qa_notifications").insert(
          recipients.map((uid) => ({
            user_id: uid,
            card_id: card.id,
            card_code: card.code,
            card_title: card.title,
            work_item_type: card.work_item_type,
            screen_name: card.screen_name,
            module_name: card.module_name,
            reason: "card_chat",
            title: notifyTitle,
            message: notifyBody,
            actor_name: sessionUser.full_name,
            actor_user_id: sessionUser.id,
          }))
        );
        await sendExpoPushToUsers(recipients, {
          title: notifyTitle,
          body: `${card.title} — ${notifyBody}`,
          data: { card_id: card.id, card_code: card.code },
        }).catch(() => {});
      }
    } catch {
      // Best-effort notification: never fail message persistence if notification dispatch errors
    }

    return NextResponse.json(
      { ok: true, message: insertedRow },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: extractErrorMessage(err, "Erro ao enviar mensagem no chat."),
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { id: cardId } = await context.params;
    const { searchParams } = new URL(req.url);
    const messageId = (searchParams.get("messageId") || "").trim();

    if (!messageId) {
      return NextResponse.json(
        { ok: false, error: "messageId é obrigatório." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { data: msgData, error: findErr } = await serverDb
      .from("qa_board_card_messages")
      .select("*")
      .eq("id", messageId)
      .eq("card_id", cardId)
      .maybeSingle();

    if (findErr) throw findErr;
    const msg = msgData as QaBoardCardMessage | null;
    if (!msg) {
      return NextResponse.json(
        { ok: false, error: "Mensagem não encontrada." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (msg.sender_user_id !== sessionUser.id && !sessionUser.is_admin) {
      return NextResponse.json(
        { ok: false, error: "Sem permissão para excluir esta mensagem." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (msg.audio_storage_path) {
      await serverDb.storage
        .from(QA_ATTACHMENTS_BUCKET)
        .remove([msg.audio_storage_path])
        .catch(() => {});
    }

    const { error: delErr } = await serverDb
      .from("qa_board_card_messages")
      .delete()
      .eq("id", messageId)
      .eq("card_id", cardId);

    if (delErr) throw delErr;

    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: extractErrorMessage(err, "Erro ao excluir mensagem."),
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
