import { API_BASE_URL } from "@/config";
import type {
  MobileBootstrapResponse,
  QaBoardColumn,
  QaNotification,
  QaUserPublic,
  QaUserThemeMode,
} from "@/types";

async function requestJson<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has("Accept")) {
    mergedHeaders.set("Accept", "application/json");
  }
  if (rest.body && !mergedHeaders.has("Content-Type")) {
    mergedHeaders.set("Content-Type", "application/json");
  }
  if (token) {
    mergedHeaders.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: mergedHeaders,
  });

  const raw = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Resposta inesperada do servidor (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed.error === "string"
        ? parsed.error
        : `Erro na requisição (HTTP ${res.status}).`;
    throw new Error(errMsg);
  }

  return parsed as T;
}

export async function loginMobile(params: {
  email: string;
  password: string;
  remember_me: boolean;
}): Promise<{ ok: true; user: QaUserPublic; token: string }> {
  return requestJson("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      remember_me: params.remember_me,
      include_token: true,
    }),
  });
}

export async function fetchMe(
  token: string
): Promise<{ ok: boolean; authenticated: boolean; user: QaUserPublic | null }> {
  return requestJson("/api/auth/me", {
    method: "GET",
    token,
  });
}

export async function fetchMobileBootstrap(
  token: string
): Promise<MobileBootstrapResponse> {
  return requestJson("/api/mobile/bootstrap", {
    method: "GET",
    token,
  });
}

export async function runMobileCardAction(
  token: string,
  cardId: string,
  payload:
    | { action: "send_to_qa" }
    | { action: "move"; target_column_id: string }
    | { action: "comment"; text: string }
): Promise<{ ok: true; column?: QaBoardColumn }> {
  return requestJson(`/api/mobile/cards/${encodeURIComponent(cardId)}/action`, {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export async function fetchNotifications(token: string): Promise<{
  ok: true;
  notifications: QaNotification[];
  unread_count: number;
}> {
  return requestJson("/api/notifications", {
    method: "GET",
    token,
  });
}

export async function markNotificationRead(
  token: string,
  id: string
): Promise<{ ok: true }> {
  return requestJson("/api/notifications", {
    method: "PATCH",
    token,
    body: JSON.stringify({ id }),
  });
}

export async function markAllNotificationsRead(
  token: string
): Promise<{ ok: true }> {
  return requestJson("/api/notifications", {
    method: "PATCH",
    token,
    body: JSON.stringify({ mark_all_read: true }),
  });
}

export async function registerPushTokenApi(
  token: string,
  payload: { expo_push_token: string; platform: "ios" | "android"; device_name: string }
): Promise<{ ok: true }> {
  return requestJson("/api/mobile/push-token", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export async function removePushTokenApi(
  token: string,
  expoPushToken?: string | null
): Promise<void> {
  await requestJson("/api/mobile/push-token", {
    method: "DELETE",
    token,
    body: JSON.stringify(
      expoPushToken ? { expo_push_token: expoPushToken } : {}
    ),
  }).catch(() => {});
}

export async function updateThemePreferenceApi(
  token: string,
  themeMode: QaUserThemeMode
): Promise<{ ok: boolean; user?: QaUserPublic }> {
  return requestJson("/api/users/me", {
    method: "PATCH",
    token,
    body: JSON.stringify({ theme_mode: themeMode }),
  });
}

export async function sendTestPushApi(token: string): Promise<{
  ok: boolean;
  tokens_count: number;
  sent: number;
  fcm_configured: boolean;
}> {
  return requestJson("/api/mobile/push-test", {
    method: "POST",
    token,
    body: JSON.stringify({}),
  });
}
