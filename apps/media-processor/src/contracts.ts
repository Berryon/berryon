import { deliverableRenderSchema } from "@repo/shared/deliverable-render";
import { layerRenderSchema } from "@repo/shared/editable-layer";
import { logoPlacementSchema } from "@repo/shared/exact-logo";
import { z } from "zod";

export const CAPABILITY_HEADER = "x-media-r2-capability";

export const LOCAL_READ_HEADER = "x-media-r2-local-read";

const safeId = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/, "must be a path-safe identifier");

const sourceUrl = z.string().url().max(4096);
const positiveInteger = z.number().int().positive();
const nonNegativeNumber = z.number().finite().nonnegative();

export const VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
  "video/mpeg",
] as const;

export const videoMimeTypeSchema = z.enum(VIDEO_MIME_TYPES);
export const imageMimeTypeSchema = z.enum(["image/gif", "image/jpeg", "image/png", "image/webp"]);

const imageDigest = z.string().regex(/^[a-f0-9]{64}$/);
const exactLogoSchema = logoPlacementSchema.extend({ logoUrl: sourceUrl });

export const logoPreviewRequestSchema = z.object({
  sourceUrl,
  exactLogo: exactLogoSchema.optional(),
  render: deliverableRenderSchema.optional(),
  deadlineAt: z.number().int().positive(),
});
const localPlateRead = z.object({ key: z.string(), token: z.string() }).optional();

export const containerLogoPreviewRequestSchema = logoPreviewRequestSchema.extend({
  localPlateRead,
  maxDownloadBytes: positiveInteger,
  downloadTimeoutMs: positiveInteger,
  maxOutputBytes: positiveInteger,
  sourceHosts: z.array(z.string().min(1)).min(1),
});
export const MAX_LOGO_REVIEW_BYTES = 2 * 1024 * 1024;

export const imageOutputSchema = z
  .object({
    sourceUrl: sourceUrl.optional(),
    layerRender: layerRenderSchema.optional(),
    resizeMaxDimension: z.number().int().min(1).max(4096).optional(),
    imageFormat: z.enum(["preserve", "jpeg-or-png", "logo-png"]).optional(),
    exactLogo: exactLogoSchema.optional(),
    render: deliverableRenderSchema.optional(),
    reviewedSha256: imageDigest.optional(),
    mediaType: z.literal("image"),
    index: z.number().int().min(0).max(9999),
    maskDimensions: z.object({ width: positiveInteger, height: positiveInteger }).optional(),
  })
  .refine(
    (o) =>
      o.imageFormat === "logo-png"
        ? Boolean(
            o.sourceUrl &&
              Boolean(o.render) !== Boolean(o.exactLogo) &&
              o.reviewedSha256 &&
              !o.maskDimensions,
          )
        : !o.exactLogo && !o.render && !o.reviewedSha256,
    "Logo PNG requires a base and logo",
  )
  .refine(
    (output) => Boolean(output.sourceUrl) !== Boolean(output.layerRender),
    "Image output requires exactly one source URL or layer render",
  );

export const videoOutputSchema = z.object({
  sourceUrl,
  mediaType: z.literal("video"),
  index: z.number().int().min(0).max(9999),
});

export const materializeOutputSchema = z.discriminatedUnion("mediaType", [
  imageOutputSchema,
  videoOutputSchema,
]);

export const materializeRequestSchema = z.object({
  purpose: z.enum(["result", "input"]).default("result"),
  taskId: safeId,
  attemptId: safeId,
  deadlineAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  outputs: z.array(materializeOutputSchema).min(1).max(8),
});

export const imageArtifactSchema = z.object({
  r2Key: z.string().min(1).max(256),
  mediaType: z.literal("image"),
  width: positiveInteger,
  height: positiveInteger,
  fileSize: positiveInteger,
  mimeType: imageMimeTypeSchema,
});

export const videoCoverArtifactSchema = z.object({
  r2Key: z.string().min(1).max(256),
  mediaType: z.literal("image"),
  width: positiveInteger,
  height: positiveInteger,
  fileSize: positiveInteger,
  mimeType: z.literal("image/webp"),
});

export const videoArtifactSchema = z.object({
  r2Key: z.string().min(1).max(256),
  mediaType: z.literal("video"),
  width: positiveInteger,
  height: positiveInteger,
  duration: nonNegativeNumber.optional(),
  fileSize: positiveInteger,
  mimeType: videoMimeTypeSchema,
  // Best-effort still frame stored next to the video. Missing when extraction failed.
  cover: videoCoverArtifactSchema.optional(),
});

