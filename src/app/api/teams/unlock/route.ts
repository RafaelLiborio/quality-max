import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import {
  loadTeamsSettingsRowForUser,
  toPublicTeamsSettings,
} from "@/lib/teams";
import {
  buildTeamsSessionCookieHeader,
  checkUnlockRateLimit,
  clearFailedUnlockAttempts,
  createTeamsAdminSessionToken,
  recordFailedUnlockAttempt,
  verifyUserTeamsPassword,
} from "@/lib/teams-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Faça login para acessar sua integração Teams." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rate = checkUnlockRateLimit(req);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Muitas tentativas incorretas. Aguarde ${Math.ceil(
            rate.retryAfterSec / 60
          )} minuto(s) para tentar novamente.`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.retryAfterSec),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      password?: unknown;
    };
    const password = typeof body.password === "string" ? body.password : "";

    if (!verifyUserTeamsPassword(sessionUser, password)) {
      const attempt = recordFailedUnlockAttempt(req);
      const status = attempt.locked ? 429 : 401;
      return NextResponse.json(
        {
          ok: false,
          error: attempt.locked
            ? "Muitas tentativas incorretas. Acesso bloqueado temporariamente."
            : "Senha incorreta.",
        },
        {
          status,
          headers: {
            ...(attempt.locked
              ? { "Retry-After": String(attempt.retryAfterSec) }
              : {}),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    clearFailedUnlockAttempts(req);
    const token = createTeamsAdminSessionToken(sessionUser.id);
    if (!token) {
      return NextResponse.json(
        {
          ok: false,
          error: "Configuração de segurança do servidor ausente (SESSION_SECRET).",
        },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    const row = await loadTeamsSettingsRowForUser(sessionUser);
    const config = toPublicTeamsSettings(
      row,
      Boolean(sessionUser.use_legacy_teams_env)
    );

    const res = NextResponse.json(
      { ok: true, config },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.headers.set("Set-Cookie", buildTeamsSessionCookieHeader(token, req));
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao validar senha da integração Teams.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
