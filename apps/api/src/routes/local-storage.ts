import crypto from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Hono } from "hono";
import {
  assertContainedRealPath,
  computeLocalObjectEtag,
  getLocalStorageRoot,
  inferMimeFromPath,
  isLocalStorageDriver,
  localHead,
  normalizeLocalStorageKey,
  resolveSafeStoragePath,
  verifySignedLocalUploadParams,
  writeLocalSidecar,
} from "../lib/local-storage";

const PUBLIC_MEDIA_PREFIXES = [
  "projects/",
  "assets/",
  "users/",
  "generation-results/",
  "generation-prepared/",
  "generation-inputs/",
  "marketing/",
  "showcase/",
  "explore/",
  "brand-fonts/",
] as const;

const MUTABLE_MEDIA_PREFIXES = ["users/", "brand-fonts/"] as const;

const MAX_LOCAL_UPLOAD_BYTES = 512 * 1024 * 1024;
const ACTIVE_CONTENT_MIMES = new Set(["image/svg+xml", "text/html", "application/xhtml+xml"]);

function isAllowedPublicMediaKey(key: string): boolean {
  return PUBLIC_MEDIA_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function parseSingleByteRange(
  rangeHeader: string,
  fileSize: number,
): { start: number; end: number } | "invalid" {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return "invalid";
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return "invalid";

  if (!rawStart) {
    const suffixLength = Number.parseInt(rawEnd!, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return "invalid";
    const start = Math.max(fileSize - suffixLength, 0);
    return { start, end: fileSize - 1 };
  }

  const start = Number.parseInt(rawStart, 10);
  const end = rawEnd ? Math.min(Number.parseInt(rawEnd, 10), fileSize - 1) : fileSize - 1;
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= fileSize ||
    end < start
  ) {
    return "invalid";
  }
  return { start, end };
}

export function createLocalUploadRoute(sourceEnv: NodeJS.ProcessEnv = process.env): Hono {
  return new Hono().put("/upload", async (c) => {
    if (!isLocalStorageDriver(sourceEnv)) {
      return c.json(
        { success: false, error: { message: "Local storage is disabled", code: "NOT_FOUND" } },
        404,
      );
    }

    const verified = verifySignedLocalUploadParams(
      {
        key: c.req.query("key") ?? "",
        ct: c.req.query("ct") ?? "",
        exp: c.req.query("exp") ?? "",
        len: c.req.query("len"),
        sig: c.req.query("sig") ?? "",
      },
      sourceEnv,
    );

    if (!verified.valid) {
      return c.json(
        { success: false, error: { message: verified.reason, code: "FORBIDDEN" } },
        403,
      );
    }

    const bodyStream = c.req.raw.body;
    if (!bodyStream) {
      return c.json(
        { success: false, error: { message: "Empty upload body", code: "BAD_REQUEST" } },
        400,
      );
    }

    const maxBytes =
      verified.contentLength !== undefined
        ? Math.min(verified.contentLength, MAX_LOCAL_UPLOAD_BYTES)
        : MAX_LOCAL_UPLOAD_BYTES;

    const root = getLocalStorageRoot(sourceEnv);
    const targetPath = resolveSafeStoragePath(root, verified.key);
    await assertContainedRealPath(root, targetPath);
    await mkdir(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.tmp-${crypto.randomUUID()}`;

    let written = 0;
    try {
      const nodeReadable = Readable.fromWeb(bodyStream as import("node:stream/web").ReadableStream);
      const out = createWriteStream(tmpPath);
      nodeReadable.on("data", (chunk: Buffer) => {
        written += chunk.byteLength;
        if (written > maxBytes) {
          nodeReadable.destroy(new Error("PAYLOAD_TOO_LARGE"));
        }
      });
      await pipeline(nodeReadable, out);

      if (verified.contentLength !== undefined && written !== verified.contentLength) {
        await unlink(tmpPath).catch(() => undefined);
        return c.json(
          {
            success: false,
            error: {
              message: "Uploaded byte count does not match declared length",
              code: "BAD_REQUEST",
            },
          },
          400,
        );
      }

      await rename(tmpPath, targetPath);
      const info = await stat(targetPath);
      await writeLocalSidecar(root, verified.key, {
        contentType: verified.contentType,
        etag: computeLocalObjectEtag(info.size, info.mtimeMs),
      });
      return c.body(null, 200);
    } catch (error) {
      await unlink(tmpPath).catch(() => undefined);
      if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
        return c.json(
          {
            success: false,
            error: { message: "Upload exceeds allowed size", code: "PAYLOAD_TOO_LARGE" },
          },
          413,
        );
      }
      return c.json(
        { success: false, error: { message: "Failed to persist upload", code: "INTERNAL_ERROR" } },
        500,
      );
    }
  });
}

export function createLocalMediaRoute(sourceEnv: NodeJS.ProcessEnv = process.env): Hono {
  return new Hono().all("/*", async (c) => {
    if (!isLocalStorageDriver(sourceEnv)) {
      return c.notFound();
    }

    const method = c.req.method.toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      return c.text("Method Not Allowed", 405, { Allow: "GET, HEAD" });
    }

    const rawPath = c.req.path.replace(/^\/media\/?/, "");
    if (!rawPath) {
      return c.text("Forbidden", 403);
    }

    let key: string;
    try {
      const decoded = rawPath
        .split("/")
        .map((segment) => decodeURIComponent(segment))
        .join("/");
      key = normalizeLocalStorageKey(decoded);
    } catch {
      return c.text("Forbidden", 403);
    }

    if (!isAllowedPublicMediaKey(key)) {
      return c.text("Forbidden", 403);
    }

    const root = getLocalStorageRoot(sourceEnv);
    const targetPath = resolveSafeStoragePath(root, key);
    try {
      await assertContainedRealPath(root, targetPath);
    } catch {
      return c.text("Forbidden", 403);
    }
    let info: Awaited<ReturnType<typeof stat>>;
    try {
      info = await stat(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return c.notFound();
      }
      return c.text("Internal Server Error", 500);
    }
    if (!info.isFile()) {
      return c.notFound();
    }

    const head = await localHead(key, sourceEnv);
    const contentType = head?.contentType ?? inferMimeFromPath(targetPath);
    const etag = head?.etag;

    const isMutable = MUTABLE_MEDIA_PREFIXES.some((prefix) => key.startsWith(prefix));
    const baseHeaders: Record<string, string> = {
      "Accept-Ranges": "bytes",
      "Cache-Control": isMutable ? "private, no-cache" : "public, max-age=31536000, immutable",
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      ...(etag ? { ETag: etag } : {}),
    };
    if (ACTIVE_CONTENT_MIMES.has(contentType.toLowerCase().split(";")[0]?.trim() ?? "")) {
      baseHeaders["Content-Security-Policy"] = "sandbox";
    }

    if (etag && c.req.header("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: baseHeaders });
    }

    const rangeHeader = c.req.header("range");
    if (rangeHeader) {
      if (info.size === 0) {
        return new Response(null, {
          status: 416,
          headers: { ...baseHeaders, "Content-Range": "bytes */0" },
        });
      }
      const parsedRange = parseSingleByteRange(rangeHeader, info.size);
      if (parsedRange === "invalid") {
        return new Response(null, {
          status: 416,
          headers: { ...baseHeaders, "Content-Range": `bytes */${info.size}` },
        });
      }
      const { start, end } = parsedRange;
      const chunkLength = end - start + 1;
      const rangeHeaders = {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${info.size}`,
        "Content-Length": String(chunkLength),
      };
      if (method === "HEAD") {
        return new Response(null, { status: 206, headers: rangeHeaders });
      }
      const stream = Readable.toWeb(createReadStream(targetPath, { start, end })) as ReadableStream;
      return new Response(stream, { status: 206, headers: rangeHeaders });
    }

    const fullHeaders = {
      ...baseHeaders,
      "Content-Length": String(info.size),
    };
    if (method === "HEAD") {
      return new Response(null, { status: 200, headers: fullHeaders });
    }
    const stream = Readable.toWeb(createReadStream(targetPath)) as ReadableStream;
    return new Response(stream, { status: 200, headers: fullHeaders });
  });
}
