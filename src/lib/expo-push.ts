import crypto from "crypto";
import { serverDb } from "./auth";

export interface ExpoPushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

interface FirebaseServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

const EXPO_TOKEN_REGEX = /^Expo(nent)?PushToken\[.+\]$/;
const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function parseServiceAccount(): FirebaseServiceAccount | null {
  try {
    const b64 = (process.env.FIREBASE_SERVICE_ACCOUNT_B64 || "").trim();
    const rawJson = b64
      ? Buffer.from(b64, "base64").toString("utf8")
      : (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
    if (!rawJson) return null;

    const parsed = JSON.parse(rawJson) as Partial<FirebaseServiceAccount>;
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      return null;
    }
    return {
      project_id: parsed.project_id.trim(),
      client_email: parsed.client_email.trim(),
      private_key: parsed.private_key.replace(/\\n/g, "\n"),
    };
  } catch {
    return null;
  }
}

export function isFcmConfigured(): boolean {
  return Boolean(parseServiceAccount());
}

async function getFirebaseAccessToken(
  sa: FirebaseServiceAccount
): Promise<string | null> {
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAt) {
    return cachedAccessToken.token;
  }

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const headerB64 = Buffer.from(
      JSON.stringify({ alg: "RS256", typ: "JWT" }),
      "utf8"
    ).toString("base64url");
    const claimB64 = Buffer.from(
      JSON.stringify({
        iss: sa.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: nowSec,
        exp: nowSec + 3600,
      }),
      "utf8"
    ).toString("base64url");

    const signingInput = `${headerB64}.${claimB64}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(signingInput);
    signer.end();
    const signatureB64 = signer.sign(sa.private_key).toString("base64url");
    const jwt = `${signingInput}.${signatureB64}`;

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: jwt,
      }).toString(),
    });

    if (!res.ok) return null;
    const json = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!json.access_token) return null;

    const ttlMs = Math.max(60, (json.expires_in ?? 3600) - 300) * 1000;
    cachedAccessToken = {
      token: json.access_token,
      expiresAt: Date.now() + ttlMs,
    };
    return json.access_token;
  } catch {
    return null;
  }
}

function stringifyDataMap(
  data?: Record<string, unknown>
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!data) return out;
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null) continue;
    out[k] = typeof v === "string" ? v : String(v);
  }
  return out;
}

async function sendViaFcmV1(
  tokens: string[],
  payload: ExpoPushPayload
): Promise<number> {
  const sa = parseServiceAccount();
  if (!sa || tokens.length === 0) return 0;

  const accessToken = await getFirebaseAccessToken(sa);
  if (!accessToken) return 0;

  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(
    sa.project_id
  )}/messages:send`;
  const dataMap = stringifyDataMap(payload.data);
  const deadTokens: string[] = [];
  let sent = 0;

  await Promise.allSettled(
    tokens.map(async (fcmToken) => {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: fcmToken,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              data: dataMap,
              android: {
                priority: "HIGH",
                notification: {
                  channel_id: "default",
                  sound: "default",
                  color: "#4C38AB",
                },
              },
              apns: {
                payload: {
                  aps: {
                    sound: "default",
                  },
                },
              },
            },
          }),
        });

        if (res.ok) {
          sent += 1;
          return;
        }

        const errText = await res.text().catch(() => "");
        if (/UNREGISTERED|NOT_FOUND/i.test(errText)) {
          deadTokens.push(fcmToken);
        }
      } catch {
        // best-effort single token send
      }
    })
  );

  if (deadTokens.length > 0) {
    await serverDb
      .from("qa_user_push_tokens")
      .delete()
      .in("expo_push_token", deadTokens);
  }

  return sent;
}

async function sendViaExpoApi(
  tokens: string[],
  payload: ExpoPushPayload
): Promise<number> {
  if (tokens.length === 0) return 0;
  let sent = 0;

  for (let i = 0; i < tokens.length; i += 100) {
    const chunk = tokens.slice(i, i + 100).map((to) => ({
      to,
      title: payload.title,
      body: payload.body,
      sound: "default" as const,
      priority: "high" as const,
      channelId: "default",
      data: payload.data ?? {},
    }));

    try {
      const res = await fetch(EXPO_PUSH_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk),
      });
      if (res.ok) sent += chunk.length;
    } catch {
      // best-effort Expo API send
    }
  }

  return sent;
}

export async function sendExpoPushToUsers(
  userIds: string[],
  payload: ExpoPushPayload
): Promise<{ sent: number }> {
  const uniqueUserIds = Array.from(
    new Set(userIds.map((id) => id.trim()).filter(Boolean))
  );
  if (uniqueUserIds.length === 0) return { sent: 0 };

  try {
    const { data, error } = await serverDb
      .from("qa_user_push_tokens")
      .select("expo_push_token")
      .in("user_id", uniqueUserIds);

    if (error || !data || data.length === 0) {
      return { sent: 0 };
    }

    const allTokens = Array.from(
      new Set(
        data
          .map((row) =>
            typeof row.expo_push_token === "string"
              ? row.expo_push_token.trim()
              : ""
          )
          .filter((t) => t.length >= 20)
      )
    );

    if (allTokens.length === 0) return { sent: 0 };

    const expoTokens = allTokens.filter((t) => EXPO_TOKEN_REGEX.test(t));
    const fcmTokens = allTokens.filter((t) => !EXPO_TOKEN_REGEX.test(t));

    const [expoSent, fcmSent] = await Promise.all([
      sendViaExpoApi(expoTokens, payload),
      sendViaFcmV1(fcmTokens, payload),
    ]);

    return { sent: expoSent + fcmSent };
  } catch {
    return { sent: 0 };
  }
}
