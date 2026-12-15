import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import type {
  QaUserAccentColor,
  QaUserApprovalStatus,
  QaUserPublic,
  QaUserThemeMode,
} from "./types";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://eifwvrmoyotgtmvxzzfb.supabase.co";
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_tGVgG52xtPePsVf9xlwLAw_nFpF0n2M";

export const serverDb = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false },
  global: {
    headers: {
      "x-qmax-server-key": (process.env.QMAX_INTERNAL_DB_KEY || "").trim(),
    },
  },
});

export interface QaUserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  job_title: string;
  avatar_url: string | null;
  is_admin: boolean;
  active: boolean;
  approval_status: QaUserApprovalStatus;
  approval_token?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  theme_mode: QaUserThemeMode;
  accent_color: QaUserAccentColor;
  pinned_screens: string[];
  allowed_modules?: string[] | null;
  allowed_screens?: string[] | null;
  teams_password_hash: string | null;
  use_legacy_teams_env: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export const AUTH_SESSION_COOKIE_NAME = "qmax_auth_session";
export const AUTH_PERSISTENT_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 dias
export const AUTH_EPHEMERAL_TTL_SECONDS = 60 * 60 * 12; // 12 horas
const MAX_LOGIN_ATTEMPTS = 8;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;

interface LoginAttemptState {
  count: number;
  firstAttemptAt: number;
  lockedUntil: number;
}

const loginAttemptsByIp = new Map<string, LoginAttemptState>();

function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

export function checkLoginRateLimit(req: Request): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const ip = getClientIp(req);
  const entry = loginAttemptsByIp.get(ip);
  const now = Date.now();
  if (!entry) return { allowed: true, retryAfterSec: 0 };

  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }

  if (now - entry.firstAttemptAt > LOGIN_LOCKOUT_MS) {
    loginAttemptsByIp.delete(ip);
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedLoginAttempt(req: Request): {
  locked: boolean;
  retryAfterSec: number;
} {
  const ip = getClientIp(req);
  const now = Date.now();
  const prev = loginAttemptsByIp.get(ip);

  if (!prev || now - prev.firstAttemptAt > LOGIN_LOCKOUT_MS) {
    loginAttemptsByIp.set(ip, {
      count: 1,
      firstAttemptAt: now,
      lockedUntil: 0,
    });
    return { locked: false, retryAfterSec: 0 };
  }

  const nextCount = prev.count + 1;
  const lockedUntil =
    nextCount >= MAX_LOGIN_ATTEMPTS ? now + LOGIN_LOCKOUT_MS : 0;
  loginAttemptsByIp.set(ip, {
    count: nextCount,
    firstAttemptAt: prev.firstAttemptAt,
    lockedUntil,
  });

  if (lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.ceil(LOGIN_LOCKOUT_MS / 1000),
    };
  }
  return { locked: false, retryAfterSec: 0 };
}

export function clearFailedLoginAttempts(req: Request): void {
  const ip = getClientIp(req);
  loginAttemptsByIp.delete(ip);
}

export function hashPassword(password: string): string {
  const saltHex = crypto.randomBytes(16).toString("hex");
  const derivedHex = crypto.scryptSync(password, saltHex, 64).toString("hex");
  return `scrypt:${saltHex}:${derivedHex}`;
}

export function verifyPassword(
  password: string,
  storedHash: string | null | undefined
): boolean {
  if (!password || typeof password !== "string" || !storedHash) return false;
  const parts = storedHash.trim().split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) return false;

  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (expectedBuf.length !== 64) return false;
    const derivedBuf = crypto.scryptSync(password, saltHex, 64);
    return crypto.timingSafeEqual(expectedBuf, derivedBuf);
  } catch {
    return false;
  }
}

function getAuthSessionSecret(): string | null {
  const secret = (
    process.env.QMAX_AUTH_SESSION_SECRET ||
    process.env.TEAMS_ADMIN_SESSION_SECRET ||
    ""
  ).trim();
  return secret.length >= 16 ? secret : null;
}

