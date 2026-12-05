import type { LayerMetadata } from "@repo/shared";
import {
  editVideoSchema,
  extractImageTaskPayload,
  extractVideoTaskPayload,
  layerMetadataSchema,
} from "@repo/shared";
import { z } from "zod";
import type { MaterializedArtifact } from "../../workflow/contracts";
import type {
  ImageArtifact,
  ImageLabels,
  SettlementTaskRow,
  VideoArtifact,
  VideoLabels,
} from "./settlement-types";

const deterministicKey = z
  .string()
  .regex(/^generation-results\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{1,128}\/[0-9]{1,4}$/);
const artifactBaseSchema = z.object({
  r2Key: deterministicKey,
  fileSize: z.number().int().positive(),
});
const imageArtifactSchema = artifactBaseSchema.extend({
  mediaType: z.literal("image"),
  mimeType: z
    .string()
    .max(120)
    .regex(/^image\/(?!svg\+xml$)[a-z0-9][a-z0-9!#$&^_.+-]*$/i),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  // Validate this with the shared schema after the local zod parse. The
  // workspace currently has two zod instances, so composing their schemas
  // would make the Worker typecheck depend on package resolution order.
  layerMetadata: z.unknown().optional(),
});
const videoArtifactSchema = artifactBaseSchema.extend({
  mediaType: z.literal("video"),
  mimeType: z.enum(["video/mp4", "video/webm", "video/quicktime", "video/x-m4v", "video/mpeg"]),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  duration: z.number().nonnegative().optional(),
  cover: z
    .object({
      r2Key: z
        .string()
        .regex(
          /^generation-results\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{1,128}\/[0-9]{1,4}_cover\.webp$/,
        ),
      mediaType: z.literal("image"),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
      fileSize: z.number().int().positive(),
      mimeType: z.literal("image/webp"),
    })
    .optional(),
});

function assertDeterministicKey(r2Key: string, prefix: string, index: number, media: string): void {
  if (r2Key !== `${prefix}${index}`) {
    throw new Error(`${media} artifact keys must be deterministic and contiguous`);
  }
}

type ParsedImageArtifact = ImageArtifact & { layerMetadata?: LayerMetadata };

function parseLayerMetadata(value: unknown): LayerMetadata | undefined {
  if (value === undefined) return undefined;
  const parsed = layerMetadataSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error("image artifact layer metadata is invalid");
  }
  return parsed.data;
}

export type ImageOperation = ImageLabels["operation"] | "decompose";

export function readImageOperation(task: SettlementTaskRow): ImageOperation {
  if (task.type !== "image_generate") {
    throw new Error("image settlement requires an image_generate task");
  }
  return extractImageTaskPayload(task.requestPayload).operation;
}

export function usageOperationForTask(task: SettlementTaskRow): string {
  if (task.type === "video_edit") return "video-edit";
  if (task.type === "video_generate") return "text-to-video";
  const operation = readImageOperation(task);
  if (operation === "upscale") return "upscale";
  if (operation === "bg_remove") return "remove-background";
  if (operation === "decompose") return "decompose";
  if (operation === "expand") return "expand";
  if (operation === "inpaint") return "inpaint";
  return "text-to-image";
}

export function parseImageArtifacts(
  artifacts: readonly MaterializedArtifact[],
  taskId: string,
  attemptId: string,
  operation: ImageOperation = "generate",
  providerModel?: string,
): ImageArtifact[] {
  const bria = operation === "decompose" && providerModel === "bria-ad-delayer";
  const decomposeLimit = bria ? 64 : 17;
  const maxArtifacts = operation === "decompose" ? decomposeLimit : 4;
  if (artifacts.length < 1 || artifacts.length > maxArtifacts) {
    throw new Error(
      operation === "decompose"
        ? `decompose settlement requires between one and ${bria ? "sixty-four" : "seventeen"} artifacts`
        : "image settlement requires between one and four artifacts",
    );
  }
  const prefix = `generation-results/${taskId}/${attemptId}/`;
  return artifacts.map((artifact, index) => {
    const parsed = imageArtifactSchema.parse(artifact);
    assertDeterministicKey(parsed.r2Key, prefix, index, "image");
    const metadata = parseLayerMetadata(parsed.layerMetadata);
    if (operation === "decompose") {
      if (!metadata) {
        throw new Error("decompose image artifacts require layer metadata");
      }
      if (bria !== (metadata.decompositionStrategy === "bria-ad-delayer")) {
        throw new Error("decompose layer metadata must match the provider model");
      }
      if (metadata.layerIndex !== index) {
        throw new Error("decompose layer metadata must be deterministic and contiguous");
      }
    } else if (metadata) {
      throw new Error("ordinary image artifacts must not contain layer metadata");
    }
    return {
      ...parsed,
      ...(metadata ? { layerMetadata: metadata } : {}),
    } as ParsedImageArtifact;
  });
}

export function parseVideoArtifacts(
  artifacts: readonly MaterializedArtifact[],
  taskId: string,
  attemptId: string,
): VideoArtifact[] {
  if (artifacts.length !== 1) {
    throw new Error("video settlement requires exactly one artifact");
  }
  const parsed = videoArtifactSchema.parse(artifacts[0]);
  assertDeterministicKey(parsed.r2Key, `generation-results/${taskId}/${attemptId}/`, 0, "video");
  if (parsed.cover && parsed.cover.r2Key !== `${parsed.r2Key}_cover.webp`) {
    throw new Error("video cover key must be the video key with a _cover.webp suffix");
  }
  return [{ ...parsed, duration: parsed.duration ?? null }];
}

export function readImageLabels(task: SettlementTaskRow): ImageLabels {
  if (task.type !== "image_generate") {
    throw new Error("image settlement requires an image_generate task");
  }
  const tagged = extractImageTaskPayload(task.requestPayload);
  if (tagged.operation === "decompose") {
    return {
      // ImageLabels predates decompose in the current shared workspace; the
      // runtime settlement type is extended by the layerize integration.
      operation: tagged.operation as ImageLabels["operation"],
      prompt: "Decompose layers",
      negativePrompt: null,
      model: task.providerModel,
      aspectRatio: null,
      imageSize: null,
    };
  }
  if (tagged.operation === "generate") {
    return {
      operation: tagged.operation,
      prompt: tagged.payload.prompt,
      negativePrompt: tagged.payload.negativePrompt ?? null,
      model: tagged.payload.model,
      aspectRatio: tagged.payload.aspectRatio ?? null,
      imageSize: tagged.payload.imageSize ?? null,
    };
  }
  if (tagged.operation === "upscale") {
    return {
      operation: tagged.operation,
      prompt: `Upscale ${tagged.payload.upscaleFactor}`,
      negativePrompt: null,
      model: task.providerModel,
      aspectRatio: null,
      imageSize: null,
    };
  }
  if (tagged.operation === "bg_remove") {
    return {
      operation: tagged.operation,
      prompt: "Remove background",
      negativePrompt: null,
      model: task.providerModel,
      aspectRatio: null,
      imageSize: null,
    };
  }
  return {
    operation: tagged.operation,
    prompt: tagged.payload.prompt || "Expand image",
    negativePrompt: null,
    model: task.providerModel,
    aspectRatio: null,
    imageSize: null,
  };
}

export function readVideoLabels(task: SettlementTaskRow): VideoLabels {
  if (task.type === "video_generate") {
    const payload = extractVideoTaskPayload(task.requestPayload).payload;
    return {
      prompt: payload.prompt,
      model: payload.model,
      aspectRatio: payload.aspectRatio ?? null,
      resolution: payload.resolution ?? null,
      duration: payload.duration ?? null,
      sourceVideoUrl: null,
    };
  }
  if (task.type === "video_edit") {
    const payload = editVideoSchema.parse(task.requestPayload);
    return {
      prompt: payload.prompt,
      model: payload.model,
      aspectRatio: null,
      resolution: payload.resolution,
      duration: payload.inputDuration,
      sourceVideoUrl: payload.videoUrl,
    };
  }
  throw new Error("video settlement requires a video task");
}

/*
 * Keep the parser and settlement in this adapter deliberately stricter than
 * the generic media contract: SVG is active content, while video formats are
 * an explicit allowlist. Decompose remains a separate billing/layer phase.
 */

export function mediaCdnUrl(baseUrl: string, r2Key: string): string {
  const base = new URL(baseUrl);
  if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) {
    throw new Error("MEDIA_CDN_BASE_URL must be an HTTPS origin");
  }
  const normalized = base.toString().replace(/\/$/, "");
  return `${normalized}/${r2Key.split("/").map(encodeURIComponent).join("/")}`;
}
