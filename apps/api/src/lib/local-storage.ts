import crypto from "node:crypto";
import { constants, createReadStream } from "node:fs";
import {
  copyFile,
  link,
  mkdir,
  readFile,
  realpath,
  rename,
  rmdir,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { mediaCdnUrl } from "./media-url";
import type {
  PresignedUploadResult,
  R2ConditionalJsonResult,
  R2HeadObjectResult,
  UploadOptions,
  UploadResult,
} from "./r2";

const WINDOWS_RESERVED_NAMES = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i;
const META_DIR_NAME = ".meta";
const PRESIGN_EXPIRATION = 30 * 60;

const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  json: "application/json",
  txt: "text/plain; charset=utf-8",
  ttf: "font/ttf",
  otf: "font/otf",
  woff2: "font/woff2",
};

interface SidecarMetadata {
  contentType?: string;
  metadata?: Record<string, string>;
  etag?: string;
}

export function isLocalStorageDriver(sourceEnv: NodeJS.ProcessEnv = process.env): boolean {
  const driver = sourceEnv.STORAGE_DRIVER?.trim().toLowerCase();
  return driver === "fs" || driver === "local";
}

export function getLocalStorageRoot(sourceEnv: NodeJS.ProcessEnv = process.env): string {
  const root = sourceEnv.LOCAL_STORAGE_ROOT?.trim();
  if (!root) {
    throw new Error("LOCAL_STORAGE_ROOT must be set when STORAGE_DRIVER=fs");
  }
  return path.resolve(root);
}

export function isLocalStorageConfigured(sourceEnv: NodeJS.ProcessEnv = process.env): boolean {
  return isLocalStorageDriver(sourceEnv) && Boolean(sourceEnv.LOCAL_STORAGE_ROOT?.trim());
}

export function normalizeLocalStorageKey(rawKey: string): string {
  const key = rawKey.replace(/^\/+/, "");
  if (!key || key.includes("\0") || key.includes("\\")) {
    throw new Error("Invalid local storage key");
  }
  const segments = key.split("/");
  for (const segment of segments) {
    if (
      !segment ||
      segment === "." ||
      segment === ".." ||
      segment === META_DIR_NAME ||
      WINDOWS_RESERVED_NAMES.test(segment)
    ) {
      throw new Error("Invalid local storage key");
    }
  }
  return segments.join("/");
}

export function resolveSafeStoragePath(rootDir: string, rawKey: string): string {
  const normalizedRoot = path.resolve(rootDir);
  const safeKey = normalizeLocalStorageKey(rawKey);
  const target = path.resolve(normalizedRoot, safeKey);
  const relative = path.relative(normalizedRoot, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Storage path escapes root directory");
  }
  return target;
}

export async function assertContainedRealPath(rootDir: string, targetPath: string): Promise<void> {
  const realRoot = await realpath(rootDir).catch(() => path.resolve(rootDir));
  let probe = path.resolve(targetPath);
  while (true) {
    try {
      const realProbe = await realpath(probe);
      const rel = path.relative(realRoot, realProbe);
      if (rel.startsWith("..") || path.isAbsolute(rel)) {
        throw new Error("Storage symlink escapes root directory");
      }
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
      const parent = path.dirname(probe);
      if (parent === probe) return;
      probe = parent;
    }
  }
}

export function computeLocalObjectEtag(size: number, mtimeMs: number, sha256Hex?: string): string {
  if (sha256Hex) return `"${sha256Hex.slice(0, 32)}"`;
  return `"${crypto.createHash("sha256").update(`${size}:${mtimeMs}`).digest("hex").slice(0, 24)}"`;
}

export async function writeLocalSidecar(
  rootDir: string,
  key: string,
  meta: SidecarMetadata,
): Promise<void> {
  return writeSidecar(rootDir, key, meta);
}

function resolveMetaPath(rootDir: string, rawKey: string): string {
  const normalizedRoot = path.resolve(rootDir);
  const safeKey = normalizeLocalStorageKey(rawKey);
  return path.resolve(normalizedRoot, META_DIR_NAME, `${safeKey}.json`);
}

