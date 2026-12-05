import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import {
  CAPABILITY_HEADER,
  type ContainerMaterializeRequest,
  containerLogoPreviewRequestSchema,
  containerMaterializeResponseSchema,
  LOCAL_READ_HEADER,
  MAX_LOGO_REVIEW_BYTES,
  type MaterializeArtifact,
  type MaterializeOutput,
  parseContainerMaterializeRequest,
  parseMaterializeArtifact,
  parseMaterializeMetadata,
  type VideoCoverArtifact,
  videoMimeTypeSchema,
} from "../contracts.js";
import {
  MediaProcessorTimeoutError,
  materializationDeadline,
  remainingTime,
  withDeadline,
} from "../deadline.js";
import {
  createResultKey,
  MAX_CONTROL_BODY_BYTES,
  MAX_REDIRECTS,
  sortOutputs,
  validateSourceUrl,
} from "../policy.js";
import { renderDeliverable } from "./deliverable-render.js";
import {
  convertInpaintMask,
  normalizeForModeration,
  normalizeImageToPng,
  prepareImage,
} from "./image-processing.js";
import { renderLayerToPng } from "./layer-render.js";
import { compositeLogo } from "./logo-composition.js";
import { installShutdownHandlers } from "./shutdown.js";
import { renderVideoCoverFrame } from "./video-cover.js";
import {
  probeVideoBytes,
  probeVideoFile,
  type VideoProbe,
  VideoProbeTimeoutError,
} from "./video-probe.js";

type ActiveMaterializeRequest = ContainerMaterializeRequest & { deadlineAt: number };

type FetchImplementation = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

class MediaProcessorLimitError extends Error {
  readonly status = 413;

  constructor(message: string) {
    super(message);
    this.name = "MediaProcessorLimitError";
  }
}

async function readWebBody(
  body: ReadableStream<Uint8Array>,
  limit: number,
  signal?: AbortSignal,
): Promise<Buffer> {
  const reader = body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  const cancelOnAbort = () => {
    void reader.cancel("source download timed out").catch(() => undefined);
  };
  signal?.addEventListener("abort", cancelOnAbort, { once: true });
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > limit) {
        await reader.cancel("download exceeds limit");
        throw new MediaProcessorLimitError("download exceeds configured limit");
      }
      chunks.push(Buffer.from(next.value));
    }
    return Buffer.concat(chunks, total);
  } finally {
    signal?.removeEventListener("abort", cancelOnAbort);
    reader.releaseLock();
  }
}

async function fetchWithTimeout<T>(
  fetchImpl: FetchImplementation,
  url: URL,
  timeoutMs: number,
  consume: (response: Response, signal: AbortSignal) => Promise<T>,
  headers?: HeadersInit,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  let response: Response | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new MediaProcessorTimeoutError("source download timed out"));
    }, timeoutMs);
  });
  const operation = (async () => {
    response = await fetchImpl(url, {
      redirect: headers ? "error" : "manual",
      headers,
      signal: controller.signal,
    });
    return consume(response, controller.signal);
  })();
  try {
    return await Promise.race([operation, timeout]);
  } catch (error) {
    if (timedOut || (error instanceof Error && error.name === "AbortError")) {
      throw new MediaProcessorTimeoutError("source download timed out");
    }
    throw error;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    controller.abort();
    if (timedOut && response?.body) {
      try {
        await response.body.cancel("source download timed out");
      } catch {
        // The abort signal already owns cancellation; a body may already be closed.
      }
    }
  }
}

function canonicalContentType(value: string | null): string | undefined {
  const contentType = value?.split(";", 1)[0]?.trim().toLowerCase();
  return contentType || undefined;
}

function providerVideoContentType(response: Response): string {
  const contentType = canonicalContentType(response.headers.get("content-type"));
  if (!contentType || !videoMimeTypeSchema.safeParse(contentType).success) {
    throw new Error("provider returned an unsupported video content type");
  }
  return contentType;
}

