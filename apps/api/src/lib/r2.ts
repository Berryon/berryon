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
import {
  createSignedLocalUploadUrl,
  isLocalStorageConfigured,
  isLocalStorageDriver,
  localCopy,
  localDelete,
  localDeleteMany,
  localExists,
  localHead,
  localReadBytes,
  localReadJsonConditional,
  localReadText,
  localUpload,
  localUploadJson,
} from "./local-storage";
import { mediaCdnUrl } from "./media-url";

// Presigned URL expiration time (seconds)
const PRESIGN_EXPIRATION = 30 * 60; // 30 minutes

/**
 * Lazy getters for R2 / S3-compatible configuration
 * These read environment variables at call time, not at module load time
 */
function getR2Config() {
  const s3Endpoint = process.env.S3_ENDPOINT?.trim() || "";
  const s3PresignEndpoint = process.env.S3_PRESIGN_ENDPOINT?.trim() || "";
  const s3AccessKeyId = process.env.S3_ACCESS_KEY_ID?.trim() || "";
  const s3SecretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim() || "";
  const s3BucketName = process.env.S3_BUCKET_NAME?.trim() || "";
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE === "true";

  if (s3Endpoint) {
    return {
      mode: "s3-compatible" as const,
      accountId: process.env.R2_ACCOUNT_ID || "",
      endpoint: s3Endpoint,
      presignEndpoint: s3PresignEndpoint || s3Endpoint,
      accessKeyId: s3AccessKeyId || process.env.R2_ACCESS_KEY_ID || "",
      secretAccessKey: s3SecretAccessKey || process.env.R2_SECRET_ACCESS_KEY || "",
      bucketName: s3BucketName || process.env.R2_BUCKET || MEDIA_CONSOLIDATED_BUCKET,
      region: process.env.S3_REGION?.trim() || "us-east-1",
      forcePathStyle,
      cdnDomain: process.env.R2_CDN_DOMAIN || MEDIA_CANONICAL_CDN_HOST,
    };
  }

  const accountId = process.env.R2_ACCOUNT_ID || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || s3AccessKeyId;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || s3SecretAccessKey;
  const endpoint = accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "";
  return {
    mode: accountId && accessKeyId && secretAccessKey ? ("r2" as const) : ("unconfigured" as const),
    accountId,
    endpoint,
    presignEndpoint: s3PresignEndpoint || endpoint,
    accessKeyId,
    secretAccessKey,
    bucketName: process.env.R2_BUCKET || s3BucketName || MEDIA_CONSOLIDATED_BUCKET,
    region: "auto",
    forcePathStyle: false,
    cdnDomain: process.env.R2_CDN_DOMAIN || MEDIA_CANONICAL_CDN_HOST,
  };
}

export function getStorageMode(): "r2" | "s3-compatible" | "fs" | "unconfigured" {
  if (isLocalStorageDriver()) {
    return isLocalStorageConfigured() ? "fs" : "unconfigured";
  }
  const config = getR2Config();
  if (!config.endpoint || !config.accessKeyId || !config.secretAccessKey) {
    return "unconfigured";
  }
  return config.mode;
}

export function getPublicUrl(key: string): string {
  return mediaCdnUrl(key);
}

/**
 * Check if R2, generic S3, or local filesystem storage is configured
 */
export function isR2Configured(): boolean {
  if (isLocalStorageDriver()) {
    return isLocalStorageConfigured();
  }
  const config = getR2Config();
  return !!(config.endpoint && config.accessKeyId && config.secretAccessKey);
}

