/**
 * Cloudflare R2 Storage Service
 * Uses AWS SDK v3 with S3-compatible API
 */

import type { Readable } from "node:stream";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { MEDIA_CANONICAL_CDN_HOST, MEDIA_CONSOLIDATED_BUCKET } from "@repo/shared";

// Presigned URL expiration time (seconds)
const PRESIGN_EXPIRATION = 30 * 60; // 30 minutes

/**
 * Lazy getters for R2 configuration
 * These read environment variables at call time, not at module load time
 */
function getR2Config() {
  return {
    accountId: process.env.R2_ACCOUNT_ID || "",
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
    bucketName: process.env.R2_BUCKET || MEDIA_CONSOLIDATED_BUCKET,
    cdnDomain: process.env.R2_CDN_DOMAIN || MEDIA_CANONICAL_CDN_HOST,
  };
}

/**
 * Check if R2 is configured
 */
export function isR2Configured(): boolean {
  const config = getR2Config();
  return !!(config.accountId && config.accessKeyId && config.secretAccessKey);
}

/**
 * Create R2 S3 client
 */
function createR2Client(): S3Client {
  const config = getR2Config();

  if (!config.accountId || !config.accessKeyId || !config.secretAccessKey) {
    throw new Error(
      "R2 is not configured. Please set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.",
    );
  }

  return new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

// Singleton client
let r2Client: S3Client | null = null;

function getR2Client(): S3Client {
  if (!r2Client) {
    r2Client = createR2Client();
  }
  return r2Client;
}

export interface UploadOptions {
  key: string;
  data: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
  cacheControl?: string;
  onlyIfAbsent?: boolean;
}

export interface UploadResult {
  key: string;
  url: string;
  size: number;
}

export interface R2HeadObjectResult {
  size: number;
  metadata?: Record<string, string>;
}

const IMMUTABLE_MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";

function defaultCacheControlForKey(key: string): string | undefined {
  if (key.startsWith("agent-logs/") || key.startsWith("generation-staging/")) {
    return undefined;
  }
  return IMMUTABLE_MEDIA_CACHE_CONTROL;
}

/**
 * Upload a file to R2 storage
 */
export async function uploadToR2(options: UploadOptions): Promise<UploadResult> {
  const client = getR2Client();
  const config = getR2Config();
  const cacheControl = options.cacheControl ?? defaultCacheControlForKey(options.key);

  const command = new PutObjectCommand({
    Bucket: resolveR2Bucket(options.key),
    Key: options.key,
    Body: options.data,
    ContentType: options.contentType,
    Metadata: options.metadata,
    ...(cacheControl ? { CacheControl: cacheControl } : {}),
    ...(options.onlyIfAbsent ? { IfNoneMatch: "*" } : {}),
  });

  try {
    await client.send(command);
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (!options.onlyIfAbsent || status !== 412) throw error;
  }

  // Generate CDN URL
  const url = `https://${config.cdnDomain}/${options.key}`;

  return {
    key: options.key,
    url,
    size: options.data.length,
  };
}

/**
 * Delete a file from R2 storage
 */
export async function deleteFromR2(key: string): Promise<void> {
  const client = getR2Client();

  const command = new DeleteObjectCommand({
    Bucket: resolveR2Bucket(key),
    Key: key,
  });

  await client.send(command, { abortSignal: AbortSignal.timeout(30_000) });
}

/**
 * Batch delete up to 1,000 objects per S3/R2 request, grouped by resolved bucket.
 */
export async function deleteManyFromR2(keys: readonly string[]): Promise<void> {
  const uniqueKeys = [...new Set(keys.filter(Boolean))];
  if (uniqueKeys.length === 0) return;
  if (uniqueKeys.length === 1) {
    await deleteFromR2(uniqueKeys[0]!);
    return;
  }
  const client = getR2Client();
  const byBucket = new Map<string, string[]>();
  for (const key of uniqueKeys) {
    const bucket = resolveR2Bucket(key);
    const list = byBucket.get(bucket);
    if (list) list.push(key);
    else byBucket.set(bucket, [key]);
  }
  const tasks: Promise<void>[] = [];
  for (const [bucket, bucketKeys] of byBucket) {
    for (let offset = 0; offset < bucketKeys.length; offset += 1000) {
      const chunk = bucketKeys.slice(offset, offset + 1000);
      tasks.push(
        client
          .send(
            new DeleteObjectsCommand({
              Bucket: bucket,
              Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true },
            }),
            { abortSignal: AbortSignal.timeout(30_000) },
          )
          .then((res) => {
            if (res.Errors && res.Errors.length > 0) {
              throw new Error(
                `R2 batch delete failed for ${res.Errors[0]?.Key}: ${res.Errors[0]?.Message}`,
              );
            }
          }),
      );
    }
  }
  await Promise.all(tasks);
}

