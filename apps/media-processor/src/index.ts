import { WorkerEntrypoint } from "cloudflare:workers";

// Cloudflare Containers requires the Worker entrypoint to re-export
// ContainerProxy so `env.MEDIA_PROCESSOR.getByName(slot)` can return a proxy
// that the Container runtime understands. Missing this export fails every
// materialization attempt with "ctx.exports.ContainerProxy is undefined".
export { ContainerProxy } from "@cloudflare/containers";

import { reportWorkerFailure, type WorkerStage } from "@repo/shared/worker-sentry";
import { z } from "zod";

import { createBridgeCapability } from "./capability.js";
import { MediaProcessorContainer } from "./container.js";
import {
  type ContainerMaterializeRequest,
  containerMaterializeResponseSchema,
  logoPreviewRequestSchema,
  MAX_LOGO_REVIEW_BYTES,
  type MaterializeArtifact,
  type MaterializeOutput,
  type MaterializeRequest,
  type MaterializeResponse,
  parseDiscardRequest,
  parseMaterializeArtifact,
  parseMaterializeMetadata,
  parseMaterializeRequest,
  parseMaterializeResponse,
} from "./contracts.js";
import { materializationDeadline, remainingTime, withDeadline } from "./deadline.js";
import { discardMaterializedArtifacts } from "./discard.js";
import { localPlateRead } from "./local-plate.js";
import { createResultKey, createRuntimeConfig, sortOutputs, validateSourceUrl } from "./policy.js";
import { MEDIA_PROCESSOR_SLOT_NAME, mediaProcessorSlotNames } from "./slots.js";

const smallResponseSchema = z.string().max(256 * 1024);
const CONTAINER_UNAVAILABLE_RETRY_DELAYS_MS = [2_000, 4_000, 8_000, 15_000] as const;
const MIN_RETRY_ATTEMPT_BUDGET_MS = 1_000;
const PRIMARY_SLOT_BURST_THRESHOLD = 2;

let inFlightPrimaryRequests = 0;