export const materializeArtifactSchema = z.discriminatedUnion("mediaType", [
  imageArtifactSchema,
  videoArtifactSchema,
]);

export const materializeSuccessSchema = z.object({
  status: z.literal("succeeded"),
  artifacts: z.array(materializeArtifactSchema).min(1).max(8),
});

export const materializeResponseSchema = materializeSuccessSchema;

export const discardRequestSchema = z.object({
  taskId: safeId,
  attemptId: safeId,
  indexes: z.array(z.number().int().min(0).max(9999)).min(1).max(8),
});

export const discardResponseSchema = z.object({
  status: z.literal("discarded"),
  deleted: z.number().int().nonnegative().max(8),
});

const imageMetadataSchema = z
  .object({
    mediaType: z.literal("image"),
    mimeType: imageMimeTypeSchema,
    width: positiveInteger,
    height: positiveInteger,
  })
  .strict();

const videoMetadataSchema = z
  .object({
    mediaType: z.literal("video"),
    mimeType: videoMimeTypeSchema,
    width: positiveInteger,
    height: positiveInteger,
    duration: nonNegativeNumber.optional(),
  })
  .strict();

export const materializeMetadataSchema = z.discriminatedUnion("mediaType", [
  imageMetadataSchema,
  videoMetadataSchema,
]);

const containerOutputFields = {
  r2Key: z.string().min(1).max(256),
  bridgeToken: z.string().min(1).max(4096),
};

const containerImageOutputSchema = imageOutputSchema.safeExtend({
  ...containerOutputFields,
  localPlateRead,
});
const containerVideoOutputSchema = videoOutputSchema.extend({
  ...containerOutputFields,
  coverR2Key: z.string().min(1).max(256).optional(),
  coverBridgeToken: z.string().min(1).max(4096).optional(),
});
const containerOutputSchema = z.discriminatedUnion("mediaType", [
  containerImageOutputSchema,
  containerVideoOutputSchema,
]);

export const containerMaterializeRequestSchema = z.object({
  purpose: z.enum(["result", "input"]).default("result"),
  taskId: safeId,
  attemptId: safeId,
  deadlineAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  maxDownloadBytes: z.number().int().positive(),
  downloadTimeoutMs: z.number().int().positive(),
  probeTimeoutMs: z.number().int().positive(),
  maxOutputBytes: z.number().int().positive(),
  sourceHosts: z.array(z.string().min(1)).min(1),
  outputs: z.array(containerOutputSchema).min(1).max(8),
});

export const containerMaterializeResponseSchema = z.object({
  artifacts: z.array(materializeArtifactSchema).min(1).max(8),
});

export type MaterializeRequest = z.infer<typeof materializeRequestSchema>;
export type MaterializeSuccess = z.infer<typeof materializeSuccessSchema>;
export type MaterializeResponse = z.infer<typeof materializeResponseSchema>;
export type ContainerMaterializeRequest = z.infer<typeof containerMaterializeRequestSchema>;
export type ContainerMaterializeResponse = z.infer<typeof containerMaterializeResponseSchema>;
export type MaterializeOutput = MaterializeRequest["outputs"][number];
export type MaterializeArtifact = MaterializeSuccess["artifacts"][number];
export type VideoCoverArtifact = z.infer<typeof videoCoverArtifactSchema>;
export type MaterializeMetadata = z.infer<typeof materializeMetadataSchema>;
export type DiscardRequest = z.infer<typeof discardRequestSchema>;
export type DiscardResponse = z.infer<typeof discardResponseSchema>;

export function parseMaterializeRequest(input: unknown): MaterializeRequest {
  return materializeRequestSchema.parse(input);
}

export function parseContainerMaterializeRequest(input: unknown): ContainerMaterializeRequest {
  return containerMaterializeRequestSchema.parse(input);
}

export function parseMaterializeResponse(input: unknown): MaterializeResponse {
  return materializeResponseSchema.parse(input);
}

export function parseMaterializeArtifact(input: unknown): MaterializeArtifact {
  return materializeArtifactSchema.parse(input);
}

export function parseMaterializeMetadata(input: unknown): MaterializeMetadata {
  return materializeMetadataSchema.parse(input);
}

export function parseDiscardRequest(input: unknown): DiscardRequest {
  return discardRequestSchema.parse(input);
}
