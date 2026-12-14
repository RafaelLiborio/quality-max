import { NextResponse } from "next/server";
import {
  getSessionUserFromRequest,
  hashPassword,
  normalizeAccentColor,
  normalizeThemeMode,
  serverDb,
  toPublicUser,
  verifyPassword,
  type QaUserRow,
} from "@/lib/auth";
import { verifyUserTeamsPassword } from "@/lib/teams-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      full_name?: string;
      job_title?: string;
      avatar_url?: string | null;
      theme_mode?: string;
      accent_color?: string;
      pinned_screens?: string[];
      current_password?: string;
      new_password?: string;
      current_teams_password?: string;
      new_teams_password?: string;
    };

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.full_name !== undefined) {
      const cleanName = body.full_name.trim();
      if (cleanName.length < 2) {
        return NextResponse.json(
          { ok: false, error: "Nome completo inválido." },
          { status: 400 }
        );
      }
      patch.full_name = cleanName;
    }

    if (body.job_title !== undefined) {
      patch.job_title = body.job_title.trim() || "Analista de QA";
    }

    if (body.avatar_url !== undefined) {
      patch.avatar_url =
        typeof body.avatar_url === "string" && body.avatar_url.trim()
          ? body.avatar_url.trim()
          : null;
    }

    if (body.theme_mode !== undefined) {
      patch.theme_mode = normalizeThemeMode(body.theme_mode);
    }

    if (body.accent_color !== undefined) {
      patch.accent_color = normalizeAccentColor(body.accent_color);
    }

    if (body.pinned_screens !== undefined && Array.isArray(body.pinned_screens)) {
      patch.pinned_screens = Array.from(
        new Set(
          body.pinned_screens
            .filter((k): k is string => typeof k === "string" && k.trim().length > 0)
            .map((k) => k.trim())
        )
      );
    }

    if (body.new_password !== undefined && body.new_password.length > 0) {
      if (!body.current_password) {
        return NextResponse.json(
          { ok: false, error: "Informe sua senha atual para alterá-la." },
          { status: 400 }
        );
      }
      if (!verifyPassword(body.current_password, sessionUser.password_hash)) {
        return NextResponse.json(
          { ok: false, error: "Senha atual incorreta." },
          { status: 401 }
        );
      }
      if (body.new_password.length < 6) {
        return NextResponse.json(
          {
            ok: false,
            error: "A nova senha deve ter pelo menos 6 caracteres.",
          },
          { status: 400 }
        );
      }
      patch.password_hash = hashPassword(body.new_password);
    }

    if (
      body.new_teams_password !== undefined &&
      body.new_teams_password.trim().length > 0
    ) {
      const nextTeamsPass = body.new_teams_password.trim();
      if (nextTeamsPass.length < 4) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "A nova senha de segurança do Teams deve ter pelo menos 4 caracteres.",
          },
          { status: 400 }
        );
      }
      const hasAnyTeamsPass =
        Boolean(sessionUser.teams_password_hash) ||
        Boolean(sessionUser.use_legacy_teams_env);
      if (hasAnyTeamsPass) {
        if (!body.current_teams_password) {
          return NextResponse.json(
            {
              ok: false,
              error:
                "Informe a senha atual do botão Teams para alterá-la.",
            },
            { status: 400 }
          );
        }
        if (
          !verifyUserTeamsPassword(sessionUser, body.current_teams_password)
        ) {
          return NextResponse.json(
            { ok: false, error: "Senha atual do botão Teams incorreta." },
            { status: 401 }
          );
        }
      }
      patch.teams_password_hash = hashPassword(nextTeamsPass);
    }

    const { data, error } = await serverDb
      .from("qa_users")
      .update(patch)
      .eq("id", sessionUser.id)
      .select("*")
      .single();

    if (error) throw error;

    return NextResponse.json(
      { ok: true, user: toPublicUser(data as QaUserRow) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Erro ao atualizar perfil.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
