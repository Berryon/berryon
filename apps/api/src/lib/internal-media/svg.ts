import { createHash } from "node:crypto";
import { layerMetadataSchema } from "@repo/shared";
import type { GenerateImageResult } from "../generation-types";
import { sanitizeServerSvgDocument } from "../nb3-svg-unpack";
import { deleteFromR2, deleteManyFromR2, headR2Object, uploadToR2 } from "../r2";
import { unpackGeneratedArtwork } from "../unpack-generated-artwork";
import { imageMimeTypeSchema, svgMaterializationSchema } from "./contracts";
import {
  createResultKey,
  DEFAULT_DOWNLOAD_TIMEOUT_MS,
  DEFAULT_MATERIALIZATION_TIMEOUT_MS,
  DEFAULT_MAX_DOWNLOAD_BYTES,
  DEFAULT_MAX_OUTPUT_BYTES,
  DEFAULT_MEDIA_SOURCE_ALLOWLIST,
} from "./policy";
import { fetchSourceBytes, type InternalMediaDeps, InternalMediaError } from "./processor";

function vectorize(raw: string): GenerateImageResult {
  const { svgText, width, height } = sanitizeServerSvgDocument(raw);
  return {
    imageData: Buffer.from(svgText),
    width,
    height,
    mimeType: "image/svg+xml",
    durationMs: 0,
  };
}

// Only the authenticated artwork path can publish SVG. Ordinary image normalization
// and user-supplied media still accept raster formats exclusively.
export async function processSvgMaterialization(input: unknown, deps: InternalMediaDeps = {}) {
  const request = svgMaterializationSchema.parse(input);
  const deadlineAt = Math.min(request.deadlineAt, Date.now() + DEFAULT_MATERIALIZATION_TIMEOUT_MS);
  const { bytes } = await fetchSourceBytes(request.sourceUrl, "image", {
    allowlist: deps.allowlist ?? DEFAULT_MEDIA_SOURCE_ALLOWLIST,
    fetchImpl: deps.fetchImpl ?? globalThis.fetch,
    deadlineAt,
    maxDownloadBytes: deps.maxDownloadBytes ?? DEFAULT_MAX_DOWNLOAD_BYTES,
    downloadTimeoutMs: deps.downloadTimeoutMs ?? DEFAULT_DOWNLOAD_TIMEOUT_MS,
  });
  const raw = bytes.toString("utf8");
  const layers =
    request.mode === "editable" ? (await unpackGeneratedArtwork(raw)).layers : [vectorize(raw)];
  if (!layers.length || layers.length > 64)
    throw new InternalMediaError("Invalid artwork layer count", 422);
  const artifacts = layers.map((layer, index) => {
    const { mimeType, width, height, imageData } = layer;
    if (mimeType !== "image/svg+xml") imageMimeTypeSchema.parse(mimeType);
    if (
      ![width, height].every((n) => Number.isSafeInteger(n) && n > 0 && n <= 16384) ||
      !imageData.length ||
      imageData.length > (deps.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES)
    ) {
      throw new InternalMediaError("Invalid artwork dimensions or size", 422);
    }
    const layerMetadata =
      request.mode === "editable" ? layerMetadataSchema.parse(layer.layerMetadata) : undefined;
    return {
      r2Key: createResultKey(request.taskId, request.attemptId, index),
      mediaType: "image" as const,
      mimeType,
      width,
      height,
      fileSize: imageData.length,
      ...(layerMetadata ? { layerMetadata } : {}),
    };
  });
  // Bound the durable Workflow step result before committing any output.
  if (Buffer.byteLength(JSON.stringify(artifacts)) > 800 * 1024)
    throw new InternalMediaError("Artwork metadata too large", 413);
  const r2 = deps.r2 ?? {
    head: headR2Object,
    upload: uploadToR2,
    delete: deleteFromR2,
    deleteMany: deleteManyFromR2,
  };
  const uploadConcurrency = Math.max(1, Math.min(8, artifacts.length));
  const createdOrUnknownKeys = new Set<string>();
  let nextUploadIndex = 0;
  let uploadFailed = false;
  const uploadSettled = await Promise.allSettled(
    Array.from({ length: uploadConcurrency }, async () => {
      while (!uploadFailed) {
        const index = nextUploadIndex;
        nextUploadIndex += 1;
        const artifact = artifacts[index];
        if (!artifact) return;
        try {
          if (Date.now() >= deadlineAt)
            throw new InternalMediaError("SVG materialization timed out", 504);
          const data = layers[index]!.imageData;
          const digest = createHash("sha256").update(data).digest("hex");
          createdOrUnknownKeys.add(artifact.r2Key);
          const uploaded = await r2.upload({
            key: artifact.r2Key,
            data,
            contentType: artifact.mimeType,
            onlyIfAbsent: true,
            sha256Hex: digest,
            metadata: {
              "materialization-version": "1",
              "media-type": "image",
              width: String(artifact.width),
              height: String(artifact.height),
              sha256: digest,
            },
          });
          if (uploaded.created === false) {
            createdOrUnknownKeys.delete(artifact.r2Key);
            const existing = await r2.head(artifact.r2Key);
            if (
              existing?.contentType !== artifact.mimeType ||
              existing.size !== data.length ||
              existing.metadata?.sha256 !== digest
            ) {
              throw new InternalMediaError("Conflicting artwork on replay", 409);
            }
          }
        } catch (uploadError) {
          uploadFailed = true;
          throw uploadError;
        }
      }
    }),
  );
  const firstUploadError = uploadSettled.find(
    (outcome): outcome is PromiseRejectedResult => outcome.status === "rejected",
  );
  if (firstUploadError) {
    const keysToDelete = [...createdOrUnknownKeys];
    if (keysToDelete.length > 0) {
      let batchDeleted = false;
      if (r2.deleteMany) {
        try {
          await r2.deleteMany(keysToDelete);
          batchDeleted = true;
        } catch (batchErr) {
          console.error("[SVG Materialize] Batch cleanup failed, falling back:", batchErr);
        }
      }
      if (!batchDeleted && r2.delete) {
        const del = r2.delete;
        await Promise.allSettled(keysToDelete.map((key) => del(key)));
      }
    }
    throw firstUploadError.reason;
  }
  return { status: "succeeded" as const, artifacts };
}
