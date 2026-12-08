import { NextResponse, type NextRequest } from "next/server";

const CORS_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
const CORS_HEADERS = "Content-Type, Authorization";
const EXPOSED_HEADERS = "Content-Disposition, X-Response-Time, Server-Timing, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining";

const RATE_WINDOW_MS = 60_000;
const AUTH_LIMIT_PER_MIN = 20;
const API_LIMIT_PER_MIN = 180;

interface RateBucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  _sticRateBuckets?: Map<string, RateBucket>;
};
const rateBuckets = globalForRateLimit._sticRateBuckets ?? new Map<string, RateBucket>();
globalForRateLimit._sticRateBuckets = rateBuckets;

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function checkRateLimit(request: NextRequest): {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
} | null {
  const { pathname } = request.nextUrl;
  if (request.method === "OPTIONS" || pathname === "/api/health" || pathname === "/api/tokens/terminal-stream") {
    return null;
  }

  const isAuthRoute = pathname === "/api/login" || pathname === "/api/student/login";
  const limit = isAuthRoute ? AUTH_LIMIT_PER_MIN : API_LIMIT_PER_MIN;
  const key = `${isAuthRoute ? "auth" : "api"}:${getClientIp(request)}`;
  const now = Date.now();

  if (rateBuckets.size > 2000) {
    for (const [bucketKey, bucket] of rateBuckets.entries()) {
      if (bucket.resetAt <= now) rateBuckets.delete(bucketKey);
    }
  }

  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { allowed: true, limit, remaining: limit - 1, retryAfterSeconds: Math.ceil(RATE_WINDOW_MS / 1000) };
  }

  existing.count += 1;
  const remaining = Math.max(0, limit - existing.count);
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  return {
    allowed: existing.count <= limit,
    limit,
    remaining,
    retryAfterSeconds,
  };
}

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
  const originAllowed = isOriginAllowed(origin, patterns);

  if (request.method === "OPTIONS") {
    const response = new NextResponse(null, { status: 204 });
    if (originAllowed) {
      applyCorsHeaders(response.headers, origin, allowWildcard);
    }
    return response;
  }

  const rate = checkRateLimit(request);
  if (rate && !rate.allowed) {
    const response = NextResponse.json(
      { detail: "Too many requests. Please wait a moment and try again." },
      { status: 429 }
    );
    response.headers.set("Retry-After", String(rate.retryAfterSeconds));
    response.headers.set("X-RateLimit-Limit", String(rate.limit));
    response.headers.set("X-RateLimit-Remaining", "0");
    if (originAllowed) {
      applyCorsHeaders(response.headers, origin, allowWildcard);
    }
    return response;
  }

  const response = NextResponse.next();
  if (rate) {
    response.headers.set("X-RateLimit-Limit", String(rate.limit));
    response.headers.set("X-RateLimit-Remaining", String(rate.remaining));
  }
  if (originAllowed) {
    applyCorsHeaders(response.headers, origin, allowWildcard);
  }
  return response;
}

export const config = {
  matcher: "/api/:path*",
};
