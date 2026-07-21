import { z } from "zod";

const nonEmptyStringSchema = z.string().min(1);
const artifactUrlSchema = z.string().url().nullable();
const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/);

export const editTextLabSampleIdSchema = nonEmptyStringSchema;

export const normalizedCoordinateSchema = z.number().min(0).max(1);

export const normalizedPointSchema = z
  .object({
    x: normalizedCoordinateSchema,
    y: normalizedCoordinateSchema,
  })
  .strict();

export const normalizedPolygonSchema = z.array(normalizedPointSchema).min(3).max(4);

export const normalizedBoundingBoxSchema = z
  .object({
    x: normalizedCoordinateSchema,
    y: normalizedCoordinateSchema,
    width: normalizedCoordinateSchema,
    height: normalizedCoordinateSchema,
  })
  .strict()
  .superRefine((bbox, context) => {
    if (bbox.x + bbox.width > 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Bounding box exceeds the normalized horizontal bounds",
        path: ["width"],
      });
    }
    if (bbox.y + bbox.height > 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Bounding box exceeds the normalized vertical bounds",
        path: ["height"],
      });
    }
  });

export const editTextLabDimensionsSchema = z
  .object({
    width: z.number().int().positive().max(3840),
    height: z.number().int().positive().max(3840),
  })
  .strict()
  .superRefine((dimensions, context) => {
    if (Math.max(dimensions.width / dimensions.height, dimensions.height / dimensions.width) > 3) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Image aspect ratio must not exceed 3:1",
        path: ["width"],
      });
    }
  });

export type NormalizedPoint = z.infer<typeof normalizedPointSchema>;
export type NormalizedPolygon = z.infer<typeof normalizedPolygonSchema>;
export type NormalizedBoundingBox = z.infer<typeof normalizedBoundingBoxSchema>;
export type EditTextLabDimensions = z.infer<typeof editTextLabDimensionsSchema>;

export const ocrRegionSchema = z
  .object({
    id: nonEmptyStringSchema,
    providerIndex: z.number().int().nonnegative(),
    text: z.string(),
    confidence: z.null(),
    polygon: normalizedPolygonSchema,
    bbox: normalizedBoundingBoxSchema,
  })
  .strict();

export type OcrRegion = z.infer<typeof ocrRegionSchema>;

export const editTextLabProvenanceSchema = z
  .object({
    kind: z.literal("berryon-generated"),
    model: nonEmptyStringSchema,
    generatedAt: nonEmptyStringSchema,
    promptAssetPath: nonEmptyStringSchema,
    usage: z.literal("internal-eval"),
  })
  .strict();

export type EditTextLabProvenance = z.infer<typeof editTextLabProvenanceSchema>;

export const editTextLabExpectedRegionSchema = z
  .object({
    text: nonEmptyStringSchema,
    polygon: normalizedPolygonSchema,
    bbox: normalizedBoundingBoxSchema,
  })
  .strict();

export const editTextLabSampleSchema = z
  .object({
    sampleId: editTextLabSampleIdSchema,
    titleKey: nonEmptyStringSchema,
    scenarioKey: nonEmptyStringSchema,
    sourceAssetPath: nonEmptyStringSchema,
    promptAssetPath: nonEmptyStringSchema,
    sourceUrl: z.string().url(),
    sourceSha256: sha256Schema,
    dimensions: editTextLabDimensionsSchema,
    defaultSourceText: nonEmptyStringSchema,
    defaultReplacementText: nonEmptyStringSchema,
    expectedRegion: editTextLabExpectedRegionSchema,
    provenance: editTextLabProvenanceSchema,
  })
  .strict();

export type EditTextLabSample = z.infer<typeof editTextLabSampleSchema>;

export const editTextLabPrepareRequestSchema = z.object({}).strict();

export const editTextLabPrepareResponseSchema = z
  .object({
    samples: z.array(editTextLabSampleSchema).min(1),
  })
  .strict();

export type EditTextLabPrepareRequest = z.infer<typeof editTextLabPrepareRequestSchema>;
export type EditTextLabPrepareResponse = z.infer<typeof editTextLabPrepareResponseSchema>;