function selectOverflowSlot(routingKey: string, secondarySlots: readonly string[]): string {
  let hash = 2166136261;
  for (let index = 0; index < routingKey.length; index += 1) {
    hash ^= routingKey.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return secondarySlots[(hash >>> 0) % secondarySlots.length] ?? MEDIA_PROCESSOR_SLOT_NAME;
}

/**
 * Primary-first burst routing: keeps 100% of low/normal traffic on the cron-warmed
 * primary slot (zero cold starts, 1x baseline cost) and overflows concurrent bursts
 * to secondary slots 2..N with immediate 503 failover back to the warm primary.
 */
function acquireRoutingSlot(
  localSession: string | undefined,
  routingKey: string,
  slotCountRaw: string | undefined,
): { slotName: string; release: () => void } {
  if (localSession) {
    return { slotName: localSession, release: () => {} };
  }
  const allSlots = mediaProcessorSlotNames(slotCountRaw);
  const secondarySlots = allSlots.filter((name) => name !== MEDIA_PROCESSOR_SLOT_NAME);
  if (secondarySlots.length === 0 || inFlightPrimaryRequests < PRIMARY_SLOT_BURST_THRESHOLD) {
    inFlightPrimaryRequests += 1;
    let released = false;
    return {
      slotName: MEDIA_PROCESSOR_SLOT_NAME,
      release: () => {
        if (released) return;
        released = true;
        inFlightPrimaryRequests = Math.max(0, inFlightPrimaryRequests - 1);
      },
    };
  }
  return {
    slotName: selectOverflowSlot(routingKey, secondarySlots),
    release: () => {},
  };
}

async function sleepWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  await new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason instanceof Error ? signal.reason : new Error("aborted"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function fetchContainerWithRetry(
  container: Pick<DurableObjectStub<MediaProcessorContainer>, "fetch">,
  createRequest: () => Request,
  deadlineAt: number,
  signal: AbortSignal,
  fallbackContainer?: Pick<DurableObjectStub<MediaProcessorContainer>, "fetch">,
): Promise<Response> {
  let attempt = 0;
  let activeContainer = container;
  while (true) {
    remainingTime(deadlineAt);
    signal.throwIfAborted();
    const response = await activeContainer.fetch(createRequest());
    if (response.status !== 503 || attempt >= CONTAINER_UNAVAILABLE_RETRY_DELAYS_MS.length) {
      return response;
    }
    // If a sharded secondary slot is unavailable (503), immediately fail over to the primary warm slot.
    if (fallbackContainer && activeContainer !== fallbackContainer) {
      await response.body?.cancel().catch(() => undefined);
      activeContainer = fallbackContainer;
      continue;
    }
    const delayMs = CONTAINER_UNAVAILABLE_RETRY_DELAYS_MS[attempt]!;
    if (deadlineAt - Date.now() <= delayMs + MIN_RETRY_ATTEMPT_BUDGET_MS) {
      return response;
    }
    await response.body?.cancel().catch(() => undefined);
    attempt += 1;
    await sleepWithSignal(delayMs, signal);
  }
}

function requiredBridgeSecret(env: Env): string {
  if (!env.R2_BRIDGE_SECRET || env.R2_BRIDGE_SECRET.length < 16) {
    throw new Error("R2_BRIDGE_SECRET is not configured");
  }
  return env.R2_BRIDGE_SECRET;
}

function canonicalContentType(value: string | undefined): string | undefined {
  const contentType = value?.split(";", 1)[0]?.trim().toLowerCase();
  return contentType || undefined;
}

function parseOptionalMetadataNumber(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (value.trim() === "") return Number.NaN;
  return Number(value);
}

function artifactFromObject(object: R2Object, key: string): MaterializeArtifact {
  const metadata = object.customMetadata ?? {};
  if (metadata["materialization-version"] !== "1") {
    throw new Error(`result object exists with unrecognized metadata: ${key}`);
  }
  try {
    const duration = parseOptionalMetadataNumber(metadata.duration);
    const parsedMetadata = parseMaterializeMetadata({
      mediaType: metadata["media-type"],
      mimeType: canonicalContentType(object.httpMetadata?.contentType),
      width: Number(metadata.width),
      height: Number(metadata.height),
      ...(duration === undefined ? {} : { duration }),
    });
    return parseMaterializeArtifact({
      ...parsedMetadata,
      r2Key: key,
      fileSize: object.size,
    });
  } catch {
    throw new Error(`result object exists with invalid metadata: ${key}`);
  }
}

function artifactMatchesOutput(artifact: MaterializeArtifact, output: MaterializeOutput): boolean {
  if (output.mediaType === "image" && output.render)
    return (
      artifact.mediaType === "image" &&
      artifact.mimeType === "image/png" &&
      artifact.width === output.render.width &&
      artifact.height === output.render.height
    );
  return artifact.mediaType === output.mediaType;
}

async function withVideoCover(
  bucket: R2Bucket,
  videoKey: string,
  artifact: MaterializeArtifact,
  maxOutputBytes: number,
): Promise<MaterializeArtifact> {
  if (artifact.mediaType !== "video") return artifact;
  const coverKey = `${videoKey}_cover.webp`;
  const coverObject = await bucket.head(coverKey);
  if (!coverObject) return artifact;
  try {
    const cover = artifactFromObject(coverObject, coverKey);
    if (cover.mediaType !== "image" || cover.mimeType !== "image/webp") return artifact;
    if (cover.fileSize > maxOutputBytes) return artifact;
    return {
      ...artifact,
      cover: {
        r2Key: coverKey,
        mediaType: "image",
        width: cover.width ?? 0,
        height: cover.height ?? 0,
        fileSize: cover.fileSize,
        mimeType: "image/webp",
      },
    };
  } catch {
    // A damaged cover must never block the video artifact.
    return artifact;
  }
}

async function existingArtifacts(
  bucket: R2Bucket,
  taskId: string,
  attemptId: string,
  outputs: MaterializeOutput[],
  maxOutputBytes: number,
  purpose: "result" | "input",
  deadlineAt: number,
): Promise<MaterializeArtifact[] | null> {
  remainingTime(deadlineAt);
  const results = await Promise.all(
    outputs.map(async (output) => {
      const key = createResultKey(taskId, attemptId, output.index, purpose);
      const object = await bucket.head(key);
      if (!object) return null;
      const artifact = artifactFromObject(object, key);
      if (artifact.fileSize > maxOutputBytes) {
        throw new Error(`result object exceeds configured output limit: ${key}`);
      }
      if (output.mediaType === "image" && output.reviewedSha256) {
        let digest = object.checksums?.sha256;
        // Objects produced by an older container may predate stored checksums.
        if (!digest) {
          const stored = await bucket.get(key, { onlyIf: { etagMatches: object.etag } });
          if (!stored || !("body" in stored))
            throw new Error("composed object changed during review");
          digest = await crypto.subtle.digest("SHA-256", await stored.arrayBuffer());
        }
        if (Buffer.from(digest).toString("hex") !== output.reviewedSha256)
          throw new Error("stored composition does not match the reviewed image");
      }
      if (!artifactMatchesOutput(artifact, output)) {
        throw new Error(`result object does not match materialization request: ${key}`);
      }
      return purpose === "result"
        ? await withVideoCover(bucket, key, artifact, maxOutputBytes)
        : artifact;
    }),
  );
  remainingTime(deadlineAt);
  if (results.some((item) => item === null)) return null;
  return results as MaterializeArtifact[];
}

async function readBoundedText(response: Response, signal: AbortSignal): Promise<string> {
  const declaredLength = response.headers.get("content-length");
  if (declaredLength && Number(declaredLength) > 256 * 1024) {
    throw new Error("container response is too large");
  }
  signal.throwIfAborted();
  if (!response.body) return "";
  const reader = response.body.getReader();
  const cancelOnAbort = () => {
    void reader.cancel("media materialization timed out").catch(() => undefined);
  };
  signal.addEventListener("abort", cancelOnAbort, { once: true });
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      signal.throwIfAborted();
      if (chunk.done) return smallResponseSchema.parse(text + decoder.decode());
      text += decoder.decode(chunk.value, { stream: true });
      smallResponseSchema.parse(text);
    }
  } finally {
    signal.removeEventListener("abort", cancelOnAbort);
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export class MediaProcessorService extends WorkerEntrypoint<Env> {
  #report(stage: WorkerStage, taskId?: string) {
    if (!this.env.SENTRY_DSN) return;
    try {
      this.ctx.waitUntil(
        reportWorkerFailure(this.env.SENTRY_DSN, { service: "media-processor", stage, taskId }),
      );
    } catch {
      // Preserve the original RPC failure even if its execution context has already ended.
    }
  }

  async discard(input: unknown) {
    let taskId: string | undefined;
    try {
      const request = parseDiscardRequest(input);
      taskId = request.taskId;
      return await discardMaterializedArtifacts(this.env.MEDIA_BUCKET, request);
    } catch (error) {
      this.#report("discard-media", taskId);
      throw error;
    }
  }

  async previewLogo(input: unknown) {
    const request = logoPreviewRequestSchema.parse(input);
    const config = createRuntimeConfig(this.env);
    validateSourceUrl(request.sourceUrl, config.sourceHosts);
    if (request.render?.overlayUrl)
      validateSourceUrl(request.render.overlayUrl, config.sourceHosts);
    if (request.exactLogo) validateSourceUrl(request.exactLogo.logoUrl, config.sourceHosts);
    const deadlineAt = materializationDeadline(request.deadlineAt);
    return withDeadline(deadlineAt, async (signal) => {
      const slotCountRaw = (this.env as { MEDIA_PROCESSOR_SLOT_COUNT?: string })
        .MEDIA_PROCESSOR_SLOT_COUNT;
      const { slotName, release } = acquireRoutingSlot(
        this.env.LOCAL_COMPOSITION_SESSION,
        request.sourceUrl,
        slotCountRaw,
      );
      const container = this.env.MEDIA_PROCESSOR.getByName(slotName);
      const fallbackContainer =
        !this.env.LOCAL_COMPOSITION_SESSION && slotName !== MEDIA_PROCESSOR_SLOT_NAME
          ? this.env.MEDIA_PROCESSOR.getByName(MEDIA_PROCESSOR_SLOT_NAME)
          : undefined;
      const previewPayload = JSON.stringify({
        ...request,
        ...(request.render && this.env.LOCAL_COMPOSITION_SESSION
          ? await localPlateRead(this.env, request.sourceUrl, deadlineAt, "generation-prepared")
          : {}),
        deadlineAt,
        sourceHosts: config.sourceHosts,
        maxDownloadBytes: config.maxDownloadBytes,
        downloadTimeoutMs: config.downloadTimeoutMs,
        maxOutputBytes: config.maxOutputBytes,
      });
      let response: Response;
      try {
        response = await fetchContainerWithRetry(
          container,
          () =>
            new Request("http://media.processor/logo-preview", {
              method: "POST",
              signal,
              headers: { "content-type": "application/json" },
              body: previewPayload,
            }),
          deadlineAt,
          signal,
          fallbackContainer,
        );
      } finally {
        release();
      }
      const sha256 = response.headers.get("x-reviewed-sha256") ?? "";
      const length = Number(response.headers.get("content-length"));
      if (
        !response.ok ||
        !/^[a-f0-9]{64}$/.test(sha256) ||
        !Number.isInteger(length) ||
        length <= 0 ||
        length > MAX_LOGO_REVIEW_BYTES ||
        response.headers.get("content-type") !== "image/jpeg"
      ) {
        await response.body?.cancel();
        throw new Error("invalid composition review response");
      }
      const jpeg = await response.arrayBuffer();
      if (jpeg.byteLength !== length) throw new Error("invalid composition review length");
      return { sha256, jpeg };
    });
  }

  async materialize(input: unknown): Promise<MaterializeResponse> {
    let stage: WorkerStage = "validate-media";
    let taskId: string | undefined;
    try {
      const request = parseMaterializeRequest(input);
      taskId = request.taskId;
      stage = request.purpose === "input" ? "process-input" : "process-result";
      const deadlineAt = materializationDeadline(request.deadlineAt);
      return await withDeadline(deadlineAt, (signal) =>
        this.#materializeWithinDeadline(request, deadlineAt, signal),
      );
    } catch (error) {
      this.#report(stage, taskId);
      throw error;
    }
  }

  async #materializeWithinDeadline(
    request: MaterializeRequest,
    deadlineAt: number,
    signal: AbortSignal,
  ): Promise<MaterializeResponse> {
    const config = createRuntimeConfig(this.env);
    const outputs = sortOutputs(request.outputs);

    for (const output of outputs) {
      if (output.mediaType === "image" && output.render?.overlayUrl)
        validateSourceUrl(output.render.overlayUrl, config.sourceHosts);
      if (output.sourceUrl) validateSourceUrl(output.sourceUrl, config.sourceHosts);
      if (output.mediaType === "image" && output.maskDimensions && request.purpose !== "input") {
        throw new Error("mask conversion is only supported for task inputs");
      }
    }

    const existing = await existingArtifacts(
      this.env.MEDIA_BUCKET,
      request.taskId,
      request.attemptId,
      outputs,
      config.maxOutputBytes,
      request.purpose,
      deadlineAt,
    );
    if (existing) return { status: "succeeded", artifacts: existing };

    const secret = requiredBridgeSecret(this.env);
    const internalOutputs = await Promise.all(
      outputs.map(async (output) => {
        const r2Key = createResultKey(
          request.taskId,
          request.attemptId,
          output.index,
          request.purpose,
        );
        const bridgeToken = await createBridgeCapability(secret, r2Key, deadlineAt);
        if (output.mediaType === "video" && request.purpose === "result") {
          const coverR2Key = `${r2Key}_cover.webp`;
          const coverBridgeToken = await createBridgeCapability(secret, coverR2Key, deadlineAt);
          return { ...output, r2Key, bridgeToken, coverR2Key, coverBridgeToken };
        }
        if (
          this.env.LOCAL_COMPOSITION_SESSION &&
          output.mediaType === "image" &&
          output.sourceUrl &&
          request.purpose === "result"
        ) {
          const prefix = output.render ? "generation-results" : "generation-prepared";
          const plateAttempt = output.render ? `${request.attemptId}-plate` : request.attemptId;
          const expectedKey = `${prefix}/${request.taskId}/${plateAttempt}/${output.index}`;
          const local = await localPlateRead(
            this.env,
            output.sourceUrl,
            deadlineAt,
            prefix,
            expectedKey,
          );
          return { ...output, ...local, r2Key, bridgeToken };
        }
        return { ...output, r2Key, bridgeToken };
      }),
    );

    const internalRequest: ContainerMaterializeRequest = {
      purpose: request.purpose,
      deadlineAt,
      taskId: request.taskId,
      attemptId: request.attemptId,
      maxDownloadBytes: config.maxDownloadBytes,
      downloadTimeoutMs: config.downloadTimeoutMs,
      probeTimeoutMs: config.videoProbeTimeoutMs,
      maxOutputBytes: config.maxOutputBytes,
      sourceHosts: config.sourceHosts,
      outputs: internalOutputs,
    };
    remainingTime(deadlineAt);
    signal.throwIfAborted();
    const slotCountRaw = (this.env as { MEDIA_PROCESSOR_SLOT_COUNT?: string })
      .MEDIA_PROCESSOR_SLOT_COUNT;
    const { slotName, release } = acquireRoutingSlot(
      this.env.LOCAL_COMPOSITION_SESSION,
      `${request.taskId}:${request.attemptId}`,
      slotCountRaw,
    );
    const container = this.env.MEDIA_PROCESSOR.getByName(slotName);
    const fallbackContainer =
      !this.env.LOCAL_COMPOSITION_SESSION && slotName !== MEDIA_PROCESSOR_SLOT_NAME
        ? this.env.MEDIA_PROCESSOR.getByName(MEDIA_PROCESSOR_SLOT_NAME)
        : undefined;
    const serializedRequest = JSON.stringify(internalRequest);
    let response: Response;
    try {
      response = await fetchContainerWithRetry(
        container,
        () =>
          new Request("http://media.processor/materialize", {
            method: "POST",
            signal,
            headers: { "content-type": "application/json" },
            body: serializedRequest,
          }),
        deadlineAt,
        signal,
        fallbackContainer,
      );
    } finally {
      release();
    }
    if (!response.ok) {
      const detail = await readBoundedText(response, signal).catch(
        () => "container request failed",
      );
      throw new Error(`media processor container failed (${response.status}): ${detail}`);
    }

    const containerOutput = containerMaterializeResponseSchema.parse(
      JSON.parse(await readBoundedText(response, signal)),
    );
    const expectedOutputs = new Map(internalOutputs.map((output) => [output.r2Key, output]));
    for (const artifact of containerOutput.artifacts) {
      const expected = expectedOutputs.get(artifact.r2Key);
      if (
        !expected ||
        !artifactMatchesOutput(artifact, expected) ||
        artifact.fileSize > config.maxOutputBytes
      ) {
        throw new Error("container returned an artifact outside the request scope");
      }
    }

    const confirmed = await existingArtifacts(
      this.env.MEDIA_BUCKET,
      request.taskId,
      request.attemptId,
      outputs,
      config.maxOutputBytes,
      request.purpose,
      deadlineAt,
    );
    if (!confirmed) throw new Error("container reported success before R2 objects were visible");
    return parseMaterializeResponse({ status: "succeeded", artifacts: confirmed });
  }

  async scheduled(): Promise<void> {
    // Only keep the primary warm slot awake on cron so baseline container cost stays 1x.
    // Secondary burst slots scale to zero when idle and fail over to the warm primary on 503.
    const slotName = this.env.LOCAL_COMPOSITION_SESSION ?? MEDIA_PROCESSOR_SLOT_NAME;
    const container = this.env.MEDIA_PROCESSOR.getByName(slotName);
    const response = await container.fetch(
      new Request("http://media.processor/ready", { signal: AbortSignal.timeout(60_000) }),
    );
    if (response.status !== 204) {
      await response.body?.cancel();
      throw new Error(`Media container readiness returned HTTP ${response.status}`);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({ ok: true, service: "berryon-media-processor" });
    }
    return new Response("not found", { status: 404 });
  }
}

export { MediaProcessorContainer };
export default MediaProcessorService;
