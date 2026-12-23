export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || "https://quality-max.vercel.app"
).replace(/\/+$/, "");

export const AUTH_TOKEN_STORAGE_KEY = "qmax_dev_auth_token_v1";
export const PUSH_TOKEN_STORAGE_KEY = "qmax_dev_push_token_v1";
export const USER_CACHE_STORAGE_KEY = "qmax_dev_user_cache_v1";
export const ACCENT_STORAGE_KEY = "qmax_dev_accent_v1";
export const THEME_STORAGE_KEY = "qmax_dev_theme_v1";
