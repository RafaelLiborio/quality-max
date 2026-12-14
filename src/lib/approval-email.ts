import nodemailer from "nodemailer";
import { loadTeamsSettingsRow, resolveEffectiveSmtpConfig } from "./teams";

const DEFAULT_APPROVAL_RECIPIENT = "qualitymax010@gmail.com";
const DEFAULT_APP_BASE_URL = "https://quality-max.vercel.app";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getApprovalRecipientEmail(): string {
  return (
    (process.env.QMAX_APPROVAL_EMAIL || "").trim() || DEFAULT_APPROVAL_RECIPIENT
  );
}

function isLocalOrPrivateHost(rawHost: string): boolean {
  const withoutPort = rawHost
    .replace(/^\[([^\]]+)\](:\d+)?$/, "$1")
    .split(":")[0]
    .trim()
    .toLowerCase();
  if (!withoutPort) return true;
  if (
    withoutPort === "localhost" ||
    withoutPort === "127.0.0.1" ||
    withoutPort === "0.0.0.0" ||
    withoutPort === "::1" ||
    withoutPort.endsWith(".local")
  ) {
    return true;
  }
  if (/^10\./.test(withoutPort) || /^192\.168\./.test(withoutPort)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(withoutPort)) {
    return true;
  }
  if (/^26\./.test(withoutPort)) {
    return true;
  }
  return false;
}

