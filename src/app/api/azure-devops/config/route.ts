import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  invalidateAzureSettingsCache,
  loadAzureSettingsRow,
  toPublicAzureSettings,
} from "@/lib/azure-devops";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const row = await loadAzureSettingsRow();
    return NextResponse.json(toPublicAzureSettings(row));
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao carregar configurações do Azure DevOps.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      enabled?: boolean;
      organization?: string;
      project?: string;
      team?: string;
      board_name?: string;
      default_work_item_type?: string;
      bug_work_item_type?: string;
      pat_token?: string;
      clear_pat?: boolean;
      auto_push_new_cards?: boolean;
    };

    const existing = await loadAzureSettingsRow({ bypassCache: true });
    const now = new Date().toISOString();

    const trimmedPat = body.pat_token?.trim() || "";
    if (!body.clear_pat && trimmedPat.length > 0 && trimmedPat.length < 20) {
      return NextResponse.json(
        {
          error:
            "O token PAT do Azure DevOps informado parece inválido ou curto demais. Verifique se o navegador não preencheu sua senha de login por engano e cole o PAT completo do Azure DevOps.",
        },
        { status: 400 }
      );
    }

    const nextPat = body.clear_pat
      ? ""
      : trimmedPat.length > 0
      ? trimmedPat
      : existing.pat_token;

    const { data, error } = await supabase
      .from("qa_azure_devops_settings")
      .update({
        enabled: body.enabled ?? existing.enabled,
        organization: (body.organization ?? existing.organization).trim(),
        project: (body.project ?? existing.project).trim(),
        team: (body.team ?? existing.team).trim(),
        board_name: (body.board_name ?? existing.board_name).trim(),
        default_work_item_type: (
          body.default_work_item_type ?? existing.default_work_item_type
        ).trim(),
        bug_work_item_type: (
          body.bug_work_item_type ?? existing.bug_work_item_type
        ).trim(),
        pat_token: nextPat,
        auto_push_new_cards:
          body.auto_push_new_cards ?? existing.auto_push_new_cards,
        updated_at: now,
      })
      .eq("id", "default")
      .select("*")
      .single();

    if (error) throw error;

    invalidateAzureSettingsCache();

    return NextResponse.json(
      toPublicAzureSettings(data as typeof existing)
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao salvar configurações do Azure DevOps.",
      },
      { status: 500 }
    );
  }
}
