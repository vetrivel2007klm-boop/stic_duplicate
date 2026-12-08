import "server-only";
import fs from "fs";
import path from "path";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { appCache } from "./tokens/cache";

/**
 * Object storage over the S3 API. MinIO is used for local development and
 * Cloudflare R2 in production; only the STORAGE_* environment variables differ.
 * The bucket stays private: the database stores object keys, and the API hands
 * the browser short-lived signed URLs.
 */

export const STORAGE_DIRECTORIES = {
  OFFER_LETTERS: "offer_letters",
  SIGNED_OFFER_LETTERS: "signed_offer_letters",
  COMPLETION_CERTS: "completion_certificates",
  OD_LETTERS: "od_letters",
  PROJECT_DOCUMENTS: "project_documents",
} as const;

type StorageDirectory = (typeof STORAGE_DIRECTORIES)[keyof typeof STORAGE_DIRECTORIES];

interface StorageConfig {
  endpoint: string;
  publicEndpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  signedUrlTtlSeconds: number;
}

// Local MinIO defaults (docker-compose) so `npm run dev` works without extra setup.
const DEVELOPMENT_DEFAULTS: Record<string, string> = {
  STORAGE_ENDPOINT: "http://localhost:9000",
  STORAGE_BUCKET: "student-management",
  STORAGE_ACCESS_KEY_ID: "minioadmin",
  STORAGE_SECRET_ACCESS_KEY: "minioadmin",
};

function setting(name: string): string {
  const value = process.env[name]?.trim();
  if (value) return value;
  if (process.env.NODE_ENV !== "production" && DEVELOPMENT_DEFAULTS[name]) return DEVELOPMENT_DEFAULTS[name];
  throw new Error(`${name} must be set to use file storage.`);
}

function readConfig(): StorageConfig {
  const endpoint = setting("STORAGE_ENDPOINT");
  const ttl = Number.parseInt(process.env.STORAGE_SIGNED_URL_TTL_SECONDS || "", 10);
  return {
    endpoint,
    // Inside Docker the app reaches MinIO as http://minio:9000, but signed URLs
    // must use a host the browser can reach.
    publicEndpoint: process.env.STORAGE_PUBLIC_ENDPOINT?.trim() || endpoint,
    // R2 expects "auto"; MinIO accepts any region.
    region: process.env.STORAGE_REGION?.trim() || "us-east-1",
    bucket: setting("STORAGE_BUCKET"),
    accessKeyId: setting("STORAGE_ACCESS_KEY_ID"),
    secretAccessKey: setting("STORAGE_SECRET_ACCESS_KEY"),
    forcePathStyle: (process.env.STORAGE_FORCE_PATH_STYLE ?? "true").toLowerCase() !== "false",
    signedUrlTtlSeconds: Number.isFinite(ttl) && ttl > 0 ? ttl : 3600,
  };
}

function isLocalEndpoint(endpoint: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(endpoint);
}

function createClient(config: StorageConfig, endpoint: string): S3Client {
  return new S3Client({
    endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    maxAttempts: isLocalEndpoint(endpoint) ? 1 : 3,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    // Newer AWS SDKs add CRC checksums by default, which some S3-compatible stores reject.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

let storage: { config: StorageConfig; client: S3Client; signer: S3Client } | null = null;
let verifiedBucket: string | null = null;

async function ensureBucket(client: S3Client, bucket: string) {
  if (verifiedBucket === bucket) return;
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    verifiedBucket = bucket;
  } catch (err: unknown) {
    const status = (err as { $metadata?: { httpStatusCode?: number }; name?: string })?.$metadata?.httpStatusCode;
    const name = (err as { name?: string })?.name;
    if (status === 404 || name === "NotFound" || name === "NoSuchBucket") {
      await client.send(new CreateBucketCommand({ Bucket: bucket }));
      verifiedBucket = bucket;
    } else {
      throw err;
    }
  }
}

// Created lazily so builds and requests that never touch files don't need storage settings.
function getStorage() {
  if (!storage) {
    const config = readConfig();
    const client = createClient(config, config.endpoint);
    const signer = config.publicEndpoint === config.endpoint ? client : createClient(config, config.publicEndpoint);
    storage = { config, client, signer };
  }
  return storage;
}

export function getLocalUploadsRoot(): string {
  if (fs.existsSync(path.join(process.cwd(), "frontend", "package.json"))) {
    return path.join(process.cwd(), "frontend", ".local-uploads");
  }
  const standaloneUpTwo = path.resolve(process.cwd(), "..", "..");
  if (
    path.basename(process.cwd()) === "standalone" &&
    fs.existsSync(path.join(standaloneUpTwo, "package.json"))
  ) {
    return path.join(standaloneUpTwo, ".local-uploads");
  }
  return path.join(process.cwd(), ".local-uploads");
}

/** Uploads a file and returns its object key, which is what gets stored in the database. */
export async function uploadFile(
  directory: StorageDirectory,
  filename: string,
  body: Uint8Array,
  contentType = "application/pdf"
): Promise<string> {
  const safeName = path.basename(filename);
  const key = `${directory}/${safeName}`;
  const { client, config } = getStorage();
  try {
    await ensureBucket(client, config.bucket);
    await client.send(
      new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body, ContentType: contentType })
    );
    appCache.invalidateTags([`storage:${key}`]);
    return key;
  } catch (error) {
    if (process.env.NODE_ENV === "production" && !isLocalEndpoint(config.endpoint)) {
      throw error;
    }
    // Local fallback when local MinIO is stopped so uploads and document generation keep working.
    const targetDir = path.join(/*turbopackIgnore: true*/ getLocalUploadsRoot(), directory);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(/*turbopackIgnore: true*/ targetDir, safeName), body);
    console.warn(`MinIO unreachable; saved ${key} to local uploads.`);
    return `/api/storage/local/${key}`;
  }
}

