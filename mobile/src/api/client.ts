import { API_BASE_URL } from "@/config";
import type {
  MobileBootstrapResponse,
  QaBoardCardMessage,
  QaBoardColumn,
  QaNotification,
  QaUserAccentColor,
  QaUserPublic,
  QaUserThemeMode,
} from "@/types";

export class ApiError extends Error {
  status: number;
  isNetworkError: boolean;
  isTimeout: boolean;

  constructor(
    message: string,
    opts?: { status?: number; isNetworkError?: boolean; isTimeout?: boolean }
  ) {
    super(message);
    this.name = "ApiError";
    this.status = opts?.status ?? 0;
    this.isNetworkError = Boolean(opts?.isNetworkError);
    this.isTimeout = Boolean(opts?.isTimeout);
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

const DEFAULT_TIMEOUT_MS = 20000;
const UPLOAD_TIMEOUT_MS = 45000;

async function requestJson<T>(
  path: string,
  options: RequestInit & {
    token?: string | null;
    timeoutMs?: number;
    skipUnauthorizedHandler?: boolean;
  } = {}
): Promise<T> {
  const {
    token,
    headers,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    skipUnauthorizedHandler = false,
    ...rest
  } = options;

  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has("Accept")) {
    mergedHeaders.set("Accept", "application/json");
  }
  if (
    rest.body &&
    !(rest.body instanceof FormData) &&
    !mergedHeaders.has("Content-Type")
  ) {
    mergedHeaders.set("Content-Type", "application/json");
  }
  if (token) {
    mergedHeaders.set("Authorization", `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: mergedHeaders,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || /abort/i.test(err.message));
    if (isAbort) {
      throw new ApiError(
        "O servidor demorou para responder. Verifique sua conexão e tente novamente.",
        { isNetworkError: true, isTimeout: true }
      );
    }
    throw new ApiError(
      "Sem conexão com o servidor. Verifique sua internet e tente novamente.",
      { isNetworkError: true }
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const raw = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    throw new ApiError(
      `Resposta inesperada do servidor (HTTP ${res.status}).`,
      { status: res.status }
    );
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed.error === "string"
        ? parsed.error
        : `Erro na requisição (HTTP ${res.status}).`;
    if (res.status === 401 && token && !skipUnauthorizedHandler) {
      unauthorizedHandler?.();
    }
    throw new ApiError(errMsg, { status: res.status });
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
    skipUnauthorizedHandler: true,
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
    skipUnauthorizedHandler: true,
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

export async function clearReadNotificationsApi(
  token: string
): Promise<{ ok: true }> {
  return requestJson("/api/notifications", {
    method: "DELETE",
    token,
  });
}

export async function deleteNotificationApi(
  token: string,
  id: string
): Promise<{ ok: true }> {
  return requestJson(`/api/notifications?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
    token,
  });
}

export async function registerPushTokenApi(
  token: string,
  payload: {
    expo_push_token: string;
    platform: "ios" | "android";
    device_name: string;
  }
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
    skipUnauthorizedHandler: true,
    body: JSON.stringify(
      expoPushToken ? { expo_push_token: expoPushToken } : {}
    ),
  }).catch(() => {});
}

export async function updateUserPreferencesApi(
  token: string,
  patch: {
    theme_mode?: QaUserThemeMode;
    accent_color?: QaUserAccentColor;
    full_name?: string;
    job_title?: string;
  }
): Promise<{ ok: boolean; user?: QaUserPublic }> {
  return requestJson("/api/users/me", {
    method: "PATCH",
    token,
    body: JSON.stringify(patch),
  });
}

export async function updateThemePreferenceApi(
  token: string,
  themeMode: QaUserThemeMode
): Promise<{ ok: boolean; user?: QaUserPublic }> {
  return updateUserPreferencesApi(token, { theme_mode: themeMode });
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

export async function fetchCardChatMessages(
  token: string,
  cardId: string
): Promise<{ ok: true; messages: QaBoardCardMessage[] }> {
  return requestJson(`/api/boards/cards/${encodeURIComponent(cardId)}/chat`, {
    method: "GET",
    token,
  });
}

export async function sendCardChatText(
  token: string,
  cardId: string,
  body: string
): Promise<{ ok: true; message: QaBoardCardMessage }> {
  return requestJson(`/api/boards/cards/${encodeURIComponent(cardId)}/chat`, {
    method: "POST",
    token,
    body: JSON.stringify({ body }),
  });
}

export async function sendCardChatAudio(
  token: string,
  cardId: string,
  uri: string,
  durationSeconds: number
): Promise<{ ok: true; message: QaBoardCardMessage }> {
  const formData = new FormData();
  const extMatch = uri.match(/\.([a-z0-9]+)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : "m4a";
  const mime =
    ext === "webm"
      ? "audio/webm"
      : ext === "mp3"
        ? "audio/mpeg"
        : ext === "wav"
          ? "audio/wav"
          : "audio/mp4";

  formData.append("audio", {
    uri,
    name: `audio-${Date.now()}.${ext}`,
    type: mime,
  } as unknown as Blob);
  formData.append(
    "duration_seconds",
    String(Math.max(1, Math.round(durationSeconds || 1)))
  );

  return requestJson(`/api/boards/cards/${encodeURIComponent(cardId)}/chat`, {
    method: "POST",
    token,
    timeoutMs: UPLOAD_TIMEOUT_MS,
    body: formData,
  });
}

export async function deleteCardChatMessage(
  token: string,
  cardId: string,
  messageId: string
): Promise<{ ok: true }> {
  return requestJson(
    `/api/boards/cards/${encodeURIComponent(cardId)}/chat?messageId=${encodeURIComponent(
      messageId
    )}`,
    {
      method: "DELETE",
      token,
    }
  );
}
