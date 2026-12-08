import { NextResponse, type NextRequest } from "next/server";

const CORS_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
const CORS_HEADERS = "Content-Type, Authorization";
const EXPOSED_HEADERS = "Content-Disposition";

function getAllowedPatterns(): string[] {
  const raw = [
    process.env.ALLOWED_ORIGINS,
    process.env.APP_URL,
    process.env.FRONTEND_URL,
  ]
    .filter(Boolean)
    .join(",");

  return raw
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

function isOriginAllowed(origin: string, patterns: string[]): boolean {
  if (!origin || patterns.length === 0) return false;
  const normalizedOrigin = origin.replace(/\/+$/, "");

  for (const pattern of patterns) {
    if (pattern === "*") return true;
    if (pattern === normalizedOrigin) return true;

    // Support wildcard subdomains such as "https://*.vercel.app"
    if (pattern.includes("*")) {
      const escaped = pattern
        .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\\\*/g, "[^/]+");
      if (new RegExp(`^${escaped}$`, "i").test(normalizedOrigin)) {
        return true;
      }
    }
  }
  return false;
}

function applyCorsHeaders(headers: Headers, origin: string, allowWildcard: boolean) {
  headers.set("Access-Control-Allow-Origin", allowWildcard ? "*" : origin);
  headers.set("Access-Control-Allow-Methods", CORS_METHODS);
  headers.set("Access-Control-Allow-Headers", CORS_HEADERS);
  headers.set("Access-Control-Expose-Headers", EXPOSED_HEADERS);
  headers.set("Access-Control-Max-Age", "86400");
  if (!allowWildcard) {
    headers.set("Vary", "Origin");
  }
}

export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin") ?? "";
  const patterns = getAllowedPatterns();
  const allowWildcard = patterns.includes("*");
  const allowed = isOriginAllowed(origin, patterns);

  if (request.method === "OPTIONS") {
    const response = new NextResponse(null, { status: 204 });
    if (allowed) {
      applyCorsHeaders(response.headers, origin, allowWildcard);
    }
    return response;
  }

  const response = NextResponse.next();
  if (allowed) {
    applyCorsHeaders(response.headers, origin, allowWildcard);
  }
  return response;
}

export const config = {
  matcher: "/api/:path*",
};
