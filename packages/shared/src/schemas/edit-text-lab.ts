import { z } from "zod";

const nonEmptyStringSchema = z.string().min(1);
const artifactUrlSchema = z.string().url().nullable();
const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/);

export const EDIT_TEXT_LAB_SAMPLE_IDS = [
  "wellness-packaging",
  "summer-concert-poster",
  "commerce-price",
  "cafe-menu",
] as const;

export const editTextLabSampleIdSchema = z.enum(EDIT_TEXT_LAB_SAMPLE_IDS);

export const normalizedCoordinateSchema = z.number().min(0).max(1);

export const normalizedPointSchema = z
  .object({
    x: normalizedCoordinateSchema,
    y: normalizedCoordinateSchema,
  })
  .strict();

export const normalizedPolygonSchema = z
  .array(normalizedPointSchema)
  .min(3)
  .max(4)
  .superRefine((points, context) => {
    const twiceSignedArea = points.reduce((area, point, index) => {
      const nextPoint = points[(index + 1) % points.length];
      return area + point.x * nextPoint.y - nextPoint.x * point.y;
    }, 0);

    if (Math.abs(twiceSignedArea) <= Number.EPSILON * points.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Polygon must have a non-zero area",
      });
    }
  });

export const normalizedBoundingBoxSchema = z
  .object({
    x: normalizedCoordinateSchema,
    y: normalizedCoordinateSchema,
    width: z.number().positive().max(1),
    height: z.number().positive().max(1),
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
    if (dimensions.width % 16 !== 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Image width must be a multiple of 16",
        path: ["width"],
      });
    }
    if (dimensions.height % 16 !== 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Image height must be a multiple of 16",
        path: ["height"],
      });
    }
    if (Math.max(dimensions.width / dimensions.height, dimensions.height / dimensions.width) > 3) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Image aspect ratio must not exceed 3:1",
        path: ["width"],
      });
    }
    const pixelCount = dimensions.width * dimensions.height;
    if (pixelCount < 655_360 || pixelCount > 8_294_400) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Image pixel count must be between 655360 and 8294400",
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
    samples: z.array(editTextLabSampleSchema).length(EDIT_TEXT_LAB_SAMPLE_IDS.length),
  })
  .strict()
  .superRefine((response, context) => {
    const returnedIds = new Set(response.samples.map((sample) => sample.sampleId));
    for (const sampleId of EDIT_TEXT_LAB_SAMPLE_IDS) {
      if (!returnedIds.has(sampleId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Missing built-in sample: ${sampleId}`,
          path: ["samples"],
        });
      }
    }
  });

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
  .strict()
  .superRefine((metrics, context) => {
    const countIsZero = metrics.outsideMaskChangedPixelCount === 0;
    const percentageIsZero = metrics.outsideMaskChangedPercentage === 0;
    if (countIsZero !== percentageIsZero) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Changed pixel count and percentage must agree on zero",
        path: ["outsideMaskChangedPercentage"],
      });
    }
  });

export type EditTextLabPixelMetrics = z.infer<typeof editTextLabPixelMetricsSchema>;

export const editTextLabVerificationSuccessSchema = z
  .object({
    status: z.literal("succeeded"),
    errorCode: z.null(),
    postEditText: z.string(),
    normalizedTextMatch: z.boolean(),
    oldTextDetected: z.boolean(),
    automaticPass: z.boolean(),
  })
  .strict();

export const editTextLabVerificationFailureSchema = z
  .object({
    status: z.literal("failed"),
    errorCode: z.literal("OCR_VERIFICATION_FAILED"),
    postEditText: z.null(),
    normalizedTextMatch: z.null(),
    oldTextDetected: z.null(),
    automaticPass: z.literal(false),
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
    expectedReplacementText: nonEmptyStringSchema,
    groundTruthRegionIou: z.number().min(0).max(1).nullable(),
    polygon: normalizedPolygonSchema,
    recognition: editTextLabRecognizeResponseSchema,
    providerRequestIds: editTextLabProviderRequestIdsSchema,
    timings: editTextLabTimingsSchema,
  })
  .strict();

export const editTextLabRunSuccessSchema = runBaseSchema.extend({
  status: z.literal("succeeded"),
  errorCode: z.null(),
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
  verification: editTextLabVerificationSchema.nullable(),
});

export const editTextLabRunResponseSchema = z
  .discriminatedUnion("status", [editTextLabRunSuccessSchema, editTextLabRunFailureSchema])
  .superRefine((run, context) => {
    const recognitionEvidence = [
      { matches: run.sampleId === run.recognition.sampleId, path: "sampleId" },
      { matches: run.recognitionId === run.recognition.recognitionId, path: "recognitionId" },
      { matches: run.sourceUrl === run.recognition.sourceUrl, path: "sourceUrl" },
      { matches: run.sourceSha256 === run.recognition.sourceSha256, path: "sourceSha256" },
      {
        matches:
          run.dimensions.width === run.recognition.dimensions.width &&
          run.dimensions.height === run.recognition.dimensions.height,
        path: "dimensions",
      },
    ];
    for (const evidence of recognitionEvidence) {
      if (!evidence.matches) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Run evidence must match the embedded recognition snapshot",
          path: [evidence.path],
        });
      }
    }

    const verification = run.verification;
    const shouldAutomaticallyPass =
      run.status === "succeeded" &&
      verification?.status === "succeeded" &&
      verification.normalizedTextMatch &&
      !verification.oldTextDetected &&
      run.pixelMetrics?.outsideMaskChangedPixelCount === 0;

    if (verification && verification.automaticPass !== shouldAutomaticallyPass) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Automatic pass must match verification and pixel evidence",
        path: ["verification", "automaticPass"],
      });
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

export const FLORENCE_OCR_ENDPOINT = "fal-ai/florence-2-large/ocr-with-region";
