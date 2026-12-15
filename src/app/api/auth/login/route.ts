import { NextResponse } from "next/server";
import {
  AUTH_EPHEMERAL_TTL_SECONDS,
  AUTH_PERSISTENT_TTL_SECONDS,
  buildAuthSessionCookieHeader,
  checkLoginRateLimit,
  clearFailedLoginAttempts,
  createAuthSessionToken,
  recordFailedLoginAttempt,
  serverDb,
  toPublicUser,
  verifyPassword,
  type QaUserRow,
} from "@/lib/auth";
import { buildClearTeamsSessionCookieHeader } from "@/lib/teams-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const rate = checkLoginRateLimit(req);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Muitas tentativas incorretas. Aguarde ${Math.ceil(
            rate.retryAfterSec / 60
          )} minuto(s) e tente novamente.`,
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
      email?: unknown;
      password?: unknown;
      remember_me?: unknown;
      include_token?: unknown;
    };
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const rememberMe = Boolean(body.remember_me);
    const includeToken = Boolean(body.include_token);

    if (!email || !password) {
      return NextResponse.json(
        { ok: false, error: "Informe e-mail e senha para entrar." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { data, error } = await serverDb
      .from("qa_users")
      .select("*")
      .eq("email", email)
      .maybeSingle();

    if (error) throw error;

    const user = data as QaUserRow | null;
    if (!user || !verifyPassword(password, user.password_hash)) {
      const attempt = recordFailedLoginAttempt(req);
      return NextResponse.json(
        {
          ok: false,
          error: attempt.locked
            ? "Muitas tentativas incorretas. Acesso bloqueado temporariamente."
            : "E-mail ou senha incorretos.",
        },
        {
          status: attempt.locked ? 429 : 401,
          headers: {
            ...(attempt.locked
              ? { "Retry-After": String(attempt.retryAfterSec) }
              : {}),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    if (user.approval_status === "pending") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Seu cadastro ainda está aguardando aprovação por e-mail do administrador.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (user.approval_status === "rejected") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Sua solicitação de cadastro foi recusada pelo administrador.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!user.active) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Este usuário está inativo. Solicite reativação ao administrador.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    clearFailedLoginAttempts(req);

    const ttlSeconds = rememberMe
      ? AUTH_PERSISTENT_TTL_SECONDS
      : AUTH_EPHEMERAL_TTL_SECONDS;
    const token = createAuthSessionToken(user.id, ttlSeconds);
    if (!token) {
      return NextResponse.json(
        {
          ok: false,
          error: "Segredo de sessão não configurado no servidor.",
        },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    const now = new Date().toISOString();
    await serverDb
      .from("qa_users")
      .update({ last_login_at: now, updated_at: now })
      .eq("id", user.id);

    user.last_login_at = now;

    const res = NextResponse.json(
      includeToken
        ? { ok: true, user: toPublicUser(user), token }
        : { ok: true, user: toPublicUser(user) },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.headers.append(
      "Set-Cookie",
      buildAuthSessionCookieHeader(token, req, { persistent: rememberMe })
    );
    res.headers.append("Set-Cookie", buildClearTeamsSessionCookieHeader(req));
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Erro ao realizar login.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