export function inferMimeFromPath(filePath: string): string {
  const ext = path.extname(filePath).slice(1).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

function computeEtag(size: number, mtimeMs: number, sha256Hex?: string): string {
  if (sha256Hex) return `"${sha256Hex.slice(0, 32)}"`;
  return `"${crypto.createHash("sha256").update(`${size}:${mtimeMs}`).digest("hex").slice(0, 24)}"`;
}

async function readSidecar(rootDir: string, key: string): Promise<SidecarMetadata | null> {
  try {
    const raw = await readFile(resolveMetaPath(rootDir, key), "utf8");
    return JSON.parse(raw) as SidecarMetadata;
  } catch {
    return null;
  }
}

async function writeSidecar(rootDir: string, key: string, meta: SidecarMetadata): Promise<void> {
  const metaPath = resolveMetaPath(rootDir, key);
  await mkdir(path.dirname(metaPath), { recursive: true });
  const tmpPath = `${metaPath}.tmp-${crypto.randomUUID()}`;
  await writeFile(tmpPath, JSON.stringify(meta), "utf8");
  await rename(tmpPath, metaPath);
}

async function cleanupEmptyParents(rootDir: string, filePath: string): Promise<void> {
  const normalizedRoot = path.resolve(rootDir);
  let current = path.dirname(filePath);
  while (current !== normalizedRoot && current.startsWith(`${normalizedRoot}${path.sep}`)) {
    try {
      await rmdir(current);
      current = path.dirname(current);
    } catch {
      break;
    }
  }
}

export async function ensureLocalStorageRoot(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const root = getLocalStorageRoot(sourceEnv);
  await mkdir(root, { recursive: true });
  await mkdir(path.join(root, META_DIR_NAME), { recursive: true });
  return root;
}

export async function localUpload(
  options: UploadOptions,
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<UploadResult> {
  const root = getLocalStorageRoot(sourceEnv);
  const targetPath = resolveSafeStoragePath(root, options.key);
  await assertContainedRealPath(root, targetPath);
  await mkdir(path.dirname(targetPath), { recursive: true });

  if (options.sha256Hex) {
    const actual = crypto.createHash("sha256").update(options.data).digest("hex");
    if (actual !== options.sha256Hex.toLowerCase()) {
      throw new Error("SHA-256 checksum mismatch for local storage upload");
    }
  }

  let created = true;
  const tmpPath = `${targetPath}.tmp-${crypto.randomUUID()}`;
  await writeFile(tmpPath, options.data);
  try {
    if (options.onlyIfAbsent) {
      try {
        await link(tmpPath, targetPath);
        await unlink(tmpPath).catch(() => undefined);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "EEXIST") {
          const existingStat = await stat(targetPath).catch(() => null);
          const existingMeta = await readSidecar(root, options.key);
          if (existingStat && existingStat.size === 0 && !existingMeta && options.data.length > 0) {
            await rename(tmpPath, targetPath);
          } else {
            created = false;
            await unlink(tmpPath).catch(() => undefined);
          }
        } else if (code === "EXDEV" || code === "EPERM" || code === "ENOSYS") {
          const existingStat = await stat(targetPath).catch(() => null);
          if (existingStat) {
            created = false;
            await unlink(tmpPath).catch(() => undefined);
          } else {
            await rename(tmpPath, targetPath);
          }
        } else {
          await unlink(tmpPath).catch(() => undefined);
          throw error;
        }
      }
    } else {
      await rename(tmpPath, targetPath);
    }
  } catch (error) {
    await unlink(tmpPath).catch(() => undefined);
    throw error;
  }

  if (created) {
    const info = await stat(targetPath);
    await writeSidecar(root, options.key, {
      contentType: options.contentType,
      metadata: options.metadata,
      etag: computeLocalObjectEtag(info.size, info.mtimeMs, options.sha256Hex),
    });
  }

  return {
    key: options.key,
    url: mediaCdnUrl(options.key),
    size: options.data.length,
    created,
  };
}

export async function localDelete(
  key: string,
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const root = getLocalStorageRoot(sourceEnv);
  const targetPath = resolveSafeStoragePath(root, key);
  await assertContainedRealPath(root, targetPath);
  const metaPath = resolveMetaPath(root, key);
  await unlink(targetPath).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== "ENOENT") throw err;
  });
  await unlink(metaPath).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== "ENOENT") throw err;
  });
  await cleanupEmptyParents(root, targetPath);
  await cleanupEmptyParents(path.join(root, META_DIR_NAME), metaPath);
}

