import { NextResponse } from "next/server";
import { notifyTeamsForNewCard } from "@/lib/teams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { cardId?: string };
    if (!body.cardId) {
      return NextResponse.json(
        { ok: false, error: "cardId é obrigatório." },
        { status: 400 }
      );
    }

    const res = await notifyTeamsForNewCard(body.cardId);
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao notificar Microsoft Teams.",
      },
      { status: 500 }
    );
  }
}