export function resolveAppBaseUrl(req?: Request, fallbackUrl?: string): string {
  if (req) {
    const host = (
      req.headers.get("x-forwarded-host") ||
      req.headers.get("host") ||
      ""
    )
      .split(",")[0]
      ?.trim();
    const proto = (
      req.headers.get("x-forwarded-proto") || "https"
    )
      .split(",")[0]
      ?.trim();
    if (host && !isLocalOrPrivateHost(host)) {
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
  }
  return (
    (fallbackUrl || "").trim() ||
    (process.env.NEXT_PUBLIC_APP_URL || "").trim() ||
    DEFAULT_APP_BASE_URL
  ).replace(/\/+$/, "");
}

async function createSystemMailTransport() {
  const row = await loadTeamsSettingsRow();
  const smtp = resolveEffectiveSmtpConfig(row, true);
  if (!smtp.smtpHost || !smtp.smtpUser || !smtp.smtpPass) {
    throw new Error(
      "Configuração SMTP do servidor indisponível para enviar e-mail de aprovação."
    );
  }
  const transporter = nodemailer.createTransport({
    host: smtp.smtpHost,
    port: smtp.smtpPort,
    secure: smtp.smtpSecure,
    auth: { user: smtp.smtpUser, pass: smtp.smtpPass },
    connectionTimeout: 12000,
    greetingTimeout: 12000,
    socketTimeout: 15000,
  });
  return {
    transporter,
    from: smtp.smtpFrom?.trim() || `QualityMax QA <${smtp.smtpUser}>`,
    appBaseUrl: row.app_base_url || DEFAULT_APP_BASE_URL,
  };
}

export async function sendAccountApprovalEmail(params: {
  req?: Request;
  userId: string;
  fullName: string;
  email: string;
  jobTitle: string;
  avatarUrl?: string | null;
  teamsModeLabel: string;
  approvalToken: string;
}): Promise<{ sent: boolean; error?: string }> {
  try {
    const { transporter, from, appBaseUrl } = await createSystemMailTransport();
    const baseUrl = resolveAppBaseUrl(params.req, appBaseUrl);
    const approveUrl = `${baseUrl}/api/auth/approve?token=${encodeURIComponent(
      params.approvalToken
    )}&action=approve`;
    const rejectUrl = `${baseUrl}/api/auth/approve?token=${encodeURIComponent(
      params.approvalToken
    )}&action=reject`;
    const recipient = getApprovalRecipientEmail();

    const dateFormatted = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());

    const avatarBlock = params.avatarUrl
      ? `<img src="${escapeHtml(params.avatarUrl)}" alt="${escapeHtml(
          params.fullName
        )}" width="56" height="56" style="width:56px;height:56px;border-radius:14px;object-fit:cover;border:1px solid #e2e7f0;" />`
      : `<div style="width:56px;height:56px;border-radius:14px;background:#4c38ab;color:#ffffff;font-weight:800;font-size:18px;line-height:56px;text-align:center;">${escapeHtml(
          params.fullName.slice(0, 2).toUpperCase()
        )}</div>`;

    const html = `
      <div style="margin:0;padding:24px;background:#f4f5f8;font-family:'Segoe UI',Arial,sans-serif;color:#181a20;">
        <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e7f0;border-radius:18px;overflow:hidden;">
          <div style="background:linear-gradient(135deg,#4c38ab,#0e7490);padding:22px 26px;color:#ffffff;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.88;">
              QualityMax • Aprovação de Acesso
            </div>
            <h1 style="margin:6px 0 0 0;font-size:20px;font-weight:800;">
              Nova solicitação de cadastro
            </h1>
          </div>

          <div style="padding:24px 26px;">
            <p style="margin:0 0 18px 0;font-size:14px;line-height:1.5;color:#475569;">
              Um usuário solicitou criação de conta no <strong>QualityMax</strong>. O acesso ao sistema ficará bloqueado até você aprovar abaixo.
            </p>

            <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border:1px solid #e2e7f0;border-radius:14px;background:#f8fafc;margin-bottom:18px;">
              <tr>
                <td style="padding:14px 0 14px 14px;width:56px;vertical-align:middle;">
                  ${avatarBlock}
                </td>
                <td style="padding:14px;vertical-align:middle;">
                  <div style="font-size:16px;font-weight:800;color:#181a20;">${escapeHtml(
                    params.fullName
                  )}</div>
                  <div style="font-size:13px;font-weight:700;color:#4c38ab;margin-top:2px;">${escapeHtml(
                    params.jobTitle
                  )}</div>
                  <div style="font-size:12.5px;color:#64748b;margin-top:2px;word-break:break-word;">${escapeHtml(
                    params.email
                  )}</div>
                </td>
              </tr>
            </table>

            <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:22px;">
              <tr>
                <td style="padding:7px 0;color:#64748b;border-bottom:1px solid #f1f5f9;">Conexão Teams</td>
                <td style="padding:7px 0;font-weight:700;text-align:right;border-bottom:1px solid #f1f5f9;">${escapeHtml(
                  params.teamsModeLabel
                )}</td>
              </tr>
              <tr>
                <td style="padding:7px 0;color:#64748b;">Solicitado em</td>
                <td style="padding:7px 0;font-weight:700;text-align:right;">${escapeHtml(
                  dateFormatted
                )}</td>
              </tr>
            </table>

            <div style="text-align:center;margin:22px 0 8px 0;">
              <a href="${approveUrl}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:800;font-size:14px;padding:12px 24px;border-radius:12px;margin:4px 6px;">
                Aprovar acesso
              </a>
              <a href="${rejectUrl}" style="display:inline-block;background:#e11d48;color:#ffffff;text-decoration:none;font-weight:800;font-size:14px;padding:12px 20px;border-radius:12px;margin:4px 6px;">
                Recusar
              </a>
            </div>
          </div>

          <div style="padding:14px 26px;background:#f8fafc;border-top:1px solid #e2e7f0;font-size:11px;color:#64748b;text-align:center;">
            QualityMax — ERP GerenteMax
          </div>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from,
      to: recipient,
      subject: `[QualityMax] Aprovação de cadastro: ${params.fullName} (${params.jobTitle})`,
      text: `Nova solicitação de cadastro no QualityMax:\nNome: ${params.fullName}\nCargo: ${params.jobTitle}\nE-mail: ${params.email}\n\nAprovar acesso: ${approveUrl}\nRecusar: ${rejectUrl}`,
      html,
    });

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error:
        err instanceof Error
          ? err.message
          : "Falha ao enviar e-mail de aprovação.",
    };
  }
}

export async function sendAccountApprovedEmail(params: {
  req?: Request;
  fullName: string;
  email: string;
}): Promise<{ sent: boolean; error?: string }> {
  try {
    const { transporter, from, appBaseUrl } = await createSystemMailTransport();
    const baseUrl = resolveAppBaseUrl(params.req, appBaseUrl);
    const loginUrl = `${baseUrl}/login`;
    const approverEmail = getApprovalRecipientEmail();

    const html = `
      <div style="margin:0;padding:24px;background:#f4f5f8;font-family:'Segoe UI',Arial,sans-serif;color:#181a20;">
        <div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #e2e7f0;border-radius:18px;overflow:hidden;">
          <div style="background:linear-gradient(135deg,#059669,#0e7490);padding:22px 26px;color:#ffffff;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">
              QualityMax • Cadastro Aprovado
            </div>
            <h1 style="margin:6px 0 0 0;font-size:20px;font-weight:800;">
              Seu cadastro foi aprovado com sucesso!
            </h1>
          </div>

          <div style="padding:24px 26px;">
            <p style="margin:0 0 14px 0;font-size:14px;line-height:1.55;color:#334155;">
              Olá, <strong>${escapeHtml(params.fullName)}</strong>!
            </p>
            <p style="margin:0 0 20px 0;font-size:13.5px;line-height:1.55;color:#475569;">
              Sua solicitação de acesso ao <strong>QualityMax</strong> foi aprovada com sucesso pelo administrador (<strong>${escapeHtml(
                approverEmail
              )}</strong>). Você já pode entrar no sistema utilizando o e-mail e a senha cadastrados.
            </p>

            <div style="text-align:center;margin:22px 0 10px 0;">
              <a href="${loginUrl}" style="display:inline-block;background:#4c38ab;color:#ffffff;text-decoration:none;font-weight:800;font-size:14px;padding:12px 26px;border-radius:12px;">
                Acessar QualityMax
              </a>
            </div>
          </div>

          <div style="padding:14px 26px;background:#f8fafc;border-top:1px solid #e2e7f0;font-size:11px;color:#64748b;text-align:center;">
            QualityMax — ERP GerenteMax
          </div>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from,
      to: params.email,
      replyTo: approverEmail,
      subject: "[QualityMax] Seu cadastro foi aprovado com sucesso!",
      text: `Olá, ${params.fullName}! Seu cadastro no QualityMax foi aprovado com sucesso pelo administrador (${approverEmail}). Acesse com seu e-mail e senha em: ${loginUrl}`,
      html,
    });

    return { sent: true };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Falha ao enviar e-mail de confirmação de aprovação.";
    console.error("[approval-email] sendAccountApprovedEmail failed:", msg);
    return { sent: false, error: msg };
  }
}
