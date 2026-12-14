import { NextResponse } from "next/server";
import { sendAccountApprovedEmail } from "@/lib/approval-email";
import {
  getSessionUserFromRequest,
  normalizeNullableStringArray,
  serverDb,
  toPublicUser,
  type QaUserRow,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401 }
      );
    }
    if (!sessionUser.is_admin) {
      return NextResponse.json(
        {
          ok: false,
          error: "Apenas administradores podem gerenciar outros usuários.",
        },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      active?: boolean;
      is_admin?: boolean;
      job_title?: string;
      approval_status?: "approved" | "rejected";
      allowed_modules?: string[] | null;
      allowed_screens?: string[] | null;
    };

    if (id === sessionUser.id && body.active === false) {
      return NextResponse.json(
        { ok: false, error: "Você não pode inativar sua própria conta." },
        { status: 400 }
      );
    }

    if (id === sessionUser.id && body.is_admin === false) {
      return NextResponse.json(
        {
          ok: false,
          error: "Você não pode remover seu próprio privilégio de administrador.",
        },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const patch: Record<string, unknown> = {
      updated_at: now,
    };
    if (body.active !== undefined) patch.active = Boolean(body.active);
    if (body.is_admin !== undefined) patch.is_admin = Boolean(body.is_admin);
    if (body.job_title !== undefined) {
      patch.job_title = body.job_title.trim() || "QA";
    }
    if (
      body.approval_status === "approved" ||
      body.approval_status === "rejected"
    ) {
      patch.approval_status = body.approval_status;
      patch.active = body.approval_status === "approved";
      patch.approved_at = now;
      patch.approved_by = sessionUser.email;
      patch.approval_token = null;
    }
    if (body.allowed_modules !== undefined) {
      patch.allowed_modules = normalizeNullableStringArray(body.allowed_modules);
    }
    if (body.allowed_screens !== undefined) {
      patch.allowed_screens = normalizeNullableStringArray(body.allowed_screens);
    }

    const { data, error } = await serverDb
      .from("qa_users")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;

    const updatedUser = data as QaUserRow;
    let approvedEmailSent = false;
    if (body.approval_status === "approved") {
      const mailRes = await sendAccountApprovedEmail({
        req,
        fullName: updatedUser.full_name,
        email: updatedUser.email,
      });
      approvedEmailSent = mailRes.sent;
    }

    return NextResponse.json(
      {
        ok: true,
        user: toPublicUser(updatedUser),
        approved_email_sent: approvedEmailSent,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Erro ao atualizar usuário.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401 }
      );
    }
    if (!sessionUser.is_admin) {
      return NextResponse.json(
        {
          ok: false,
          error: "Apenas administradores podem excluir usuários.",
        },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    if (id === sessionUser.id) {
      return NextResponse.json(
        { ok: false, error: "Você não pode excluir sua própria conta." },
        { status: 400 }
      );
    }

    const { data: target, error: findErr } = await serverDb
      .from("qa_users")
      .select("id, is_admin, active")
      .eq("id", id)
      .maybeSingle();
    if (findErr) throw findErr;
    if (!target) {
      return NextResponse.json(
        { ok: false, error: "Usuário não encontrado." },
        { status: 404 }
      );
    }

    if (target.is_admin && target.active) {
      const { count } = await serverDb
        .from("qa_users")
        .select("id", { count: "exact", head: true })
        .eq("is_admin", true)
        .eq("active", true);
      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          {
            ok: false,
            error: "Não é possível excluir o único administrador ativo.",
          },
          { status: 400 }
        );
      }
    }

    const { error: delErr } = await serverDb
      .from("qa_users")
      .delete()
      .eq("id", id);
    if (delErr) throw delErr;

    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Erro ao excluir usuário.",
      },
      { status: 500 }
    );
  }
}