async function fetchSourceBytes(
  output: MaterializeOutput,
  request: Pick<
    ActiveMaterializeRequest,
    "sourceHosts" | "deadlineAt" | "downloadTimeoutMs" | "maxDownloadBytes"
  >,
  fetchImpl: FetchImplementation,
  localRead?: { key: string; token: string },
): Promise<{ bytes: Buffer; mimeType?: string }> {
  type SourceResult =
    | { kind: "redirect"; url: URL }
    | { kind: "source"; bytes: Buffer; mimeType?: string };

  if (!output.sourceUrl) throw new Error("source URL is required for download");
  let url = validateSourceUrl(output.sourceUrl, request.sourceHosts);
  if (localRead) url = new URL(bridgeUrl(localRead.key));
  const downloadDeadline = Math.min(Date.now() + request.downloadTimeoutMs, request.deadlineAt);
  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const result = await fetchWithTimeout<SourceResult>(
      fetchImpl,
      url,
      remainingTime(downloadDeadline),
      async (response, signal) => {
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get("location");
          await response.body?.cancel();
          if (!location || redirect === MAX_REDIRECTS) {
            throw new Error("source redirect limit exceeded");
          }
          return {
            kind: "redirect",
            url: validateSourceUrl(new URL(location, url).toString(), request.sourceHosts),
          };
        }
        if (!response.ok || !response.body) {
          await response.body?.cancel();
          throw new Error(`source download failed: ${response.status}`);
        }
        const contentLength = response.headers.get("content-length");
        if (
          contentLength &&
          (!/^\d+$/.test(contentLength) || Number(contentLength) > request.maxDownloadBytes)
        ) {
          await response.body.cancel("source exceeds configured size limit");
          throw new MediaProcessorLimitError("source exceeds configured size limit");
        }
        let mimeType: string | undefined;
        try {
          mimeType = output.mediaType === "video" ? providerVideoContentType(response) : undefined;
        } catch (error) {
          await response.body.cancel("unsupported source content type");
          throw error;
        }
        return {
          kind: "source",
          bytes: await readWebBody(response.body, request.maxDownloadBytes, signal),
          ...(mimeType ? { mimeType } : {}),
        };
      },
      localRead ? { [LOCAL_READ_HEADER]: localRead.token } : undefined,
    );
    if (result.kind === "redirect") {
      url = result.url;
      continue;
    }
    return result;
  }
  throw new Error("source redirect limit exceeded");
}

async function renderProtected(
  base: Buffer,
  recipe: Pick<Extract<MaterializeOutput, { mediaType: "image" }>, "exactLogo" | "render">,
  read: (url: string) => Promise<Buffer>,
) {
  if (recipe.render && !recipe.exactLogo)
    return renderDeliverable(
      base,
      recipe.render,
      recipe.render.overlayUrl ? await read(recipe.render.overlayUrl) : undefined,
    );
  if (!recipe.exactLogo || recipe.render) throw new Error("Expected one registered composition");
  return compositeLogo(base, await read(recipe.exactLogo.logoUrl), recipe.exactLogo);
}
/** Private binary response only. The Workflow checkpoints the verdict and digest, never pixels. */
export async function previewLogo(input: unknown, fetchImpl: FetchImplementation) {
  const request = containerLogoPreviewRequestSchema.parse(input);
  const image = { mediaType: "image" as const, index: 0 };
  const base = await fetchSourceBytes(
    { ...image, sourceUrl: request.sourceUrl },
    request,
    fetchImpl,
    request.localPlateRead,
  );
  const png = await renderProtected(
    base.bytes,
    request,
    async (url) => (await fetchSourceBytes({ ...image, sourceUrl: url }, request, fetchImpl)).bytes,
  );
  if (png.data.length > request.maxOutputBytes)
    throw new MediaProcessorLimitError("composed image exceeds output limit");
  const jpeg = await normalizeForModeration(png.data);
  if (jpeg.length > MAX_LOGO_REVIEW_BYTES)
    throw new MediaProcessorLimitError("moderation image exceeds limit");
  remainingTime(request.deadlineAt);
  return { jpeg, sha256: createHash("sha256").update(png.data).digest("hex") };
}

function bridgeUrl(r2Key: string): string {
  const path = r2Key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `http://media.r2/${path}`;
}

