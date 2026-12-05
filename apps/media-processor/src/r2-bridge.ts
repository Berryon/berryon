import { verifyBridgeCapability } from "./capability.js";
import {
  CAPABILITY_HEADER,
  LOCAL_READ_HEADER,
  type MaterializeArtifact,
  type MaterializeMetadata,
  parseMaterializeArtifact,
  parseMaterializeMetadata,
} from "./contracts.js";
import { MediaProcessorTimeoutError, withDeadline } from "./deadline.js";
import { isResultKey } from "./policy.js";

const MAX_DEFAULT_UPLOAD_BYTES = 96 * 1024 * 1024;

type BridgeEnv = {
  LOCAL_COMPOSITION_SESSION?: string;
  MEDIA_BUCKET: Pick<R2Bucket, "get" | "head"> & {
    put(key: string, bytes: ArrayBuffer, options: R2PutOptions): Promise<R2Object | null>;
  };
  R2_BRIDGE_SECRET?: string;
  MEDIA_MAX_OUTPUT_BYTES?: string;
};

function response(status: number, body?: BodyInit, headers?: HeadersInit): Response {
  return new Response(body, { status, headers });
}

function parseKey(request: Request): string | null {
  const url = new URL(request.url);
  if (url.search || url.hash) return null;
  const rawPath = url.pathname.slice(1);
  if (!rawPath || rawPath.includes("\\")) return null;
  if (rawPath.split("/").some((part) => part === "" || part === "." || part === "..")) return null;

  let key: string;
  try {
    key = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  return isResultKey(key) ? key : null;
}

function maxUploadBytes(env: BridgeEnv): number {
  const parsed = Number(env.MEDIA_MAX_OUTPUT_BYTES);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : MAX_DEFAULT_UPLOAD_BYTES;
}

function boundedStream(
  body: ReadableStream<Uint8Array>,
  limit: number,
  expectedLength?: number,
  signal?: AbortSignal,
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let received = 0;
  const cancelOnAbort = () => {
    void reader.cancel("R2 upload timed out").catch(() => undefined);
  };
  signal?.throwIfAborted();
  signal?.addEventListener("abort", cancelOnAbort, { once: true });
  return new ReadableStream({
    async pull(controller) {
      const next = await reader.read();
      if (next.done) {
        signal?.removeEventListener("abort", cancelOnAbort);
        if (expectedLength !== undefined && received !== expectedLength) {
          controller.error(new Error("R2 upload length does not match content-length"));
          return;
        }
        controller.close();
        return;
      }
      received += next.value.byteLength;
      if (received > limit) {
        signal?.removeEventListener("abort", cancelOnAbort);
        await reader.cancel("R2 upload exceeds limit");
        controller.error(new Error("R2 upload exceeds limit"));
        return;
      }
      controller.enqueue(next.value);
    },
    async cancel(reason) {
      signal?.removeEventListener("abort", cancelOnAbort);
      await reader.cancel(reason);
    },
  });
}

function canonicalContentType(value: string | null | undefined): string | undefined {
  const contentType = value?.split(";", 1)[0]?.trim().toLowerCase();
  return contentType || undefined;
}

function parseDimension(value: string | null | undefined, field: string): number {
  if (!value || !/^[1-9][0-9]{0,6}$/.test(value)) {
    throw new Error(`missing valid media metadata: ${field}`);
  }
  return Number(value);
}

function parseDuration(value: string, field = "duration"): number {
  if (!/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(value)) {
    throw new Error(`missing valid media metadata: ${field}`);
  }
  const duration = Number(value);
  if (!Number.isFinite(duration) || duration < 0) {
    throw new Error(`missing valid media metadata: ${field}`);
  }
  return duration;
}

function metadataFromRequest(request: Request): MaterializeMetadata {
  const mediaType = request.headers.get("x-media-meta-media-type");
  const duration = request.headers.get("x-media-meta-duration");
  return parseMaterializeMetadata({
    mediaType,
    mimeType: canonicalContentType(request.headers.get("content-type")),
    width: parseDimension(request.headers.get("x-media-meta-width"), "width"),
    height: parseDimension(request.headers.get("x-media-meta-height"), "height"),
    ...(duration === null ? {} : { duration: parseDuration(duration) }),
  });
}

function metadataFromObject(object: R2Object): MaterializeMetadata {
  const customMetadata = object.customMetadata ?? {};
  const duration = customMetadata.duration;
  return parseMaterializeMetadata({
    mediaType: customMetadata["media-type"],
    mimeType: canonicalContentType(object.httpMetadata?.contentType),
    width: parseDimension(customMetadata.width, "width"),
    height: parseDimension(customMetadata.height, "height"),
    ...(duration === undefined ? {} : { duration: parseDuration(duration) }),
  });
}

function artifactFromObject(object: R2Object, key: string): MaterializeArtifact {
  return parseMaterializeArtifact({
    ...metadataFromObject(object),
    r2Key: key,
    fileSize: object.size,
  });
}

function metadataMatches(existing: MaterializeArtifact, requested: MaterializeMetadata): boolean {
  if (
    existing.mediaType !== requested.mediaType ||
    existing.mimeType !== requested.mimeType ||
    existing.width !== requested.width ||
    existing.height !== requested.height
  ) {
    return false;
  }
  return (
    requested.mediaType !== "video" ||
    requested.duration === undefined ||
    (existing.mediaType === "video" && existing.duration === requested.duration)
  );
}

function metadataHeaders(artifact: MaterializeArtifact, object: R2Object): Headers {
  const headers = new Headers();
  headers.set("content-length", String(artifact.fileSize));
  headers.set("etag", object.httpEtag ?? object.etag);
  headers.set("content-type", artifact.mimeType);
  headers.set("x-media-meta-materialization-version", "1");
  headers.set("x-media-meta-media-type", artifact.mediaType);
  headers.set("x-media-meta-width", String(artifact.width));
  headers.set("x-media-meta-height", String(artifact.height));
  if (artifact.mediaType === "video" && artifact.duration !== undefined) {
    headers.set("x-media-meta-duration", String(artifact.duration));
  }
  return headers;
}

function customMetadataFromMetadata(metadata: MaterializeMetadata): Record<string, string> {
  const customMetadata: Record<string, string> = {
    "materialization-version": "1",
    "media-type": metadata.mediaType,
    height: String(metadata.height),
    width: String(metadata.width),
  };
  if (metadata.mediaType === "video" && metadata.duration !== undefined) {
    customMetadata.duration = String(metadata.duration);
  }
  return customMetadata;
}

function storedArtifactOrNull(object: R2Object | null, key: string): MaterializeArtifact | null {
  if (!object) return null;
  return artifactFromObject(object, key);
}

export async function handleR2BridgeRequest(request: Request, env: BridgeEnv): Promise<Response> {
  if (!["HEAD", "GET", "PUT"].includes(request.method)) {
    return response(405, "method not allowed", { allow: "HEAD, GET, PUT" });
  }

  const key = parseKey(request);
  const localReadToken =
    env.LOCAL_COMPOSITION_SESSION && request.method === "GET"
      ? request.headers.get(LOCAL_READ_HEADER)
      : null;
  const token = localReadToken || request.headers.get(CAPABILITY_HEADER);
  if (!key || !token) return response(400, "invalid result key or capability");
  if (!env.R2_BRIDGE_SECRET) return response(503, "R2 bridge is not configured");

  if (
    !(await verifyBridgeCapability(
      env.R2_BRIDGE_SECRET,
      token,
      localReadToken ? `read:${key}` : key,
    ))
  ) {
    return response(403, "invalid or expired capability");
  }

  if (request.method === "PUT") {
    if (!request.body) return response(400, "request body is required");
    const declaredLength = request.headers.get("content-length");
    const limit = maxUploadBytes(env);
    if (declaredLength && (!/^\d+$/.test(declaredLength) || Number(declaredLength) > limit)) {
      return response(413, "upload exceeds limit");
    }

    let metadata: MaterializeMetadata;
    try {
      metadata = metadataFromRequest(request);
    } catch (error) {
      return response(400, error instanceof Error ? error.message : "invalid metadata");
    }

    const expectedLength = declaredLength === null ? undefined : Number(declaredLength);
    // The Container interceptor forwards PUT bodies as plain ReadableStreams,
    // and this runtime exposes no FixedLengthStream global or cloudflare:workers
    // export to re-bind the declared Content-Length. R2 requires a known-length
    // body, so collect the bounded stream into an ArrayBuffer before the put.
    // The output cap keeps the buffered memory bounded. Long images may approach 96 MiB.
    let bodyBytes: ArrayBuffer;
    try {
      // The expiry is authenticated by verifyBridgeCapability above.
      bodyBytes = await withDeadline(Number(token.split(".")[1]), (signal) =>
        new Response(boundedStream(request.body!, limit, expectedLength, signal)).arrayBuffer(),
      );
    } catch (error) {
      if (error instanceof MediaProcessorTimeoutError) return response(504, error.message);
      if (error instanceof Error && error.message === "R2 upload exceeds limit") {
        return response(413, "upload exceeds limit");
      }
      throw error;
    }
    if (
      !(await verifyBridgeCapability(env.R2_BRIDGE_SECRET, token, key)) ||
      Number(token.split(".")[1]) <= Date.now()
    ) {
      return response(403, "invalid or expired capability");
    }
    const reviewedDigest = request.headers.get("x-reviewed-sha256");
    const saved = await env.MEDIA_BUCKET.put(key, bodyBytes, {
      ...(reviewedDigest ? { sha256: reviewedDigest } : {}),
      onlyIf: { etagDoesNotMatch: "*" },
      httpMetadata: {
        contentType: metadata.mimeType,
        cacheControl: "public, max-age=31536000, immutable",
      },
      customMetadata: customMetadataFromMetadata(metadata),
    });
    if (saved) {
      try {
        artifactFromObject(saved, key);
      } catch {
        return response(500, "R2 PUT produced invalid materialization metadata");
      }
      return response(204);
    }

    let existing: MaterializeArtifact | null;
    try {
      existing = storedArtifactOrNull(await env.MEDIA_BUCKET.head(key), key);
    } catch {
      return response(422, "stored object has invalid materialization metadata");
    }
    if (!existing || !metadataMatches(existing, metadata)) {
      return response(409, "existing object does not match materialization metadata");
    }
    if (expectedLength !== undefined && existing.fileSize !== expectedLength) {
      return response(409, "existing object does not match content-length");
    }
    return response(204);
  }

  if (request.method === "HEAD") {
    const object = await env.MEDIA_BUCKET.head(key);
    if (!object) return response(404, "not found");
    try {
      const artifact = artifactFromObject(object, key);
      return response(200, undefined, metadataHeaders(artifact, object));
    } catch {
      return response(422, "stored object has invalid materialization metadata");
    }
  }

  const object = await env.MEDIA_BUCKET.get(key);
  if (!object) return response(404, "not found");
  try {
    const artifact = artifactFromObject(object, key);
    return new Response(object.body, {
      status: 200,
      headers: metadataHeaders(artifact, object),
    });
  } catch {
    return response(422, "stored object has invalid materialization metadata");
  }
}
