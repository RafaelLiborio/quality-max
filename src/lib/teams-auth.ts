import crypto from "crypto";
import { verifyPassword, type QaUserRow } from "./auth";

export const TEAMS_ADMIN_COOKIE_NAME = "qmax_teams_admin";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

interface FailedAttemptState {
  count: number;
  firstAttemptAt: number;
  lockedUntil: number;
}

const failedAttemptsByIp = new Map<string, FailedAttemptState>();

function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

export function checkUnlockRateLimit(req: Request): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const ip = getClientIp(req);
  const entry = failedAttemptsByIp.get(ip);
  const now = Date.now();
  if (!entry) return { allowed: true, retryAfterSec: 0 };

  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }

  if (now - entry.firstAttemptAt > LOCKOUT_WINDOW_MS) {
    failedAttemptsByIp.delete(ip);
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedUnlockAttempt(req: Request): {
  locked: boolean;
  retryAfterSec: number;
} {
  const ip = getClientIp(req);
  const now = Date.now();
  const prev = failedAttemptsByIp.get(ip);

  if (!prev || now - prev.firstAttemptAt > LOCKOUT_WINDOW_MS) {
    failedAttemptsByIp.set(ip, {
      count: 1,
      firstAttemptAt: now,
      lockedUntil: 0,
    });
    return { locked: false, retryAfterSec: 0 };
  }

  const nextCount = prev.count + 1;
  const lockedUntil =
    nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_WINDOW_MS : 0;
  failedAttemptsByIp.set(ip, {
    count: nextCount,
    firstAttemptAt: prev.firstAttemptAt,
    lockedUntil,
  });

  if (lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.ceil(LOCKOUT_WINDOW_MS / 1000),
    };
  }
  return { locked: false, retryAfterSec: 0 };
}

export function clearFailedUnlockAttempts(req: Request): void {
  const ip = getClientIp(req);
  failedAttemptsByIp.delete(ip);
}

export function verifyTeamsAdminPassword(password: string): boolean {
  if (!password || typeof password !== "string") return false;
  const stored = (process.env.TEAMS_ADMIN_PASSWORD_HASH || "").trim();
  if (!stored) return false;

  const parts = stored.split(":");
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

export function verifyUserTeamsPassword(
  user: Pick<QaUserRow, "teams_password_hash" | "use_legacy_teams_env">,
  password: string
): boolean {
  if (!password || typeof password !== "string") return false;
  if (user.teams_password_hash) {
    return verifyPassword(password, user.teams_password_hash);
  }
  if (user.use_legacy_teams_env) {
    return verifyTeamsAdminPassword(password);
  }
  return false;
}

function getSessionSecret(): string | null {
  const secret = (process.env.TEAMS_ADMIN_SESSION_SECRET || "").trim();
  return secret.length >= 16 ? secret : null;
}

export function createTeamsAdminSessionToken(
  userId?: string,
  ttlSeconds = SESSION_TTL_SECONDS
): string | null {
  const secret = getSessionSecret();
  if (!secret) return null;

  const payload = userId
    ? {
        v: 2,
        uid: userId,
        exp: Date.now() + ttlSeconds * 1000,
        nonce: crypto.randomBytes(12).toString("hex"),
      }
    : {
        v: 1,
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

export function verifyTeamsAdminSessionToken(
  token: string | null | undefined,
  expectedUserId?: string
): boolean {
  if (!token || typeof token !== "string") return false;
  const secret = getSessionSecret();
  if (!secret) return false;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return false;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return false;

  try {
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(payloadB64)
      .digest();
    const actualSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== actualSig.length) return false;
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return false;

    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { v?: number; uid?: string; exp?: number };
    if (typeof decoded.exp !== "number" || decoded.exp <= Date.now()) {
      return false;
    }
    if (expectedUserId) {
      return decoded.v === 2 && decoded.uid === expectedUserId;
    }
    return decoded.v === 1 || (decoded.v === 2 && Boolean(decoded.uid));
  } catch {
    return false;
  }
}

export function getTeamsSessionCookieFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;

  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const eqIdx = segment.indexOf("=");
    if (eqIdx === -1) continue;
    const name = segment.slice(0, eqIdx).trim();
    if (name === TEAMS_ADMIN_COOKIE_NAME) {
      return decodeURIComponent(segment.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

export function isTeamsAdminRequest(req: Request): boolean {
  const token = getTeamsSessionCookieFromRequest(req);
  return verifyTeamsAdminSessionToken(token);
}

export function isTeamsAdminRequestForUser(
  req: Request,
  userId: string
): boolean {
  const token = getTeamsSessionCookieFromRequest(req);
  return verifyTeamsAdminSessionToken(token, userId);
}

function isHttpsRequest(req?: Request): boolean {
  if (!req) return process.env.NODE_ENV === "production";
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  return req.url.startsWith("https://");
}

export function buildTeamsSessionCookieHeader(
  token: string,
  req?: Request,
  maxAgeSec = SESSION_TTL_SECONDS
): string {
  const securePart = isHttpsRequest(req) ? "; Secure" : "";
  return `${TEAMS_ADMIN_COOKIE_NAME}=${encodeURIComponent(
    token
  )}; Path=/api/teams; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${securePart}`;
}

export function buildClearTeamsSessionCookieHeader(req?: Request): string {
  const securePart = isHttpsRequest(req) ? "; Secure" : "";
  return `${TEAMS_ADMIN_COOKIE_NAME}=; Path=/api/teams; HttpOnly; SameSite=Strict; Max-Age=0${securePart}`;
}