async function readExistingArtifact(
  output: ContainerMaterializeRequest["outputs"][number],
  maxOutputBytes: number,
  fetchImpl: FetchImplementation,
): Promise<MaterializeArtifact | null> {
  const response = await fetchImpl(bridgeUrl(output.r2Key), {
    method: "HEAD",
    headers: { [CAPABILITY_HEADER]: output.bridgeToken },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`R2 HEAD failed: ${response.status}`);

  if (response.headers.get("x-media-meta-materialization-version") !== "1")
    throw new Error(`existing R2 object has invalid materialization metadata: ${output.r2Key}`);

  const rawDuration = response.headers.get("x-media-meta-duration");
  let artifact: MaterializeArtifact;
  try {
    const metadata = parseMaterializeMetadata({
      mediaType: response.headers.get("x-media-meta-media-type"),
      mimeType: canonicalContentType(response.headers.get("content-type")),
      width: Number(response.headers.get("x-media-meta-width")),
      height: Number(response.headers.get("x-media-meta-height")),
      ...(rawDuration === null ? {} : { duration: Number(rawDuration) }),
    });
    artifact = parseMaterializeArtifact({
      ...metadata,
      r2Key: output.r2Key,
      fileSize: Number(response.headers.get("content-length")),
    });
  } catch {
    throw new Error(`existing R2 object has invalid materialization metadata: ${output.r2Key}`);
  }
  if (artifact.fileSize > maxOutputBytes) {
    throw new MediaProcessorLimitError(`existing R2 object exceeds output limit: ${output.r2Key}`);
  }
  if (artifact.mediaType !== output.mediaType) {
    throw new Error(`existing R2 object does not match materialization request: ${output.r2Key}`);
  }
  return artifact;
}

function toZeroCopyBody(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);
}

async function materializeImage(
  output: ContainerMaterializeRequest["outputs"][number],
  request: ActiveMaterializeRequest,
  fetchImpl: FetchImplementation,
): Promise<MaterializeArtifact> {
  const existing = await readExistingArtifact(output, request.maxOutputBytes, fetchImpl);
  if (existing) return existing;
  remainingTime(request.deadlineAt);

  if (output.mediaType !== "image") throw new Error("image output required");
  let processed: Awaited<ReturnType<typeof prepareImage>>;
  if (output.layerRender) {
    processed = { ...(await renderLayerToPng(output.layerRender)), mimeType: "image/png" };
  } else {
    const source = await fetchSourceBytes(output, request, fetchImpl, output.localPlateRead);
    remainingTime(request.deadlineAt);
    if (output.imageFormat === "logo-png") {
      processed = await renderProtected(
        source.bytes,
        output,
        async (url) =>
          (await fetchSourceBytes({ ...output, sourceUrl: url }, request, fetchImpl)).bytes,
      );
      if (createHash("sha256").update(processed.data).digest("hex") !== output.reviewedSha256)
        throw new Error("composed image changed after moderation");
    } else if (output.maskDimensions) {
      processed = {
        ...(await convertInpaintMask(source.bytes, output.maskDimensions)),
        mimeType: "image/png",
      };
    } else if (output.imageFormat === undefined) {
      // Older deployed Workers and runtimes only accept PNG artifacts.
      processed = {
        ...(await normalizeImageToPng(source.bytes, output.resizeMaxDimension)),
        mimeType: "image/png",
      };
    } else {
      processed = await prepareImage(source.bytes, {
        format: output.imageFormat,
        resizeMaxDimension: output.resizeMaxDimension,
      });
    }
  }
  if (processed.info.size > request.maxOutputBytes) {
    throw new MediaProcessorLimitError("normalized image exceeds configured size limit");
  }
  const width = processed.info.width;
  const height = processed.info.height;
  if (!width || !height) throw new Error("normalized image has no dimensions");

  const response = await fetchImpl(bridgeUrl(output.r2Key), {
    method: "PUT",
    headers: {
      [CAPABILITY_HEADER]: output.bridgeToken,
      ...(output.reviewedSha256 ? { "x-reviewed-sha256": output.reviewedSha256 } : {}),
      "content-type": processed.mimeType,
      "content-length": String(processed.info.size),
      "x-media-meta-media-type": "image",
      "x-media-meta-width": String(width),
      "x-media-meta-height": String(height),
    },
    // Zero-copy view avoids cloning up to 96 MiB buffers inside the container.
    body: toZeroCopyBody(processed.data),
  });
  if (!response.ok) throw new Error(`R2 PUT failed: ${response.status}`);
  return parseMaterializeArtifact({
    r2Key: output.r2Key,
    mediaType: "image",
    mimeType: processed.mimeType,
    width,
    height,
    fileSize: processed.info.size,
  });
}