export function createAuthSessionToken(
  userId: string,
  ttlSeconds = AUTH_PERSISTENT_TTL_SECONDS
): string | null {
  const secret = getAuthSessionSecret();
  if (!secret || !userId) return null;

  const payload = {
    v: 1,
    uid: userId,
    exp: Date.now() + ttlSeconds * 1000,
    nonce: crypto.randomBytes(12).toString("hex"),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sigB64 = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sigB64}`;
}

export function verifyAuthSessionToken(
  token: string | null | undefined
): { valid: true; userId: string } | { valid: false } {
  if (!token || typeof token !== "string") return { valid: false };
  const secret = getAuthSessionSecret();
  if (!secret) return { valid: false };

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return { valid: false };

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return { valid: false };

  try {
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(payloadB64)
      .digest();
    const actualSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== actualSig.length) return { valid: false };
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return { valid: false };

    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { v?: number; uid?: string; exp?: number };
    if (decoded.v !== 1 || !decoded.uid) return { valid: false };
    if (typeof decoded.exp !== "number" || decoded.exp <= Date.now()) {
      return { valid: false };
    }
    return { valid: true, userId: decoded.uid };
  } catch {
    return { valid: false };
  }
}

export function getAuthCookieFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;

  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const eqIdx = segment.indexOf("=");
    if (eqIdx === -1) continue;
    const name = segment.slice(0, eqIdx).trim();
    if (name === AUTH_SESSION_COOKIE_NAME) {
      return decodeURIComponent(segment.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

export function getBearerTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match?.[1]?.trim() || null;
}

export async function getSessionUserFromRequest(
  req: Request
): Promise<QaUserRow | null> {
  const token =
    getBearerTokenFromRequest(req) ?? getAuthCookieFromRequest(req);
  const parsed = verifyAuthSessionToken(token);
  if (!parsed.valid) return null;

  const { data, error } = await serverDb
    .from("qa_users")
    .select("*")
    .eq("id", parsed.userId)
    .maybeSingle();

  if (error || !data) return null;
  const user = data as QaUserRow;
  if (!user.active || user.approval_status !== "approved") return null;
  return user;
}

function isHttpsRequest(req?: Request): boolean {
  if (!req) return process.env.NODE_ENV === "production";
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  return req.url.startsWith("https://");
}

export function buildAuthSessionCookieHeader(
  token: string,
  req?: Request,
  options?: { persistent?: boolean; maxAgeSec?: number }
): string {
  const securePart = isHttpsRequest(req) ? "; Secure" : "";
  const persistent = options?.persistent ?? true;
  const maxAgePart = persistent
    ? `; Max-Age=${options?.maxAgeSec ?? AUTH_PERSISTENT_TTL_SECONDS}`
    : "";
  return `${AUTH_SESSION_COOKIE_NAME}=${encodeURIComponent(
    token
  )}; Path=/; HttpOnly; SameSite=Lax${maxAgePart}${securePart}`;
}

export function buildClearAuthSessionCookieHeader(req?: Request): string {
  const securePart = isHttpsRequest(req) ? "; Secure" : "";
  return `${AUTH_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${securePart}`;
}

export function normalizeThemeMode(raw?: string | null): QaUserThemeMode {
  return raw === "dark" ? "dark" : "light";
}

export function normalizeAccentColor(raw?: string | null): QaUserAccentColor {
  if (
    raw === "purple" ||
    raw === "blue" ||
    raw === "emerald" ||
    raw === "slate"
  ) {
    return raw;
  }
  return "purple";
}

export function normalizeApprovalStatus(
  raw?: string | null
): QaUserApprovalStatus {
  if (raw === "pending" || raw === "rejected" || raw === "approved") {
    return raw;
  }
  return "approved";
}

export function normalizeNullableStringArray(raw: unknown): string[] | null {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return null;
  return Array.from(
    new Set(
      raw
        .filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        .map((k) => k.trim())
    )
  );
}

export function toPublicUser(row: QaUserRow): QaUserPublic {
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    job_title: row.job_title || "QA",
    avatar_url: row.avatar_url ?? null,
    is_admin: Boolean(row.is_admin),
    active: Boolean(row.active),
    approval_status: normalizeApprovalStatus(row.approval_status),
    theme_mode: normalizeThemeMode(row.theme_mode),
    accent_color: normalizeAccentColor(row.accent_color),
    pinned_screens: Array.isArray(row.pinned_screens)
      ? row.pinned_screens
      : [],
    allowed_modules: Array.isArray(row.allowed_modules)
      ? row.allowed_modules
      : null,
    allowed_screens: Array.isArray(row.allowed_screens)
      ? row.allowed_screens
      : null,
    has_custom_teams_password: Boolean(row.teams_password_hash),
    last_login_at: row.last_login_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