/**
 * Older rows store full public MinIO URLs (http://host:9000/<bucket>/<key>);
 * newer rows store just the key. Returns the object key, or null for URLs we
 * can't map to the bucket (e.g. local-disk fallback).
 */
function toObjectKey(stored: string): string | null {
  if (stored.startsWith("/api/storage/local/")) return null;
  if (!/^https?:\/\//i.test(stored)) return stored.replace(/^\/+/, "");

  const { pathname } = new URL(stored);
  if (pathname.startsWith("/uploads/") || pathname.startsWith("/api/storage/local/")) return null;
  const [, ...keyParts] = pathname.replace(/^\/+/, "").split("/");
  return keyParts.length ? decodeURIComponent(keyParts.join("/")) : null;
}

/** Turns a stored file reference into a short-lived URL the browser can open. */
export async function fileUrl(stored: string | null | undefined): Promise<string | null> {
  if (!stored) return null;
  if (stored.startsWith("/api/storage/local/")) return stored;
  const key = toObjectKey(stored);
  if (!key) return stored;

  const { signer, config } = getStorage();
  const cacheKey = `signed-url:${config.bucket}:${key}`;
  return appCache.get(
    cacheKey,
    Math.min(600, Math.max(60, Math.floor(config.signedUrlTtlSeconds / 2))),
    () =>
      getSignedUrl(signer, new GetObjectCommand({ Bucket: config.bucket, Key: key }), {
        expiresIn: config.signedUrlTtlSeconds,
      }),
    [`storage:${key}`]
  );
}

interface InternshipFileColumns {
  ofrLtrUrl: string | null;
  signedOfferUrl?: string | null;
  odLtrUrl: string | null;
  compCertUrl: string | null;
  projectDocUrl: string | null;
}

/** Signs all document links on an internship in parallel. */
export async function internshipFileUrls(internship: InternshipFileColumns | null | undefined) {
  const [offer, signedOffer, od, cert, projectDoc] = await Promise.all([
    fileUrl(internship?.ofrLtrUrl),
    fileUrl(internship?.signedOfferUrl),
    fileUrl(internship?.odLtrUrl),
    fileUrl(internship?.compCertUrl),
    fileUrl(internship?.projectDocUrl),
  ]);
  return { offer, signedOffer, od, cert, projectDoc };
}

/** Best-effort removal of a previously stored file (local fallback or S3/Supabase object). */
export async function deleteFile(stored: string | null | undefined): Promise<void> {
  if (!stored) return;
  try {
    if (stored.startsWith("/api/storage/local/")) {
      const relative = stored.slice("/api/storage/local/".length).replace(/^\/+/, "");
      const root = path.resolve(/*turbopackIgnore: true*/ getLocalUploadsRoot());
      const target = path.resolve(/*turbopackIgnore: true*/ root, relative);
      if (target.startsWith(`${root}${path.sep}`) && fs.existsSync(/*turbopackIgnore: true*/ target)) {
        fs.unlinkSync(/*turbopackIgnore: true*/ target);
      }
      return;
    }

    const key = toObjectKey(stored);
    if (!key) return;
    const { client, config } = getStorage();
    await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    appCache.invalidateTags([`storage:${key}`]);
  } catch (err) {
    console.warn("Could not remove previous stored file:", stored, err);
  }
}
