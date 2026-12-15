import { NextResponse } from "next/server";
import { syncAzureDevOpsBoard } from "@/lib/azure-devops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      pushLocalPending?: boolean;
    };

    const result = await syncAzureDevOpsBoard({
      pushLocalPending: Boolean(body.pushLocalPending),
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao sincronizar com o Azure DevOps.",
      },
      { status: 500 }
    );
  }
}