export async function localDeleteMany(
  keys: readonly string[],
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const unique = [...new Set(keys.filter(Boolean))];
  await Promise.all(unique.map((key) => localDelete(key, sourceEnv)));
}

export async function localCopy(
  sourceKey: string,
  destinationKey: string,
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const root = getLocalStorageRoot(sourceEnv);
  const srcPath = resolveSafeStoragePath(root, sourceKey);
  const dstPath = resolveSafeStoragePath(root, destinationKey);
  await assertContainedRealPath(root, srcPath);
  await assertContainedRealPath(root, dstPath);
  await mkdir(path.dirname(dstPath), { recursive: true });
  const tmpDstPath = `${dstPath}.tmp-${crypto.randomUUID()}`;
  try {
    try {
      await copyFile(srcPath, tmpDstPath, constants.COPYFILE_FICLONE);
    } catch {
      await copyFile(srcPath, tmpDstPath);
    }
    const srcMeta = await readSidecar(root, sourceKey);
    if (srcMeta) {
      await writeSidecar(root, destinationKey, srcMeta);
    }
    await rename(tmpDstPath, dstPath);
  } catch (error) {
    await unlink(tmpDstPath).catch(() => undefined);
    throw error;
  }
  return mediaCdnUrl(destinationKey);
}

export async function localHead(
  key: string,
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<R2HeadObjectResult | null> {
  if (!isLocalStorageConfigured(sourceEnv)) return null;
  const root = getLocalStorageRoot(sourceEnv);
  const targetPath = resolveSafeStoragePath(root, key);
  await assertContainedRealPath(root, targetPath);
  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(targetPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
  if (!info.isFile()) return null;
  const sidecar = await readSidecar(root, key);
  return {
    size: info.size,
    ...(sidecar?.metadata ? { metadata: sidecar.metadata } : {}),
    contentType: sidecar?.contentType ?? inferMimeFromPath(targetPath),
    etag: sidecar?.etag ?? computeEtag(info.size, info.mtimeMs),
  };
}

export async function localExists(
  key: string,
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  return (await localHead(key, sourceEnv)) !== null;
}

export async function localReadBytes(
  key: string,
  maxBytes: number,
  signal?: AbortSignal,
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<Buffer> {
  signal?.throwIfAborted();
  const root = getLocalStorageRoot(sourceEnv);
  const targetPath = resolveSafeStoragePath(root, key);
  await assertContainedRealPath(root, targetPath);
  const info = await stat(targetPath);
  if (info.size === 0) throw new Error("Uploaded object is empty");
  if (info.size > maxBytes) throw new Error("Uploaded image exceeds size limit");

  return new Promise<Buffer>((resolve, reject) => {
    const stream = createReadStream(targetPath);
    const chunks: Buffer[] = [];
    let total = 0;

    const onAbort = () => {
      stream.destroy();
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    stream.on("data", (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.byteLength;
      if (total > maxBytes) {
        stream.destroy();
        reject(new Error("Uploaded image exceeds size limit"));
        return;
      }
      chunks.push(buf);
    });
    stream.on("error", (err) => {
      signal?.removeEventListener("abort", onAbort);
      reject(err);
    });
    stream.on("end", () => {
      signal?.removeEventListener("abort", onAbort);
      resolve(Buffer.concat(chunks, total));
    });
  });
}

export async function localReadText(
  key: string,
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<string | null> {
  if (!isLocalStorageConfigured(sourceEnv)) return null;
  const root = getLocalStorageRoot(sourceEnv);
  const targetPath = resolveSafeStoragePath(root, key);
  await assertContainedRealPath(root, targetPath);
  try {
    return await readFile(targetPath, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export async function localReadJsonConditional(
  input: {
    key: string;
    ifNoneMatch?: string;
    maxBytes: number;
    timeoutMs: number;
  },
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<R2ConditionalJsonResult> {
  const head = await localHead(input.key, sourceEnv);
  if (!head) return { status: "not_found" };
  if (input.ifNoneMatch && head.etag && input.ifNoneMatch === head.etag) {
    return { status: "not_modified", etag: head.etag };
  }
  const bytes = await localReadBytes(input.key, input.maxBytes, undefined, sourceEnv);
  return { status: "ok", text: bytes.toString("utf8"), etag: head.etag };
}

export async function localUploadJson(
  input: { key: string; value: unknown },
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Promise<{ key: string; size: number }> {
  const body = Buffer.from(JSON.stringify(input.value), "utf8");
  await localUpload({ key: input.key, data: body, contentType: "application/json" }, sourceEnv);
  return { key: input.key, size: body.byteLength };
}

function getSigningSecret(sourceEnv: NodeJS.ProcessEnv = process.env): string {
  const secret =
    sourceEnv.LOCAL_UPLOAD_SIGNING_SECRET?.trim() || sourceEnv.BETTER_AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET or LOCAL_UPLOAD_SIGNING_SECRET must be set");
  }
  return secret;
}

function signUploadPayload(
  payload: { key: string; contentType: string; expiresAt: number; contentLength?: number },
  secret: string,
): string {
  const canonical = `${payload.key}\n${payload.contentType}\n${payload.expiresAt}\n${payload.contentLength ?? ""}`;
  return crypto.createHmac("sha256", secret).update(canonical).digest("base64url");
}

function getLocalApiOrigin(sourceEnv: NodeJS.ProcessEnv = process.env): string {
  const explicit =
    sourceEnv.S3_PRESIGN_ENDPOINT?.trim() ||
    sourceEnv.BETTER_AUTH_URL?.trim() ||
    sourceEnv.FRONTEND_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const port = sourceEnv.PORT?.trim() || "3000";
  return `http://127.0.0.1:${port}`;
}

export function createSignedLocalUploadUrl(
  key: string,
  contentType: string,
  expiresIn = PRESIGN_EXPIRATION,
  contentLength?: number,
  sourceEnv: NodeJS.ProcessEnv = process.env,
): PresignedUploadResult {
  const safeKey = normalizeLocalStorageKey(key);
  const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
  const sig = signUploadPayload(
    { key: safeKey, contentType, expiresAt, contentLength },
    getSigningSecret(sourceEnv),
  );
  const url = new URL("/api/local-storage/upload", `${getLocalApiOrigin(sourceEnv)}/`);
  url.searchParams.set("key", safeKey);
  url.searchParams.set("ct", contentType);
  url.searchParams.set("exp", String(expiresAt));
  if (contentLength !== undefined) {
    url.searchParams.set("len", String(contentLength));
  }
  url.searchParams.set("sig", sig);
  return {
    uploadUrl: url.toString(),
    cdnUrl: mediaCdnUrl(safeKey),
    key: safeKey,
    expiresIn,
  };
}

export function verifySignedLocalUploadParams(
  params: { key: string; ct: string; exp: string; len?: string; sig: string },
  sourceEnv: NodeJS.ProcessEnv = process.env,
):
  | { valid: true; key: string; contentType: string; contentLength?: number }
  | { valid: false; reason: string } {
  let safeKey: string;
  try {
    safeKey = normalizeLocalStorageKey(params.key);
  } catch {
    return { valid: false, reason: "Invalid upload key" };
  }
  const expiresAt = Number.parseInt(params.exp, 10);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return { valid: false, reason: "Upload URL expired" };
  }
  const contentLength =
    params.len !== undefined && params.len !== "" ? Number.parseInt(params.len, 10) : undefined;
  if (contentLength !== undefined && (!Number.isFinite(contentLength) || contentLength < 0)) {
    return { valid: false, reason: "Invalid content length" };
  }
  const expected = signUploadPayload(
    { key: safeKey, contentType: params.ct, expiresAt, contentLength },
    getSigningSecret(sourceEnv),
  );
  const a = Buffer.from(params.sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "Invalid upload signature" };
  }
  return { valid: true, key: safeKey, contentType: params.ct, contentLength };
}
