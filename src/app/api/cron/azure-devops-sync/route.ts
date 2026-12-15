import { NextResponse } from "next/server";
import {
  loadAzureSettingsRow,
  resolveEffectivePat,
  syncAzureDevOpsBoard,
} from "@/lib/azure-devops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const slot = new URL(req.url).searchParams.get("slot") || "manual";

  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { ok: false, slot, error: "Unauthorized cron request." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  try {
    const config = await loadAzureSettingsRow({ bypassCache: true });
    const { pat } = resolveEffectivePat(config);

    if (!config.enabled || !pat) {
      return NextResponse.json(
        {
          ok: true,
          skipped: true,
          reason: !config.enabled ? "disabled" : "no_token",
          slot,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const result = await syncAzureDevOpsBoard({ pushLocalPending: false });
    return NextResponse.json(
      {
        ok: true,
        slot,
        syncedAt: new Date().toISOString(),
        ...result,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        slot,
        error:
          err instanceof Error
            ? err.message
            : "Erro na sincronização automática com o Azure DevOps.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
