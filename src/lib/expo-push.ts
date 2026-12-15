import { serverDb } from "./auth";

export interface ExpoPushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

const EXPO_TOKEN_REGEX = /^Expo(nent)?PushToken\[.+\]$/;
const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";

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

    const tokens = Array.from(
      new Set(
        data
          .map((row) =>
            typeof row.expo_push_token === "string"
              ? row.expo_push_token.trim()
              : ""
          )
          .filter((t) => EXPO_TOKEN_REGEX.test(t))
      )
    );

    if (tokens.length === 0) return { sent: 0 };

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

      const res = await fetch(EXPO_PUSH_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk),
      });

      if (res.ok) {
        sent += chunk.length;
      }
    }

    return { sent };
  } catch {
    return { sent: 0 };
  }
}
