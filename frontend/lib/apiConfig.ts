/**
 * Resolves API URLs for both unified same-origin deployments (local dev / Docker)
 * and split deployments (e.g. UI on Vercel, API on Render via NEXT_PUBLIC_API_URL).
 */
function normalizeApiOrigin(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return trimmed.endsWith("/api") ? trimmed.slice(0, -4) : trimmed;
}

export const API_ORIGIN = normalizeApiOrigin(process.env.NEXT_PUBLIC_API_URL);
export const API_BASE = `${API_ORIGIN}/api`;

/**
 * Converts a relative `/api/...` path into an absolute backend URL when
 * `NEXT_PUBLIC_API_URL` is configured, or leaves it relative otherwise.
 */
export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/api/") || path === "/api") {
    return `${API_ORIGIN}${path}`;
  }
  return path;
}
