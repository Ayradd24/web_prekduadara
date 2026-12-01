export const AUTH_TOKEN_KEY = 'prek_auth_token';
export const AUTH_USER_KEY = 'prek_auth_user';

function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);

  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  return Buffer.from(padded, 'base64').toString('utf-8');
}

/**
 * Validasi struktur JWT dan waktu kedaluwarsa (exp) di sisi klien / Next.js Proxy.
 * Verifikasi tanda tangan kriptografis tetap dilakukan oleh backend (/api/auth/me).
 */
export function isJwtTokenStructurallyValid(
  token: string | null | undefined
): boolean {
  if (!token || typeof token !== 'string') return false;

  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return false;
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as { exp?: unknown };
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
