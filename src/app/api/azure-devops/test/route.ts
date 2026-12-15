import { NextResponse } from "next/server";
import {
  fetchAzureBoardMetadata,
  loadAzureSettingsRow,
  resolveEffectivePat,
} from "@/lib/azure-devops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      organization?: string;
      project?: string;
      team?: string;
      board_name?: string;
      pat_token?: string;
    };

    const existing = await loadAzureSettingsRow();
    const { pat: savedPat } = resolveEffectivePat(existing);
    const pat = body.pat_token?.trim() || savedPat;

    if (!pat) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Informe seu Personal Access Token (PAT) do Azure DevOps antes de testar.",
        },
        { status: 400 }
      );
    }

    const meta = await fetchAzureBoardMetadata(
      {
        organization: body.organization?.trim() || existing.organization,
        project: body.project?.trim() || existing.project,
        team: body.team?.trim() || existing.team,
        board_name: body.board_name?.trim() || existing.board_name,
      },
      pat
    );

    return NextResponse.json({
      ok: true,
      boardName: meta.boardName,
      columns: meta.columns.map((c) => c.name),
      workItemTypes: meta.workItemTypes,
      areaPath: meta.defaultAreaPath,
      iterationPath: meta.defaultIterationPath,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Falha ao conectar no Azure DevOps.",
      },
      { status: 400 }
    );
  }
}