async function materializeVideoCover(
  output: Extract<ContainerMaterializeRequest["outputs"][number], { mediaType: "video" }>,
  bytes: Uint8Array,
  duration: number | undefined,
  request: ActiveMaterializeRequest,
  fetchImpl: FetchImplementation,
): Promise<VideoCoverArtifact | null> {
  if (!output.coverR2Key || !output.coverBridgeToken) return null;
  const timeoutMs = Math.min(20_000, remainingTime(request.deadlineAt));
  if (timeoutMs <= 0) return null;
  const cover = await renderVideoCoverFrame(bytes, duration, timeoutMs);
  if (!cover) return null;
  try {
    const response = await fetchImpl(bridgeUrl(output.coverR2Key), {
      method: "PUT",
      headers: {
        [CAPABILITY_HEADER]: output.coverBridgeToken,
        "content-type": cover.mimeType,
        "content-length": String(cover.data.byteLength),
        "x-media-meta-media-type": "image",
        "x-media-meta-width": String(cover.width),
        "x-media-meta-height": String(cover.height),
      },
      body: toZeroCopyBody(cover.data),
    });
    if (!response.ok) return null;
    return {
      r2Key: output.coverR2Key,
      mediaType: "image",
      width: cover.width,
      height: cover.height,
      fileSize: cover.data.byteLength,
      mimeType: cover.mimeType,
    };
  } catch {
    // Cover generation is best effort; the video artifact stays authoritative.
    return null;
  }
}

async function materializeVideo(
  output: Extract<ContainerMaterializeRequest["outputs"][number], { mediaType: "video" }>,
  request: ActiveMaterializeRequest,
  fetchImpl: FetchImplementation,
  videoProbe: VideoProbe,
): Promise<MaterializeArtifact> {
  const existing = await readExistingArtifact(output, request.maxOutputBytes, fetchImpl);
  if (existing) return existing;
  remainingTime(request.deadlineAt);

  const source = await fetchSourceBytes(output, request, fetchImpl);
  if (!source.mimeType) throw new Error("provider returned no video content type");
  if (source.bytes.byteLength > request.maxOutputBytes) {
    throw new MediaProcessorLimitError("passthrough video exceeds configured output limit");
  }
  const metadata = await probeVideoBytes(
    source.bytes,
    Math.min(request.probeTimeoutMs, remainingTime(request.deadlineAt)),
    videoProbe,
  );

  const response = await fetchImpl(bridgeUrl(output.r2Key), {
    method: "PUT",
    headers: {
      [CAPABILITY_HEADER]: output.bridgeToken,
      "content-type": source.mimeType,
      "content-length": String(source.bytes.byteLength),
      "x-media-meta-height": String(metadata.height),
      "x-media-meta-media-type": "video",
      "x-media-meta-width": String(metadata.width),
      ...(metadata.duration === undefined
        ? {}
        : { "x-media-meta-duration": String(metadata.duration) }),
    },
    body: toZeroCopyBody(source.bytes),
  });
  if (!response.ok) throw new Error(`R2 PUT failed: ${response.status}`);
  const saved = parseMaterializeArtifact({
    r2Key: output.r2Key,
    mediaType: "video",
    mimeType: source.mimeType,
    width: metadata.width,
    height: metadata.height,
    fileSize: source.bytes.byteLength,
    ...(metadata.duration === undefined ? {} : { duration: metadata.duration }),
  });
  const cover = await materializeVideoCover(
    output,
    source.bytes,
    metadata.duration,
    request,
    fetchImpl,
  );
  if (!cover || saved.mediaType !== "video") return saved;
  return { ...saved, cover };
}

