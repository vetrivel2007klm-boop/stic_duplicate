import "server-only";
import { Prisma } from "@prisma/client";

/** An error that is returned to the client as `{ detail }` with the given status. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

function isDatabaseUnavailable(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientInitializationError ||
    (error instanceof Error &&
      (error.message.includes("Can't reach database server") || error.message.includes("P1001")))
  );
}

/**
 * Runs a route handler body and converts thrown errors into the `{ detail }`
 * JSON shape the frontend expects. Unknown errors are logged and reported with
 * the route's fallback message instead of leaking internals.
 */
export async function handle(fallback: string, run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof HttpError) {
      return Response.json({ detail: error.message }, { status: error.status });
    }
    if (isDatabaseUnavailable(error)) {
      return Response.json(
        { detail: "Database is unavailable. Start PostgreSQL and try again." },
        { status: 503 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      // P2025: the record to update/delete does not exist. P2023: malformed id (e.g. not a UUID).
      if (error.code === "P2025") return Response.json({ detail: "Record not found" }, { status: 404 });
      if (error.code === "P2023") return Response.json({ detail: "Invalid identifier" }, { status: 400 });
    }
    console.error(`${fallback}:`, error);
    return Response.json({ detail: fallback }, { status: 500 });
  }
}

export type JsonBody = Record<string, unknown>;

/** Parses a JSON request body. An empty body is treated as `{}`, like express.json(). */
export async function readJson(request: Request): Promise<JsonBody> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as JsonBody) : {};
  } catch {
    throw new HttpError(400, "Request body must be valid JSON");
  }
}

export interface UploadedFile {
  buffer: Buffer;
  name: string;
  type: string;
  size: number;
}

/** Reads a single multipart file field (default `file`). Returns null when absent. */
export async function readUploadedFile(request: Request, field = "file"): Promise<UploadedFile | null> {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) return null;

  const form = await request.formData();
  const value = form.get(field);
  if (!value || typeof value === "string") return null;

  return {
    buffer: Buffer.from(await value.arrayBuffer()),
    name: value.name || "upload",
    type: value.type || "application/octet-stream",
    size: value.size,
  };
}

/** Returns a trimmed string for string/number input, otherwise undefined. */
export function str(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

/** Mirrors the legacy `x && String(x) !== 'NaN'` checks used for optional foreign keys. */
export function presentId(value: unknown): string | undefined {
  const text = str(value)?.trim();
  return text && text !== "NaN" ? text : undefined;
}

export function optionalInt(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) ? parsed : null;
}