export const editTextLabRecognizeRequestSchema = z
  .object({
    sampleId: editTextLabSampleIdSchema,
  })
  .strict();

const recognitionBaseSchema = z
  .object({
    recognitionId: nonEmptyStringSchema,
    sampleId: editTextLabSampleIdSchema,
    sourceUrl: z.string().url(),
    sourceSha256: sha256Schema,
    dimensions: editTextLabDimensionsSchema,
    providerRequestId: nonEmptyStringSchema.nullable(),
    durationMs: z.number().int().nonnegative(),
    regions: z.array(ocrRegionSchema),
  })
  .strict();

export const editTextLabRecognizeSuccessSchema = recognitionBaseSchema.extend({
  status: z.literal("succeeded"),
  errorCode: z.null(),
});

export const editTextLabRecognizeFailureSchema = recognitionBaseSchema.extend({
  status: z.literal("failed"),
  errorCode: z.literal("OCR_FAILED"),
});

export const editTextLabRecognizeResponseSchema = z.discriminatedUnion("status", [
  editTextLabRecognizeSuccessSchema,
  editTextLabRecognizeFailureSchema,
]);

export type EditTextLabRecognizeRequest = z.infer<typeof editTextLabRecognizeRequestSchema>;
export type EditTextLabRecognizeSuccess = z.infer<typeof editTextLabRecognizeSuccessSchema>;
export type EditTextLabRecognizeFailure = z.infer<typeof editTextLabRecognizeFailureSchema>;
export type EditTextLabRecognizeResponse = z.infer<typeof editTextLabRecognizeResponseSchema>;
export type EditTextLabRecognitionSnapshot = EditTextLabRecognizeResponse;

export const editTextLabRunRequestSchema = z
  .object({
    sampleId: editTextLabSampleIdSchema,
    recognitionId: nonEmptyStringSchema,
    selectedRegionId: nonEmptyStringSchema.nullable(),
    sourceText: nonEmptyStringSchema,
    replacementText: nonEmptyStringSchema,
    polygon: normalizedPolygonSchema,
  })
  .strict()
  .superRefine((request, context) => {
    if (request.sourceText === request.replacementText) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Replacement text must differ from source text",
        path: ["replacementText"],
      });
    }
  });

export type EditTextLabRunRequest = z.infer<typeof editTextLabRunRequestSchema>;

export const editTextLabTimingsSchema = z
  .object({
    ocrMs: z.number().int().nonnegative().nullable(),
    maskMs: z.number().int().nonnegative().nullable(),
    editMs: z.number().int().nonnegative().nullable(),
    compositeMs: z.number().int().nonnegative().nullable(),
    verificationMs: z.number().int().nonnegative().nullable(),
    totalMs: z.number().int().nonnegative(),
  })
  .strict();

export type EditTextLabTimings = z.infer<typeof editTextLabTimingsSchema>;

export const editTextLabProviderRequestIdsSchema = z
  .object({
    recognition: nonEmptyStringSchema.nullable(),
    edit: nonEmptyStringSchema.nullable(),
    verification: nonEmptyStringSchema.nullable(),
  })
  .strict();

export const editTextLabCompleteArtifactsSchema = z
  .object({
    maskUrl: z.string().url(),
    maskSha256: sha256Schema,
    rawUrl: z.string().url(),
    protectedUrl: z.string().url(),
    differenceUrl: z.string().url(),
  })
  .strict();

export const editTextLabPartialArtifactsSchema = z
  .object({
    maskUrl: artifactUrlSchema,
    maskSha256: sha256Schema.nullable(),
    rawUrl: artifactUrlSchema,
    protectedUrl: artifactUrlSchema,
    differenceUrl: artifactUrlSchema,
  })
  .strict();

export type EditTextLabCompleteArtifacts = z.infer<typeof editTextLabCompleteArtifactsSchema>;
export type EditTextLabPartialArtifacts = z.infer<typeof editTextLabPartialArtifactsSchema>;

export const editTextLabPixelMetricsSchema = z
  .object({
    outsideMaskChangedPixelCount: z.number().int().nonnegative(),
    outsideMaskChangedPercentage: z.number().min(0).max(100),
  })
  .strict();

