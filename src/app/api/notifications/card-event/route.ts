import { NextResponse } from "next/server";
import { getSessionUserFromRequest, serverDb, type QaUserRow } from "@/lib/auth";
import { sendExpoPushToUsers } from "@/lib/expo-push";
import { isQaRoleUser, type QaDeveloper } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function norm(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export async function POST(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      event?: "created" | "assigned";
      card_id?: string;
      card_code?: number | null;
      card_title?: string;
      work_item_type?: string;
      screen_name?: string;
      module_name?: string;
      column_title?: string;
      developer_id?: string | null;
      qa_responsible_name?: string;
      qa_responsible_email?: string;
      due_date_owner?: "dev" | "qa" | null;
      previous_developer_id?: string | null;
      previous_qa_responsible_name?: string;
      previous_qa_responsible_email?: string;
    };

    const event = body.event === "assigned" ? "assigned" : "created";
    const cardId = (body.card_id || "").trim();
    const cardTitle = (body.card_title || "").trim();
    if (!cardId || !cardTitle) {
      return NextResponse.json(
        { ok: false, error: "card_id e card_title são obrigatórios." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [usersRes, devsRes] = await Promise.all([
      serverDb
        .from("qa_users")
        .select("*")
        .eq("active", true)
        .eq("approval_status", "approved"),
      serverDb.from("qa_developers").select("*"),
    ]);

    if (usersRes.error) throw usersRes.error;
    if (devsRes.error) throw devsRes.error;

    const activeUsers = (usersRes.data ?? []) as QaUserRow[];
    const devs = (devsRes.data ?? []) as QaDeveloper[];

    const userById = new Map<string, QaUserRow>();
    const userByEmail = new Map<string, QaUserRow>();
    const usersByNormName = new Map<string, QaUserRow[]>();

    for (const u of activeUsers) {
      userById.set(u.id, u);
      if (u.email) {
        userByEmail.set(u.email.trim().toLowerCase(), u);
      }
      const nName = norm(u.full_name);
      if (nName) {
        const list = usersByNormName.get(nName) ?? [];
        list.push(u);
        usersByNormName.set(nName, list);
      }
    }

    const devById = new Map<string, QaDeveloper>();
    for (const d of devs) devById.set(d.id, d);

    const recipients = new Map<string, { asDev: boolean; asQa: boolean }>();
    const markRecipient = (userId: string, role: "dev" | "qa") => {
      if (!userById.has(userId)) return;
      const cur = recipients.get(userId) ?? { asDev: false, asQa: false };
      if (role === "dev") cur.asDev = true;
      else cur.asQa = true;
      recipients.set(userId, cur);
    };

    const resolveUsersForDev = (dev: QaDeveloper): QaUserRow[] => {
      if (dev.user_id && userById.has(dev.user_id)) {
        return [userById.get(dev.user_id)!];
      }
      if (dev.email) {
        const byEmail = userByEmail.get(dev.email.trim().toLowerCase());
        if (byEmail) return [byEmail];
      }
      const byName = usersByNormName.get(norm(dev.name)) ?? [];
      return byName;
    };

    // 1. Vinculo com Desenvolvedor
    const devChanged =
      event === "assigned" &&
      Boolean(body.developer_id) &&
      body.developer_id !== body.previous_developer_id;
    const shouldCheckDev =
      (event === "created" && Boolean(body.developer_id)) || devChanged;

    if (shouldCheckDev && body.developer_id) {
      const dev = devById.get(body.developer_id);
      if (dev) {
        for (const u of resolveUsersForDev(dev)) {
          markRecipient(u.id, "dev");
        }
      }
    }

    // 2. Vinculo com QA (responsavel QA explicitamente definido ou card novo para QA)
    const qaEmail = (body.qa_responsible_email || "").trim().toLowerCase();
    const qaName = norm(body.qa_responsible_name);
    const prevQaEmail = (body.previous_qa_responsible_email || "")
      .trim()
      .toLowerCase();
    const prevQaName = norm(body.previous_qa_responsible_name);

    const qaChanged =
      event === "assigned" &&
      (Boolean(qaEmail) || Boolean(qaName)) &&
      (qaEmail !== prevQaEmail || qaName !== prevQaName);
    const hasExplicitQa = Boolean(qaEmail) || Boolean(qaName);
    const isQaColumn =
      /aguardando\s*test|pronto\s*para\s*test|em\s*test/i.test(
        norm(body.column_title)
      );

    const qaActiveUsers = activeUsers.filter((u) => isQaRoleUser(u));

    if ((event === "created" && hasExplicitQa) || qaChanged) {
      let matchedAny = false;
      if (qaEmail && userByEmail.has(qaEmail)) {
        const matched = userByEmail.get(qaEmail)!;
        if (isQaRoleUser(matched)) {
          markRecipient(matched.id, "qa");
          matchedAny = true;
        }
      }
      if (qaName && usersByNormName.has(qaName)) {
        for (const u of usersByNormName.get(qaName)!) {
          if (isQaRoleUser(u)) {
            markRecipient(u.id, "qa");
            matchedAny = true;
          }
        }
      }
      if (!matchedAny) {
        for (const d of devs) {
          const emailMatch = qaEmail && d.email.trim().toLowerCase() === qaEmail;
          const nameMatch = qaName && norm(d.name) === qaName;
          if (emailMatch || nameMatch) {
            for (const u of resolveUsersForDev(d)) {
              if (isQaRoleUser(u)) {
                markRecipient(u.id, "qa");
                matchedAny = true;
              }
            }
          }
        }
      }
    } else if (
      event === "created" &&
      (body.due_date_owner === "qa" || isQaColumn)
    ) {
      for (const u of qaActiveUsers) {
        markRecipient(u.id, "qa");
      }
    }

    if (recipients.size === 0) {
      return NextResponse.json(
        { ok: true, created_count: 0 },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const workType = body.work_item_type || "tarefa";
    const typeLabel =
      workType === "bug"
        ? "Bug"
        : workType === "alteracao"
        ? "Alteração"
        : "Card";
    const codeText = body.card_code ? `#${body.card_code}` : "";
    const screenName = (body.screen_name || "").trim();
    const moduleName = (body.module_name || "").trim();

    const rows = Array.from(recipients.entries()).map(([userId, flags]) => {
      const reason =
        flags.asDev && flags.asQa
          ? "dev_and_qa"
          : flags.asDev
          ? "dev_assigned"
          : "qa_assigned";

      const title =
        event === "created"
          ? flags.asDev && flags.asQa
            ? `Novo ${typeLabel} ${codeText} vinculado a você (Dev e QA)`
                .replace(/\s+/g, " ")
                .trim()
            : flags.asDev
            ? `Novo ${typeLabel} ${codeText} vinculado a você`
                .replace(/\s+/g, " ")
                .trim()
            : `Novo ${typeLabel} ${codeText} para QA`
                .replace(/\s+/g, " ")
                .trim()
          : flags.asDev && flags.asQa
          ? `${typeLabel} ${codeText} atribuído a você (Dev e QA)`
              .replace(/\s+/g, " ")
              .trim()
          : flags.asDev
          ? `${typeLabel} ${codeText} atribuído a você`
              .replace(/\s+/g, " ")
              .trim()
          : `${typeLabel} ${codeText} atribuído ao QA`
              .replace(/\s+/g, " ")
              .trim();

      return {
        user_id: userId,
        card_id: cardId,
        card_code: body.card_code ?? null,
        card_title: cardTitle,
        work_item_type: workType,
        screen_name: screenName,
        module_name: moduleName,
        reason,
        title,
        message: screenName ? `${cardTitle} • ${screenName}` : cardTitle,
        actor_name: sessionUser.full_name,
        actor_user_id: sessionUser.id,
      };
    });

    const { error: insErr } = await serverDb
      .from("qa_notifications")
      .insert(rows);
    if (insErr) throw insErr;

    await Promise.allSettled(
      rows.map((r) =>
        sendExpoPushToUsers([r.user_id], {
          title: r.title,
          body: r.message,
          data: {
            card_id: cardId,
            card_code: body.card_code ?? null,
          },
        })
      )
    );

    return NextResponse.json(
      { ok: true, created_count: rows.length },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro ao gerar notificações do card.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
