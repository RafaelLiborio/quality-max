import { NextResponse } from "next/server";
import {
  getSessionUserFromRequest,
  serverDb,
  toPublicUser,
  type QaUserRow,
} from "@/lib/auth";
import {
  normalizeDeliveryMode,
  toLockedTeamsSettingsSummary,
  type QaTeamsSettingsRow,
} from "@/lib/teams";
import type { QaUserListItem } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [usersRes, teamsRes] = await Promise.all([
      serverDb
        .from("qa_users")
        .select("*")
        .order("created_at", { ascending: true }),
      serverDb.from("qa_teams_settings").select("*"),
    ]);

    if (usersRes.error) throw usersRes.error;
    if (teamsRes.error) throw teamsRes.error;

    const teamsByUserId = new Map<string, QaTeamsSettingsRow>();
    for (const row of (teamsRes.data ?? []) as QaTeamsSettingsRow[]) {
      if (row.user_id) {
        teamsByUserId.set(row.user_id, row);
      }
    }

    const users: QaUserListItem[] = ((usersRes.data ?? []) as QaUserRow[]).map(
      (u) => {
        const pub = toPublicUser(u);
        const teamsRow = teamsByUserId.get(u.id);
        if (!teamsRow) {
          return {
            ...pub,
            teams_configured: false,
            teams_enabled: false,
            teams_delivery_mode: null,
            teams_channel_name: null,
          };
        }
        const summary = toLockedTeamsSettingsSummary(
          teamsRow,
          Boolean(u.use_legacy_teams_env)
        );
        return {
          ...pub,
          teams_configured: summary.is_configured,
          teams_enabled: summary.enabled,
          teams_delivery_mode: normalizeDeliveryMode(summary.delivery_mode),
          teams_channel_name: summary.channel_name || null,
        };
      }
    );

    return NextResponse.json(
      { ok: true, users },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Erro ao listar usuários.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