/**
 * Copy an object within R2 (server-side, no data transfer through backend)
 */
export async function copyR2Object(sourceKey: string, destinationKey: string): Promise<string> {
  const client = getR2Client();
  const config = getR2Config();

  const command = new CopyObjectCommand({
    Bucket: config.bucketName,
    CopySource: `${resolveR2Bucket(sourceKey)}/${sourceKey}`,
    Key: destinationKey,
  });

  await client.send(command);

  return `https://${config.cdnDomain}/${destinationKey}`;
}

/**
 * Generate a signed URL for private access (GET)
 */
export async function getR2SignedUrl(key: string, expiresIn = PRESIGN_EXPIRATION): Promise<string> {
  const client = getR2Client();
  const config = getR2Config();

  const command = new GetObjectCommand({
    Bucket: config.bucketName,
    Key: key,
  });

  return getSignedUrl(client, command, { expiresIn });
}

export interface PresignedUploadResult {
  uploadUrl: string;
  cdnUrl: string;
  key: string;
  expiresIn: number;
}

/**
 * Generate a presigned URL for direct upload from client (PUT)
 * This allows frontend to upload directly to R2 without going through the backend
 */
export async function generateUploadUrl(
  key: string,
  contentType: string,
  expiresIn = PRESIGN_EXPIRATION,
  contentLength?: number,
): Promise<PresignedUploadResult> {
  const client = getR2Client();
  const config = getR2Config();

  const command = new PutObjectCommand({
    Bucket: config.bucketName,
    Key: key,
    ContentType: contentType,
    ...(contentLength !== undefined ? { ContentLength: contentLength } : {}),
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn });
  const cdnUrl = `https://${config.cdnDomain}/${key}`;

  return {
    uploadUrl,
    cdnUrl,
    key,
    expiresIn,
  };
}

/**
 * HEAD an R2 object. Returns null if the object does not exist.
 */
export async function headR2Object(key: string): Promise<R2HeadObjectResult | null> {
  if (!isR2Configured()) return null;
  const client = getR2Client();
  const config = getR2Config();
  try {
    const command = new HeadObjectCommand({ Bucket: config.bucketName, Key: key });
    const result = await client.send(command, { abortSignal: AbortSignal.timeout(30_000) });
    return {
      size: Number(result.ContentLength ?? 0),
      ...(result.Metadata ? { metadata: result.Metadata } : {}),
    };
  } catch (err: unknown) {
    // Primary: typed SDK error for HeadObject on a missing key.
    if (err instanceof NotFound) return null;
    // Fallback: untyped 404 (defense in depth in case R2 / SDK ever returns one).
    if (err && typeof err === "object" && "$metadata" in err) {
      const meta = (err as { $metadata?: { httpStatusCode?: number } }).$metadata;
      if (meta?.httpStatusCode === 404) return null;
    }
    throw err;
  }
}

/**
 * Check if a file exists in R2
 */
export async function existsInR2(key: string): Promise<boolean> {
  if (!isR2Configured()) {
    return false;
  }

  const client = getR2Client();
  const config = getR2Config();

  try {
    const command = new HeadObjectCommand({
      Bucket: config.bucketName,
      Key: key,
    });
    await client.send(command);
    return true;
  } catch {
    return false;
  }
}

/**
 * Generate a unique key for an image
 */
const IMAGE_EXT_BY_MIME: Record<string, string> = {
  "image/avif": "avif",
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function imageExtension(contentType: string): string {
  const extension = IMAGE_EXT_BY_MIME[contentType.toLowerCase()];
  if (!extension) {
    throw new Error(`Unsupported image content type: ${contentType}`);
  }
  return extension;
}

export function generateImageKey(_userId: string, projectId: string, contentType: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  return `projects/${projectId}/images/${timestamp}-${random}.${imageExtension(contentType)}`;
}

export function generateProjectlessImageKey(
  userId: string,
  taskId: string,
  contentType: string,
): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  return `users/${userId}/marketing-tools/${taskId}/images/${timestamp}-${random}.${imageExtension(
    contentType,
  )}`;
}

