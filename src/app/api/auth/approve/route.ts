import {
  getApprovalRecipientEmail,
  resolveAppBaseUrl,
  sendAccountApprovedEmail,
} from "@/lib/approval-email";
import { serverDb, type QaUserRow } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderHtmlPage(params: {
  title: string;
  heading: string;
  message: string;
  accent: string;
  badge: string;
  loginUrl: string;
}) {
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.title)} — QualityMax</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: #f6f7f9;
      font-family: "Segoe UI", Inter, Arial, sans-serif;
      color: #181a20;
    }
    .card {
      max-width: 460px;
      width: 100%;
      background: #ffffff;
      border: 1px solid #e2e7f0;
      border-radius: 20px;
      overflow: hidden;
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
    }
    .bar {
      height: 5px;
      background: ${params.accent};
    }
    .body {
      padding: 28px;
      text-align: center;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      background: ${params.accent}1a;
      color: ${params.accent};
      margin-bottom: 12px;
    }
    h1 {
      margin: 0 0 10px 0;
      font-size: 20px;
      font-weight: 800;
    }
    p {
      margin: 0 0 22px 0;
      font-size: 14px;
      line-height: 1.55;
      color: #475569;
    }
    a.btn {
      display: inline-block;
      background: #4c38ab;
      color: #ffffff;
      text-decoration: none;
      font-weight: 700;
      font-size: 13.5px;
      padding: 11px 22px;
      border-radius: 12px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="bar"></div>
    <div class="body">
      <div class="badge">${escapeHtml(params.badge)}</div>
      <h1>${escapeHtml(params.heading)}</h1>
      <p>${params.message}</p>
      <a class="btn" href="${escapeHtml(params.loginUrl)}">Abrir QualityMax</a>
    </div>
  </div>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = (url.searchParams.get("token") || "").trim();
  const action = (url.searchParams.get("action") || "approve").trim();
  const loginUrl = `${resolveAppBaseUrl(req)}/login`;

  if (!token) {
    return renderHtmlPage({
      title: "Link inválido",
      heading: "Link de aprovação inválido",
      message: "O token de aprovação não foi informado.",
      accent: "#e11d48",
      badge: "Inválido",
      loginUrl,
    });
  }

  const { data, error } = await serverDb
    .from("qa_users")
    .select("*")
    .eq("approval_token", token)
    .maybeSingle();

  if (error) {
    return renderHtmlPage({
      title: "Erro",
      heading: "Erro ao processar aprovação",
      message: escapeHtml(error.message),
      accent: "#e11d48",
      badge: "Erro",
      loginUrl,
    });
  }

  if (!data) {
    return renderHtmlPage({
      title: "Solicitação já processada",
      heading: "Solicitação já processada ou expirada",
      message:
        "Este link já foi utilizado anteriormente ou não é mais válido.",
      accent: "#d97706",
      badge: "Aviso",
      loginUrl,
    });
  }

  const user = data as QaUserRow;
  const now = new Date().toISOString();
  const approver = getApprovalRecipientEmail();

  if (action === "reject") {
    await serverDb
      .from("qa_users")
      .update({
        approval_status: "rejected",
        active: false,
        approved_at: now,
        approved_by: approver,
        approval_token: null,
        updated_at: now,
      })
      .eq("id", user.id);

    return renderHtmlPage({
      title: "Cadastro recusado",
      heading: "Solicitação recusada",
      message: `O acesso para <strong>${escapeHtml(
        user.full_name
      )}</strong> (${escapeHtml(user.email)}) foi recusado.`,
      accent: "#e11d48",
      badge: "Recusado",
      loginUrl,
    });
  }

  await serverDb
    .from("qa_users")
    .update({
      approval_status: "approved",
      active: true,
      approved_at: now,
      approved_by: approver,
      approval_token: null,
      updated_at: now,
    })
    .eq("id", user.id);

  const mailResult = await sendAccountApprovedEmail({
    req,
    fullName: user.full_name,
    email: user.email,
  });

  const emailNote = mailResult.sent
    ? `<br/><br/>Um e-mail de confirmação foi enviado para <strong>${escapeHtml(
        user.email
      )}</strong>.`
    : "";

  return renderHtmlPage({
    title: "Cadastro aprovado",
    heading: "Acesso aprovado com sucesso!",
    message: `O usuário <strong>${escapeHtml(
      user.full_name
    )}</strong> (${escapeHtml(user.email)} — ${escapeHtml(
      user.job_title
    )}) já pode acessar o QualityMax.${emailNote}`,
    accent: "#059669",
    badge: "Aprovado",
    loginUrl,
  });
}
