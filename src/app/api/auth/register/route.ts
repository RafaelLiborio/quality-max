import { NextResponse } from "next/server";
import {
  buildAuthSessionCookieHeader,
  createAuthSessionToken,
  hashPassword,
  normalizeAccentColor,
  normalizeThemeMode,
  serverDb,
  toPublicUser,
  type QaUserRow,
} from "@/lib/auth";
import {
  normalizeDeliveryMode,
  normalizePayloadMode,
  validateTeamsChannelEmail,
  validateTeamsWebhookUrl,
} from "@/lib/teams";
import { validateTeamsChannelLink } from "@/lib/teams-links";
import type { QaUserRegisterPayload } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as Partial<QaUserRegisterPayload>;

    const fullName = (body.full_name || "").trim();
    const jobTitle = (body.job_title || "Analista de QA").trim() || "Analista de QA";
    const email = (body.email || "").trim().toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const avatarUrl =
      typeof body.avatar_url === "string" && body.avatar_url.trim()
        ? body.avatar_url.trim()
        : null;
    const themeMode = normalizeThemeMode(body.theme_mode);
    const accentColor = normalizeAccentColor(body.accent_color);
    const pinnedScreens = Array.isArray(body.pinned_screens)
      ? Array.from(
          new Set(
            body.pinned_screens
              .filter((k): k is string => typeof k === "string" && k.trim().length > 0)
              .map((k) => k.trim())
          )
        )
      : [
          "/inicio",
          "/logistica/expedicao/viagens",
          "/cadastros/veiculos",
          "/financeiro/contas-receber/titulos",
        ];

    const teamsSecurityPassword =
      typeof body.teams_security_password === "string"
        ? body.teams_security_password.trim()
        : "";

    if (fullName.length < 2) {
      return NextResponse.json(
        { ok: false, error: "Informe o nome completo (mínimo 2 caracteres)." },
        { status: 400 }
      );
    }
    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Informe um endereço de e-mail válido." },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { ok: false, error: "A senha de acesso deve ter pelo menos 6 caracteres." },
        { status: 400 }
      );
    }
    if (teamsSecurityPassword.length < 4) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Crie uma senha de segurança do botão Teams com pelo menos 4 caracteres.",
        },
        { status: 400 }
      );
    }

    const { data: existingEmail, error: checkErr } = await serverDb
      .from("qa_users")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (checkErr) throw checkErr;
    if (existingEmail) {
      return NextResponse.json(
        { ok: false, error: "Já existe um usuário cadastrado com este e-mail." },
        { status: 409 }
      );
    }

    const teamsEnabled = Boolean(body.teams_enabled);
    const deliveryMode = normalizeDeliveryMode(body.teams_delivery_mode);
    const payloadMode = normalizePayloadMode(body.teams_payload_mode);
    const teamName = (body.teams_team_name || "GerenteMax Geral").trim() || "GerenteMax Geral";
    const channelName = (body.teams_channel_name || "Cards").trim() || "Cards";

    let channelLink = "";
    let channelEmail = "";
    let smtpHost = "";
    let smtpPort = Number(body.teams_smtp_port) > 0 ? Number(body.teams_smtp_port) : 587;
    let smtpSecure = Boolean(body.teams_smtp_secure);
    let smtpUser = "";
    let smtpPass = "";
    let smtpFrom = "";
    let webhookUrl = "";

    if (teamsEnabled) {
      if (deliveryMode === "desktop") {
        const rawLink = (body.teams_channel_link || "").trim();
        if (!rawLink) {
          return NextResponse.json(
            {
              ok: false,
              error: "Informe o link do seu canal no Microsoft Teams Desktop.",
            },
            { status: 400 }
          );
        }
        const linkCheck = validateTeamsChannelLink(rawLink);
        if (!linkCheck.ok) {
          return NextResponse.json(
            { ok: false, error: linkCheck.error },
            { status: 400 }
          );
        }
        channelLink = linkCheck.normalized;
      } else if (deliveryMode === "email") {
        const emailCheck = validateTeamsChannelEmail(body.teams_channel_email || "");
        if (!emailCheck.ok) {
          return NextResponse.json(
            { ok: false, error: emailCheck.error },
            { status: 400 }
          );
        }
        channelEmail = emailCheck.normalized;
        smtpHost = (body.teams_smtp_host || "").trim();
        smtpUser = (body.teams_smtp_user || "").trim();
        smtpPass = (body.teams_smtp_pass || "").trim();
        smtpFrom = (body.teams_smtp_from || "").trim();

        if (!smtpHost || !smtpUser || !smtpPass) {
          return NextResponse.json(
            {
              ok: false,
              error:
                "No modo E-mail do Canal, informe Servidor SMTP, Usuário e Senha/App Password.",
            },
            { status: 400 }
          );
        }
      } else if (deliveryMode === "webhook") {
        const whCheck = validateTeamsWebhookUrl(body.teams_webhook_url || "");
        if (!whCheck.ok) {
          return NextResponse.json(
            { ok: false, error: whCheck.error },
            { status: 400 }
          );
        }
        webhookUrl = whCheck.normalized;
      }
    }

    const now = new Date().toISOString();
    const { data: createdUser, error: insUserErr } = await serverDb
      .from("qa_users")
      .insert({
        email,
        password_hash: hashPassword(password),
        full_name: fullName,
        job_title: jobTitle,
        avatar_url: avatarUrl,
        is_admin: false,
        active: true,
        theme_mode: themeMode,
        accent_color: accentColor,
        pinned_screens: pinnedScreens,
        teams_password_hash: hashPassword(teamsSecurityPassword),
        use_legacy_teams_env: false,
        last_login_at: body.auto_login ? now : null,
      })
      .select("*")
      .single();

    if (insUserErr) throw insUserErr;
    const newUser = createdUser as QaUserRow;

    const { error: insTeamsErr } = await serverDb
      .from("qa_teams_settings")
      .insert({
        id: newUser.id,
        user_id: newUser.id,
        enabled: teamsEnabled,
        delivery_mode: deliveryMode,
        team_name: teamName,
        channel_name: channelName,
        channel_link: channelLink,
        channel_email: channelEmail,
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        smtp_secure: smtpSecure,
        smtp_user: smtpUser,
        smtp_pass: smtpPass,
        smtp_from: smtpFrom,
        webhook_url: webhookUrl,
        payload_mode: payloadMode,
        app_base_url: "https://quality-max.vercel.app",
        notify_on_card_create: body.teams_notify_on_card_create ?? true,
        notify_on_bug_create: body.teams_notify_on_bug_create ?? true,
      });

    if (insTeamsErr) {
      await serverDb.from("qa_users").delete().eq("id", newUser.id);
      throw insTeamsErr;
    }

    const res = NextResponse.json(
      { ok: true, user: toPublicUser(newUser) },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );

    if (body.auto_login) {
      const token = createAuthSessionToken(newUser.id);
      if (token) {
        res.headers.append("Set-Cookie", buildAuthSessionCookieHeader(token, req));
      }
    }

    return res;
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Erro ao cadastrar usuário.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