function createR2Client(endpointOverride?: string, streaming = false): S3Client {
  const config = getR2Config();
  const endpoint = endpointOverride || config.endpoint;

  if (!endpoint || !config.accessKeyId || !config.secretAccessKey) {
    throw new Error(
      "Object storage is not configured. Set R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY or S3_ENDPOINT/S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY.",
    );
  }

  return new S3Client({
    ...(streaming ? { requestChecksumCalculation: "WHEN_REQUIRED" as const, maxAttempts: 1 } : {}),
    region: config.region,
    endpoint,
    ...(config.forcePathStyle ? { forcePathStyle: true } : {}),
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

// Singleton clients keyed by configuration so env changes in tests reinitialize cleanly.
let r2Client: S3Client | null = null;
let r2ClientConfigKey = "";
let presignClient: S3Client | null = null;
let presignClientConfigKey = "";

export function resetR2Clients(): void {
  r2Client = null;
  r2ClientConfigKey = "";
  presignClient = null;
  presignClientConfigKey = "";
}

function getR2Client(): S3Client {
  const config = getR2Config();
  const nextKey = `${config.endpoint}|${config.region}|${config.forcePathStyle}|${config.accessKeyId}|${config.secretAccessKey}`;
  if (!r2Client || r2ClientConfigKey !== nextKey) {
    r2Client = createR2Client(config.endpoint);
    r2ClientConfigKey = nextKey;
  }
  return r2Client;
}

function getPresignR2Client(): S3Client {
  const config = getR2Config();
  if (!config.presignEndpoint || config.presignEndpoint === config.endpoint) {
    return getR2Client();
  }
  const nextKey = `${config.presignEndpoint}|${config.region}|${config.forcePathStyle}|${config.accessKeyId}|${config.secretAccessKey}`;
  if (!presignClient || presignClientConfigKey !== nextKey) {
    presignClient = createR2Client(config.presignEndpoint);
    presignClientConfigKey = nextKey;
  }
  return presignClient;
}

export interface UploadOptions {
  key: string;
  data: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
  cacheControl?: string;
  onlyIfAbsent?: boolean;
  /** Optional lowercase hex SHA-256 digest forwarded to R2 as ChecksumSHA256. */
  sha256Hex?: string;
}

export interface UploadResult {
  key: string;
  url: string;
  size: number;
  created?: boolean;
}

export interface R2HeadObjectResult {
  size: number;
  metadata?: Record<string, string>;
  contentType?: string;
  etag?: string;
}

const IMMUTABLE_MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";

function defaultCacheControlForKey(key: string): string | undefined {
  if (
    key.startsWith("agent-logs/") ||
    key.startsWith("generation-staging/") ||
    key.startsWith("pricing-tariffs/")
  ) {
    return undefined;
  }
  return IMMUTABLE_MEDIA_CACHE_CONTROL;
}

export async function uploadToR2(options: UploadOptions): Promise<UploadResult> {
  if (isLocalStorageDriver()) {
    return localUpload(options);
  }
  const client = getR2Client();
  const cacheControl = options.cacheControl ?? defaultCacheControlForKey(options.key);

  const command = new PutObjectCommand({
    Bucket: resolveR2Bucket(options.key),
    Key: options.key,
    Body: options.data,
    ContentType: options.contentType,
    Metadata: options.metadata,
    ...(cacheControl ? { CacheControl: cacheControl } : {}),
    ...(options.onlyIfAbsent ? { IfNoneMatch: "*" } : {}),
    ...(options.sha256Hex
      ? { ChecksumSHA256: Buffer.from(options.sha256Hex, "hex").toString("base64") }
      : {}),
  });

  let created = true;
  try {
    await client.send(command);
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (!options.onlyIfAbsent || status !== 412) throw error;
    created = false;
  }

  const url = getPublicUrl(options.key);

  return {
    key: options.key,
    url,
    size: options.data.length,
    created,
  };
}

export async function uploadStreamToR2(
  key: string,
  body: Readable,
  contentType: string,
  size: number,
  abortSignal: AbortSignal,
): Promise<boolean> {
  const client = createR2Client(undefined, true);
  try {
    await client.send(
      new PutObjectCommand({
        Bucket: resolveR2Bucket(key),
        Key: key,
        Body: body,
        ContentLength: size,
        ContentType: contentType,
        IfNoneMatch: "*",
      }),
      { abortSignal },
    );
    return true;
  } catch (error) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 412)
      return false;
    throw error;
  } finally {
    client.destroy();
  }
}

export async function deleteFromR2(key: string): Promise<void> {
  if (isLocalStorageDriver()) {
    return localDelete(key);
  }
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
  if (isLocalStorageDriver()) {
    return localDeleteMany(keys);
  }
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
  if (isLocalStorageDriver()) {
    return localCopy(sourceKey, destinationKey);
  }
  const client = getR2Client();
  const config = getR2Config();

  const command = new CopyObjectCommand({
    Bucket: config.bucketName,
    CopySource: `${resolveR2Bucket(sourceKey)}/${sourceKey}`,
    Key: destinationKey,
  });

  await client.send(command);

  return getPublicUrl(destinationKey);
}

/**
 * Generate a signed URL for private access (GET)
 */
export async function getR2SignedUrl(key: string, expiresIn = PRESIGN_EXPIRATION): Promise<string> {
  if (isLocalStorageDriver()) {
    return getPublicUrl(key);
  }
  const client = getPresignR2Client();

  const command = new GetObjectCommand({
    Bucket: resolveR2Bucket(key),
    Key: key,
  });

  return getSignedUrl(client, command, { expiresIn });
}

/** Alias for generating a presigned download URL using the presign-capable S3 client. */
export async function generateDownloadUrl(
  key: string,
  expiresIn = PRESIGN_EXPIRATION,
): Promise<string> {
  return getR2SignedUrl(key, expiresIn);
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
  if (isLocalStorageDriver()) {
    return createSignedLocalUploadUrl(key, contentType, expiresIn, contentLength);
  }
  const client = getPresignR2Client();

  const command = new PutObjectCommand({
    Bucket: resolveR2Bucket(key),
    Key: key,
    ContentType: contentType,
    ...(contentLength !== undefined ? { ContentLength: contentLength } : {}),
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn });
  const cdnUrl = getPublicUrl(key);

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
  if (isLocalStorageDriver()) {
    return localHead(key);
  }
  if (!isR2Configured()) return null;
  const client = getR2Client();
  const config = getR2Config();
  try {
    const command = new HeadObjectCommand({ Bucket: config.bucketName, Key: key });
    const result = await client.send(command, { abortSignal: AbortSignal.timeout(30_000) });
    return {
      size: Number(result.ContentLength ?? 0),
      ...(result.Metadata ? { metadata: result.Metadata } : {}),
      ...(result.ContentType ? { contentType: result.ContentType } : {}),
      ...(result.ETag ? { etag: result.ETag } : {}),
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

export async function existsInR2(key: string): Promise<boolean> {
  if (isLocalStorageDriver()) {
    return localExists(key);
  }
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

const IMAGE_EXT_BY_MIME: Record<string, string> = {
  "image/avif": "avif",
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/svg+xml": "svg",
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
  if (isLocalStorageDriver()) {
    return localReadText(key);
  }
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
  if (key.startsWith("pricing-tariffs/")) {
    const bucket = process.env.PRICING_TARIFF_R2_BUCKET?.trim();
    if (!bucket) throw new Error("Missing PRICING_TARIFF_R2_BUCKET");
    return bucket;
  }
  const config = getR2Config();
  if (process.env.S3_ENDPOINT?.trim()) {
    return config.bucketName;
  }
  if (key.startsWith("generation-results/")) {
    return process.env.GENERATION_MEDIA_R2_BUCKET || config.bucketName;
  }
  if (key.startsWith("agent-logs/")) {
    return process.env.AGENT_LOG_R2_BUCKET || config.bucketName;
  }
  return config.bucketName;
}

export type R2ConditionalJsonResult =
  | { status: "not_modified"; etag?: string }
  | { status: "not_found" }
  | { status: "ok"; text: string; etag?: string };

export async function readR2JsonConditional(input: {
  key: string;
  ifNoneMatch?: string;
  maxBytes: number;
  timeoutMs: number;
}): Promise<R2ConditionalJsonResult> {
  if (isLocalStorageDriver()) {
    return localReadJsonConditional(input);
  }
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException("R2 read timed out", "TimeoutError")),
    input.timeoutMs,
  );
  let body: Readable | undefined;
  try {
    const result = await getR2Client().send(
      new GetObjectCommand({
        Bucket: resolveR2Bucket(input.key),
        Key: input.key,
        IfNoneMatch: input.ifNoneMatch,
      }),
      { abortSignal: controller.signal },
    );
    body = result.Body as Readable | undefined;
    if (!body) throw new Error("Pricing tariff object is empty");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of body as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > input.maxBytes) {
        controller.abort();
        throw new Error("Pricing tariff object exceeds size limit");
      }
      chunks.push(chunk);
    }
    return {
      status: "ok",
      text: Buffer.concat(chunks, size).toString("utf8"),
      etag: result.ETag,
    };
  } catch (error) {
    const err = error as {
      name?: string;
      Code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    if (err.$metadata?.httpStatusCode === 304) {
      return { status: "not_modified", etag: input.ifNoneMatch };
    }
    if (
      error instanceof NotFound ||
      err.name === "NoSuchKey" ||
      err.name === "NotFound" ||
      err.Code === "NoSuchKey" ||
      err.$metadata?.httpStatusCode === 404
    ) {
      return { status: "not_found" };
    }
    throw error;
  } finally {
    body?.destroy();
    clearTimeout(timer);
  }
}

/**
 * Upload a JSON document to R2 under the agent log bucket.
 * Uses AGENT_LOG_R2_BUCKET (falls back to R2_BUCKET) and returns the object key.
 */
export async function uploadAgentLogJson(input: {
  key: string;
  value: unknown;
}): Promise<{ key: string; size: number }> {
  if (isLocalStorageDriver()) {
    return localUploadJson(input);
  }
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
  if (isLocalStorageDriver()) {
    return localReadBytes(key, maxBytes, signal);
  }
  signal?.throwIfAborted();
  return readS3Bytes(getR2Client(), resolveR2Bucket(key), key, maxBytes, signal);
}

export async function readS3Bytes(
  client: S3Client,
  bucket: string,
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
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), {
      abortSignal: controller.signal,
    });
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

export async function streamReviewMedia(
  key: string,
  range: string | undefined,
  signal: AbortSignal,
): Promise<Response | null> {
  const result = await getR2Client().send(
    new GetObjectCommand({ Bucket: resolveR2Bucket(key), Key: key, Range: range }),
    { abortSignal: signal },
  );
  const mime = result.ContentType?.split(";")[0]?.trim().toLowerCase();
  if (!result.Body || !mime || !isReviewMediaType(mime)) {
    (result.Body as Readable | undefined)?.destroy();
    return null;
  }
  const headers = new Headers({
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store, no-transform",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  if (result.ContentLength !== undefined)
    headers.set("Content-Length", String(result.ContentLength));
  if (result.ContentRange) headers.set("Content-Range", result.ContentRange);
  return new Response(result.Body.transformToWebStream(), {
    status: result.ContentRange ? 206 : 200,
    headers,
  });
}

export function isReviewMediaType(mime: string) {
  return /^(image\/(png|jpg|jpeg|gif|webp|avif)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp3|mp4|wav|x-wav|aac|ogg|webm|flac|x-m4a))$/.test(
    mime,
  );
}
