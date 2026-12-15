export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || "https://quality-max.vercel.app"
).replace(/\/+$/, "");

export const AUTH_TOKEN_STORAGE_KEY = "qmax_dev_auth_token_v1";
export const PUSH_TOKEN_STORAGE_KEY = "qmax_dev_push_token_v1";
