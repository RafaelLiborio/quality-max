import { NextResponse } from "next/server";
import {
  fetchAzureProjectMembers,
  loadAzureSettingsRow,
  resolveEffectivePat,
} from "@/lib/azure-devops";
import type { QaAzureMember } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const AZURE_MEMBERS_CACHE_TTL_MS = 5 * 60_000;
let cachedMembersResponse: {
  key: string;
  members: QaAzureMember[];
  expiresAt: number;
} | null = null;

export async function GET() {
  try {
    const config = await loadAzureSettingsRow();
    const { pat } = resolveEffectivePat(config);
    if (!pat) {
      return NextResponse.json(
        { ok: true, members: [] },
        {
          headers: {
            "Cache-Control": "private, max-age=300, stale-while-revalidate=600",
          },
        }
      );
    }

    const cacheKey = `${config.organization}|${config.project}|${config.team}`;
    if (
      cachedMembersResponse &&
      cachedMembersResponse.key === cacheKey &&
      Date.now() < cachedMembersResponse.expiresAt
    ) {
      return NextResponse.json(
        { ok: true, members: cachedMembersResponse.members },
        {
          headers: {
            "Cache-Control": "private, max-age=300, stale-while-revalidate=600",
          },
        }
      );
    }

    const members = await fetchAzureProjectMembers(config, pat);
    cachedMembersResponse = {
      key: cacheKey,
      members,
      expiresAt: Date.now() + AZURE_MEMBERS_CACHE_TTL_MS,
    };
    return NextResponse.json(
      { ok: true, members },
      {
        headers: {
          "Cache-Control": "private, max-age=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        members: [],
        error:
          err instanceof Error
            ? err.message
            : "Erro ao consultar membros do Azure DevOps.",
      },
      { status: 500 }
    );
  }
}
