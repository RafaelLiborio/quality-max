import { NextResponse } from "next/server";
import {
  fetchAzureProjectMembers,
  loadAzureSettingsRow,
  resolveEffectivePat,
} from "@/lib/azure-devops";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const config = await loadAzureSettingsRow();
    const { pat } = resolveEffectivePat(config);
    if (!pat) {
      return NextResponse.json({ ok: true, members: [] });
    }
    const members = await fetchAzureProjectMembers(config, pat);
    return NextResponse.json({ ok: true, members });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        members: [],
        error:
          err instanceof Error
            ? err.message
            : "Erro ao consultar membros do Azure DevOps.",
      },
      { status: 500 }
    );
  }
}
