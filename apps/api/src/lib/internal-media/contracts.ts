import { deliverableRenderSchema } from "@repo/shared/deliverable-render";
import { layerRenderSchema } from "@repo/shared/editable-layer";
import { logoPlacementSchema } from "@repo/shared/exact-logo";
import { z } from "zod";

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

export const MAX_LOGO_REVIEW_BYTES = 2 * 1024 * 1024;

export const logoPreviewRequestSchema = z.object({
  sourceUrl,
  exactLogo: exactLogoSchema.optional(),
  render: deliverableRenderSchema.optional(),
  deadlineAt: z.number().int().positive(),
});

export const reviewPreviewRequestSchema = z.object({
  sourceUrl,
  deadlineAt: z.number().int().positive(),
});

export const svgMaterializationSchema = z
  .object({
    mode: z.enum(["vectorize", "editable"]),
    taskId: safeId,
    attemptId: safeId,
    sourceUrl,
    deadlineAt: positiveInteger,
  })
  .strict();

const normalizedUnit = z.number().min(0).max(1);

export const trimmedBboxSchema = z.object({
  x: normalizedUnit,
  y: normalizedUnit,
  w: normalizedUnit,
  h: normalizedUnit,
});

export type TrimmedBbox = z.infer<typeof trimmedBboxSchema>;

export const imageOutputSchema = z
  .object({
    sourceUrl: sourceUrl.optional(),
    layerRender: layerRenderSchema.optional(),
    resizeMaxDimension: z.number().int().min(1).max(4096).optional(),
    maxBytes: z
      .number()
      .int()
      .positive()
      .max(20 * 1024 * 1024)
      .optional(),
    imageFormat: z.enum(["preserve", "jpeg-or-png", "logo-png", "nb3-inpaint-base"]).optional(),
    exactLogo: exactLogoSchema.optional(),
    render: deliverableRenderSchema.optional(),
    reviewedSha256: imageDigest.optional(),
    mediaType: z.literal("image"),
    index: z.number().int().min(0).max(9999),
    maskDimensions: z.object({ width: positiveInteger, height: positiveInteger }).optional(),
    maskConvention: z.enum(["gpt-alpha", "binary-white-on-black"]).optional(),
    trimAlphaSubject: z.boolean().optional(),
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
  )
  .refine(
    (output) =>
      (!output.maskConvention || Boolean(output.maskDimensions)) &&
      (!output.maskDimensions || output.imageFormat !== "nb3-inpaint-base"),
    "maskConvention requires maskDimensions and cannot be combined with nb3-inpaint-base",
  )
  .refine(
    (output) =>
      !output.trimAlphaSubject ||
      (!output.maskDimensions &&
        !output.layerRender &&
        !output.exactLogo &&
        !output.render &&
        (output.imageFormat === undefined || output.imageFormat === "preserve")),
    "trimAlphaSubject cannot be combined with mask, layer render, logo, or non-preserve image formats",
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
  trimmedBbox: trimmedBboxSchema.optional(),
  emptyAlpha: z.boolean().optional(),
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
  cover: videoCoverArtifactSchema.optional(),
});

export const materializeArtifactSchema = z.discriminatedUnion("mediaType", [
  imageArtifactSchema,
  videoArtifactSchema,
]);

export const materializeResponseSchema = z.object({
  status: z.literal("succeeded"),
  artifacts: z.array(materializeArtifactSchema).min(1).max(8),
});

const imageMetadataSchema = z
  .object({
    mediaType: z.literal("image"),
    mimeType: imageMimeTypeSchema,
    width: positiveInteger,
    height: positiveInteger,
    trimmedBbox: trimmedBboxSchema.optional(),
    emptyAlpha: z.boolean().optional(),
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

export type LogoPreviewRequest = z.infer<typeof logoPreviewRequestSchema>;
export type ReviewPreviewRequest = z.infer<typeof reviewPreviewRequestSchema>;
export type MaterializeRequest = z.infer<typeof materializeRequestSchema>;
export type MaterializeOutput = MaterializeRequest["outputs"][number];
export type MaterializeArtifact = z.infer<typeof materializeArtifactSchema>;
export type VideoCoverArtifact = z.infer<typeof videoCoverArtifactSchema>;
export type MaterializeMetadata = z.infer<typeof materializeMetadataSchema>;
export type MaterializeResponse = z.infer<typeof materializeResponseSchema>;
