import { AUTH_TOKEN_KEY } from './authToken';

const DEFAULT_API_BASE_URL = "https://prekduadara.ayradtermux.my.id";

export function normalizeApiBaseUrl(rawUrl?: string): string {
  const cleaned = (rawUrl || "")
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api$/i, "")
    .replace(/\/+$/, "");
  return cleaned || DEFAULT_API_BASE_URL;
}

export const API_BASE_URL = normalizeApiBaseUrl(
  process.env.NEXT_PUBLIC_API_URL
);

export function buildApiUrl(path: string): string {
  const cleanPath = path.trim().replace(/^\/+/, "");
  return cleanPath ? `${API_BASE_URL}/${cleanPath}` : API_BASE_URL;
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getAuthHeaders(
  extra: Record<string, string> = {}
): Record<string, string> {
  const token = getAuthToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}