/**
 * Generate a unique R2 key for a user-uploaded video.
 * Extension is derived from contentType so clients can upload mp4/webm/mov.
 * (AI-generated video downloads use routes/ai-images/helpers.generateVideoKey,
 * which always produces .mp4.)
 */
const VIDEO_EXT_BY_MIME: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export function generateUploadedVideoKey(
  _userId: string,
  projectId: string,
  contentType: string,
): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  const ext = VIDEO_EXT_BY_MIME[contentType] ?? "mp4";
  return `projects/${projectId}/videos/${timestamp}-${random}.${ext}`;
}

/**
 * Generate a unique key for an asset
 */
export function generateAssetKey(userId: string, ext: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  return `assets/${userId}/${timestamp}-${random}.${ext}`;
}

/**
 * Read an object's body from R2 as a UTF-8 string.
 * Returns null when the object does not exist.
 */
export async function readR2Object(key: string): Promise<string | null> {
  if (!isR2Configured()) return null;
  const client = getR2Client();
  try {
    const command = new GetObjectCommand({ Bucket: resolveR2Bucket(key), Key: key });
    const result = await client.send(command);
    if (!result.Body) return null;
    return await result.Body.transformToString("utf-8");
  } catch (err: unknown) {
    if (err instanceof NotFound) return null;
    if (err && typeof err === "object" && "$metadata" in err) {
      const meta = (err as { $metadata?: { httpStatusCode?: number } }).$metadata;
      if (meta?.httpStatusCode === 404) return null;
    }
    throw err;
  }
}

/**
 * Choose the R2 bucket for a key. Workflow generation results and agent
 * diagnostic logs can live outside the API's default media bucket.
 */
export function resolveR2Bucket(key: string): string {
  const config = getR2Config();
  if (key.startsWith("generation-results/")) {
    return process.env.GENERATION_MEDIA_R2_BUCKET || config.bucketName;
  }
  if (key.startsWith("agent-logs/")) {
    return process.env.AGENT_LOG_R2_BUCKET || config.bucketName;
  }
  return config.bucketName;
}

/**
 * Upload a JSON document to R2 under the agent log bucket.
 * Uses AGENT_LOG_R2_BUCKET (falls back to R2_BUCKET) and returns the object key.
 */
export async function uploadAgentLogJson(input: {
  key: string;
  value: unknown;
}): Promise<{ key: string; size: number }> {
  const client = getR2Client();
  const body = JSON.stringify(input.value);
  const command = new PutObjectCommand({
    Bucket: resolveR2Bucket(input.key),
    Key: input.key,
    Body: Buffer.from(body, "utf-8"),
    ContentType: "application/json",
  });
  await client.send(command);
  return { key: input.key, size: Buffer.byteLength(body, "utf-8") };
}

/** Bounded authenticated binary read for resource validation and Agent image inspection. */
export async function readR2Bytes(
  key: string,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<Buffer> {
  signal?.throwIfAborted();
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(
    () => controller.abort(new DOMException("R2 read timed out", "TimeoutError")),
    30_000,
  );
  let body: Readable | undefined;
  let sizeError: Error | undefined;
  const destroyBody = () => body?.destroy();
  controller.signal.addEventListener("abort", destroyBody, { once: true });
  try {
    const result = await getR2Client().send(
      new GetObjectCommand({ Bucket: resolveR2Bucket(key), Key: key }),
      { abortSignal: controller.signal },
    );
    body = result.Body as Readable | undefined;
    if (controller.signal.aborted) destroyBody();
    controller.signal.throwIfAborted();
    if (!body) throw new Error("Uploaded object is empty");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of body as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > maxBytes) {
        sizeError = new Error("Uploaded image exceeds size limit");
        controller.abort();
        throw sizeError;
      }
      chunks.push(chunk);
    }
    controller.signal.throwIfAborted();
    if (size === 0) throw new Error("Uploaded object is empty");
    return Buffer.concat(chunks, size);
  } catch (error) {
    // Stream cleanup can replace the size or cancellation error with a connection error.
    if (sizeError) throw sizeError;
    controller.signal.throwIfAborted();
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
    controller.signal.removeEventListener("abort", destroyBody);
  }
}