export type EditTextLabPixelMetrics = z.infer<typeof editTextLabPixelMetricsSchema>;

const verificationBaseSchema = z.object({
  postEditText: z.string().nullable(),
  normalizedTextMatch: z.boolean().nullable(),
  oldTextDetected: z.boolean().nullable(),
  automaticPass: z.boolean(),
});

export const editTextLabVerificationSuccessSchema = verificationBaseSchema
  .extend({
    status: z.literal("succeeded"),
    errorCode: z.null(),
  })
  .strict();

export const editTextLabVerificationFailureSchema = verificationBaseSchema
  .extend({
    status: z.literal("failed"),
    errorCode: z.literal("OCR_VERIFICATION_FAILED"),
  })
  .strict();

export const editTextLabVerificationSchema = z.discriminatedUnion("status", [
  editTextLabVerificationSuccessSchema,
  editTextLabVerificationFailureSchema,
]);

export type EditTextLabVerificationSuccess = z.infer<typeof editTextLabVerificationSuccessSchema>;
export type EditTextLabVerificationFailure = z.infer<typeof editTextLabVerificationFailureSchema>;
export type EditTextLabVerification = z.infer<typeof editTextLabVerificationSchema>;

export const editTextLabRunErrorCodeSchema = z.enum([
  "INVALID_REGION",
  "EDIT_FAILED",
  "OUTPUT_SIZE_MISMATCH",
  "PIXEL_GUARD_FAILED",
  "ARTIFACT_UPLOAD_FAILED",
]);

export const editTextLabRunStageSchema = z.enum([
  "region-validation",
  "mask",
  "edit",
  "output-validation",
  "composite",
  "verification",
  "artifact-upload",
]);

export type EditTextLabRunErrorCode = z.infer<typeof editTextLabRunErrorCodeSchema>;
export type EditTextLabRunStage = z.infer<typeof editTextLabRunStageSchema>;

const runBaseSchema = z
  .object({
    sampleId: editTextLabSampleIdSchema,
    recognitionId: nonEmptyStringSchema,
    sourceUrl: z.string().url(),
    sourceSha256: sha256Schema,
    dimensions: editTextLabDimensionsSchema,
    sourceText: nonEmptyStringSchema,
    replacementText: nonEmptyStringSchema,
    polygon: normalizedPolygonSchema,
    recognition: editTextLabRecognizeResponseSchema,
    providerRequestIds: editTextLabProviderRequestIdsSchema,
    timings: editTextLabTimingsSchema,
  })
  .strict();

export const editTextLabRunSuccessSchema = runBaseSchema.extend({
  status: z.literal("succeeded"),
  errorCode: z.null(),
  errorStage: z.null(),
  artifacts: editTextLabCompleteArtifactsSchema,
  pixelMetrics: editTextLabPixelMetricsSchema,
  verification: editTextLabVerificationSchema,
});

export const editTextLabRunFailureSchema = runBaseSchema.extend({
  status: z.literal("failed"),
  errorCode: editTextLabRunErrorCodeSchema,
  errorStage: editTextLabRunStageSchema,
  artifacts: editTextLabPartialArtifactsSchema,
  pixelMetrics: editTextLabPixelMetricsSchema.nullable(),
  verification: z.null(),
});

export const editTextLabRunResponseSchema = z
  .discriminatedUnion("status", [editTextLabRunSuccessSchema, editTextLabRunFailureSchema])
  .superRefine((run, context) => {
    if (run.status === "succeeded" && run.verification.status === "failed") {
      if (run.verification.automaticPass) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "A verification failure cannot receive an automatic pass",
          path: ["verification", "automaticPass"],
        });
      }
    }
    if (run.sourceText === run.replacementText) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Replacement text must differ from source text",
        path: ["replacementText"],
      });
    }
  });

export type EditTextLabRunSuccess = z.infer<typeof editTextLabRunSuccessSchema>;
export type EditTextLabRunFailure = z.infer<typeof editTextLabRunFailureSchema>;
export type EditTextLabRunResponse = z.infer<typeof editTextLabRunResponseSchema>;