export async function materializeContainerRequest(
  input: unknown,
  fetchImpl: FetchImplementation = globalThis.fetch,
  videoProbe: VideoProbe = probeVideoFile,
): Promise<{ artifacts: MaterializeArtifact[] }> {
  const parsed = parseContainerMaterializeRequest(input);
  // Older Workers omit the deadline but already bind each token to an absolute expiry.
  const tokenExpiries = parsed.outputs
    .map((output) => Number(output.bridgeToken.split(".")[1]))
    .filter((expiry) => Number.isSafeInteger(expiry) && expiry > 0);
  const deadlineAt = Math.min(materializationDeadline(parsed.deadlineAt), ...tokenExpiries);
  const request = { ...parsed, deadlineAt };
  return withDeadline(deadlineAt, async (signal) => {
    const boundedFetch: FetchImplementation = (input, init) => {
      remainingTime(deadlineAt);
      signal.throwIfAborted();
      return fetchImpl(input, {
        ...init,
        signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal,
      });
    };
    const sorted = sortOutputs(request.outputs);
    const artifacts: MaterializeArtifact[] = [];
    for (const output of sorted) {
      remainingTime(deadlineAt);
      signal.throwIfAborted();
      const expectedKey = createResultKey(
        request.taskId,
        request.attemptId,
        output.index,
        request.purpose,
      );
      if (output.r2Key !== expectedKey) throw new Error("output key is not deterministic");
      artifacts.push(
        output.mediaType === "video"
          ? await materializeVideo(output, request, boundedFetch, videoProbe)
          : await materializeImage(output, request, boundedFetch),
      );
    }
    remainingTime(deadlineAt);
    signal.throwIfAborted();
    return containerMaterializeResponseSchema.parse({ artifacts });
  });
}

async function readNodeBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += bytes.byteLength;
    if (total > MAX_CONTROL_BODY_BYTES)
      throw new MediaProcessorLimitError("request body is too large");
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, total);
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload),
  });
  response.end(payload);
}

function errorStatus(error: unknown): number {
  if (error instanceof MediaProcessorLimitError || error instanceof SyntaxError) return 413;
  if (error instanceof MediaProcessorTimeoutError || error instanceof VideoProbeTimeoutError)
    return 504;
  return 400;
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "media processor failed";
  const cause = error.cause instanceof Error ? error.cause : null;
  if (cause === null) return error.message;
  const code = "code" in cause && typeof cause.code === "string" ? ` (${cause.code})` : "";
  return `${error.message}: ${cause.message}${code}`;
}

export function createMediaServer(
  fetchImpl: FetchImplementation = globalThis.fetch,
  videoProbe: VideoProbe = probeVideoFile,
) {
  return createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/ready") {
      response.writeHead(204).end();
      return;
    }

    try {
      if (
        request.method !== "POST" ||
        (request.url !== "/materialize" && request.url !== "/logo-preview")
      ) {
        sendJson(response, 404, { error: "not_found" });
        return;
      }
      const input = JSON.parse(new TextDecoder().decode(await readNodeBody(request)));
      if (request.url === "/logo-preview") {
        const { jpeg, sha256 } = await previewLogo(input, fetchImpl);
        response
          .writeHead(200, {
            "content-type": "image/jpeg",
            "content-length": jpeg.length,
            "x-reviewed-sha256": sha256,
          })
          .end(jpeg);
        return;
      }
      sendJson(response, 200, await materializeContainerRequest(input, fetchImpl, videoProbe));
    } catch (error) {
      console.error("materialize failed:", error);
      sendJson(response, errorStatus(error), { error: describeError(error) });
    }
  });
}

export function startMediaServer(port = Number(process.env.PORT ?? 8080)): void {
  const server = createMediaServer();
  installShutdownHandlers(server);
  server.listen(port, "0.0.0.0");
}

const entrypoint = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === entrypoint) startMediaServer();
