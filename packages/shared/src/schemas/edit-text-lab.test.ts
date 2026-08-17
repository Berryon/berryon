import { describe, expect, it } from "vitest";

import {
  editTextLabDimensionsSchema,
  editTextLabPixelMetricsSchema,
  editTextLabPrepareRequestSchema,
  editTextLabPrepareResponseSchema,
  editTextLabRecognizeRequestSchema,
  editTextLabRecognizeResponseSchema,
  editTextLabRunRequestSchema,
  editTextLabRunResponseSchema,
  editTextLabSampleIdSchema,
  editTextLabSampleSchema,
  editTextLabVerificationSchema,
  normalizedBoundingBoxSchema,
  normalizedPolygonSchema,
  ocrRegionSchema,
} from "./edit-text-lab";

const builtInSampleIds = [
  "wellness-packaging",
  "summer-concert-poster",
  "commerce-price",
  "cafe-menu",
] as const;

const dimensions = { width: 1024, height: 1024 };
const polygon = [
  { x: 0.2, y: 0.3 },
  { x: 0.6, y: 0.3 },
  { x: 0.6, y: 0.4 },
  { x: 0.2, y: 0.4 },
];
const bbox = { x: 0.2, y: 0.3, width: 0.4, height: 0.1 };

const makeSample = (sampleId: (typeof builtInSampleIds)[number]) => ({
  sampleId,
  titleKey: `editTextLab.samples.${sampleId}.title`,
  scenarioKey: `editTextLab.samples.${sampleId}.scenario`,
  sourceAssetPath: `apps/api/fixtures/edit-text-lab/v1/images/${sampleId}.png`,
  promptAssetPath: `apps/api/fixtures/edit-text-lab/v1/prompts/${sampleId}.txt`,
  sourceUrl: `https://cdn.berryon.art/dev/edit-text-lab/v1/samples/${sampleId}.png`,
  sourceSha256: "a".repeat(64),
  dimensions,
  defaultSourceText: "CALM SERUM",
  defaultReplacementText: "GLOW SERUM",
  expectedRegion: { text: "CALM SERUM", polygon, bbox },
  provenance: {
    kind: "berryon-generated",
    model: "gpt-image-2",
    generatedAt: "2026-07-17",
    promptAssetPath: `apps/api/fixtures/edit-text-lab/v1/prompts/${sampleId}.txt`,
    usage: "internal-eval",
  },
});

const samples = builtInSampleIds.map(makeSample);
const sample = samples[0];

const recognition = {
  recognitionId: "recognition-001",
  status: "succeeded",
  sampleId: sample.sampleId,
  sourceUrl: sample.sourceUrl,
  sourceSha256: sample.sourceSha256,
  dimensions,
  providerRequestId: "fal-ocr-001",
  durationMs: 245,
  regions: [
    {
      id: "ocr-0",
      providerIndex: 0,
      text: "CALM SERUM",
      confidence: null,
      polygon,
      bbox,
    },
  ],
  errorCode: null,
};

const runRequest = {
  sampleId: sample.sampleId,
  recognitionId: recognition.recognitionId,
  selectedRegionId: "ocr-0",
  sourceText: "CALM SERUM",
  replacementText: "GLOW SERUM",
  polygon,
};

const timings = {
  ocrMs: 245,
  maskMs: 31,
  editMs: 1800,
  compositeMs: 44,
  verificationMs: 220,
  totalMs: 2340,
};

const providerRequestIds = {
  recognition: "fal-ocr-001",
  edit: "fal-edit-001",
  verification: "fal-ocr-002",
};

const completeArtifacts = {
  maskUrl: "https://cdn.berryon.art/mask.png",
  maskSha256: "b".repeat(64),
  rawUrl: "https://cdn.berryon.art/raw.png",
  protectedUrl: "https://cdn.berryon.art/protected.png",
  differenceUrl: "https://cdn.berryon.art/difference.png",
};

const successfulVerification = {
  status: "succeeded",
  errorCode: null,
  postEditText: "GLOW SERUM",
  normalizedTextMatch: true,
  oldTextDetected: false,
  automaticPass: true,
};

const failedVerification = {
  status: "failed",
  errorCode: "OCR_VERIFICATION_FAILED",
  postEditText: null,
  normalizedTextMatch: null,
  oldTextDetected: null,
  automaticPass: false,
};

const runEvidence = {
  sampleId: sample.sampleId,
  recognitionId: recognition.recognitionId,
  sourceUrl: sample.sourceUrl,
  sourceSha256: sample.sourceSha256,
  dimensions,
  sourceText: runRequest.sourceText,
  replacementText: runRequest.replacementText,
  expectedReplacementText: "GLOW SERUM",
  groundTruthRegionIou: 0.86,
  polygon,
  recognition,
  providerRequestIds,
  timings,
};

const succeededRun = {
  ...runEvidence,
  status: "succeeded",
  errorCode: null,
  artifacts: completeArtifacts,
  pixelMetrics: {
    outsideMaskChangedPixelCount: 0,
    outsideMaskChangedPercentage: 0,
  },
  verification: successfulVerification,
};

const failedRun = {
  ...runEvidence,
  status: "failed",
  errorCode: "OUTPUT_SIZE_MISMATCH",
  errorStage: "output-validation",
  artifacts: {
    maskUrl: completeArtifacts.maskUrl,
    maskSha256: completeArtifacts.maskSha256,
    rawUrl: completeArtifacts.rawUrl,
    protectedUrl: null,
    differenceUrl: null,
  },
  pixelMetrics: null,
  timings: { ...timings, compositeMs: null, verificationMs: null },
  verification: null,
};

describe("Edit Text Lab geometry contracts", () => {
  it("accepts normalized OCR polygon and bounding-box coordinates", () => {
    const parsed = ocrRegionSchema.parse(recognition.regions[0]);

    expect(parsed.polygon).toEqual(polygon);
    expect(parsed.bbox).toEqual(bbox);
    expect(parsed.confidence).toBeNull();
  });

  it("rejects out-of-range and zero-area geometry", () => {
    expect(() =>
      normalizedPolygonSchema.parse([{ x: 1.1, y: 0.2 }, ...polygon.slice(1)]),
    ).toThrow();
    expect(() =>
      normalizedPolygonSchema.parse([
        { x: 0.1, y: 0.1 },
        { x: 0.2, y: 0.2 },
        { x: 0.3, y: 0.3 },
      ]),
    ).toThrow();
    expect(() => normalizedBoundingBoxSchema.parse({ ...bbox, width: 0 })).toThrow();
    expect(() => normalizedBoundingBoxSchema.parse({ ...bbox, height: 0 })).toThrow();
  });

  it("enforces provider-compatible source dimensions", () => {
    expect(editTextLabDimensionsSchema.parse({ width: 1024, height: 1536 })).toEqual({
      width: 1024,
      height: 1536,
    });

    const invalidDimensions = [
      { width: 1025, height: 1024 },
      { width: 1024, height: 1030 },
      { width: 640, height: 640 },
      { width: 3840, height: 2304 },
      { width: 3856, height: 2160 },
      { width: 3200, height: 1024 },
    ];
    for (const invalid of invalidDimensions) {
      expect(editTextLabDimensionsSchema.safeParse(invalid).success).toBe(false);
    }
  });
});

describe("Edit Text Lab sample and route contracts", () => {
  it("accepts complete fixture metadata and only built-in sample IDs", () => {
    const parsed = editTextLabSampleSchema.parse(sample);

    expect(parsed.sourceSha256).toHaveLength(64);
    expect(parsed.dimensions).toEqual(dimensions);
    expect(parsed.provenance.usage).toBe("internal-eval");
    expect(editTextLabSampleIdSchema.safeParse("unknown-sample").success).toBe(false);
  });

  it("requires prepare to return all four built-in samples exactly once", () => {
    expect(editTextLabPrepareResponseSchema.parse({ samples }).samples).toHaveLength(4);
    expect(
      editTextLabPrepareResponseSchema.safeParse({ samples: samples.slice(0, 3) }).success,
    ).toBe(false);
    expect(
      editTextLabPrepareResponseSchema.safeParse({
        samples: [samples[0], samples[1], samples[2], samples[2]],
      }).success,
    ).toBe(false);
  });

  it("accepts recognition success and failure discriminators", () => {
    const success = editTextLabRecognizeResponseSchema.parse(recognition);
    const failure = editTextLabRecognizeResponseSchema.parse({
      ...recognition,
      recognitionId: "recognition-002",
      status: "failed",
      providerRequestId: null,
      regions: [],
      errorCode: "OCR_FAILED",
    });

    expect(success.status).toBe("succeeded");
    expect(failure.status).toBe("failed");
  });

  it("accepts prepare, recognize, and run requests", () => {
    expect(editTextLabPrepareRequestSchema.parse({})).toEqual({});
    expect(editTextLabRecognizeRequestSchema.parse({ sampleId: sample.sampleId })).toEqual({
      sampleId: sample.sampleId,
    });
    expect(editTextLabRunRequestSchema.parse(runRequest).polygon).toEqual(polygon);
  });
});

describe("Edit Text Lab verification and run contracts", () => {
  it("requires complete text metrics on verification success", () => {
    expect(editTextLabVerificationSchema.parse(successfulVerification).postEditText).toBe(
      "GLOW SERUM",
    );

    for (const field of ["postEditText", "normalizedTextMatch", "oldTextDetected"] as const) {
      expect(
        editTextLabVerificationSchema.safeParse({
          ...successfulVerification,
          [field]: null,
        }).success,
      ).toBe(false);
    }
  });

  it("requires null text metrics and automaticPass false on verification failure", () => {
    expect(editTextLabVerificationSchema.parse(failedVerification)).toEqual(failedVerification);
    expect(
      editTextLabVerificationSchema.safeParse({
        ...failedVerification,
        postEditText: "GLOW SERUM",
      }).success,
    ).toBe(false);
    expect(
      editTextLabVerificationSchema.safeParse({
        ...failedVerification,
        automaticPass: true,
      }).success,
    ).toBe(false);
  });

  it("requires replacement and ground-truth evidence on every run", () => {
    const parsed = editTextLabRunResponseSchema.parse(succeededRun);

    expect(parsed.expectedReplacementText).toBe("GLOW SERUM");
    expect(parsed.groundTruthRegionIou).toBe(0.86);
    expect(
      editTextLabRunResponseSchema.safeParse({
        ...succeededRun,
        expectedReplacementText: undefined,
      }).success,
    ).toBe(false);
    expect(
      editTextLabRunResponseSchema.safeParse({ ...succeededRun, groundTruthRegionIou: null })
        .success,
    ).toBe(true);
    expect(
      editTextLabRunResponseSchema.safeParse({ ...succeededRun, groundTruthRegionIou: 1.01 })
        .success,
    ).toBe(false);
  });

  it("allows evaluator replacement text to differ from fixture ground truth", () => {
    const parsed = editTextLabRunResponseSchema.parse({
      ...succeededRun,
      replacementText: "CUSTOM SERUM",
      verification: {
        ...successfulVerification,
        postEditText: "CUSTOM SERUM",
      },
    });

    expect(parsed.replacementText).toBe("CUSTOM SERUM");
    expect(parsed.expectedReplacementText).toBe("GLOW SERUM");
  });

  it("requires run identity to match the embedded recognition snapshot", () => {
    const mismatches = [
      { field: "sampleId", value: "cafe-menu" },
      { field: "recognitionId", value: "recognition-002" },
      { field: "sourceUrl", value: "https://cdn.berryon.art/other-source.png" },
      { field: "sourceSha256", value: "c".repeat(64) },
      { field: "dimensions", value: { width: 1024, height: 1536 } },
    ] as const;

    for (const mismatch of mismatches) {
      expect(
        editTextLabRunResponseSchema.safeParse({
          ...succeededRun,
          [mismatch.field]: mismatch.value,
        }).success,
      ).toBe(false);
    }
    expect(
      editTextLabRunResponseSchema.safeParse({
        ...failedRun,
        recognitionId: "recognition-002",
      }).success,
    ).toBe(false);
  });

  it("requires changed pixel count and percentage to agree on zero", () => {
    expect(
      editTextLabPixelMetricsSchema.parse({
        outsideMaskChangedPixelCount: 0,
        outsideMaskChangedPercentage: 0,
      }),
    ).toEqual(succeededRun.pixelMetrics);
    expect(
      editTextLabPixelMetricsSchema.safeParse({
        outsideMaskChangedPixelCount: 3,
        outsideMaskChangedPercentage: 0.01,
      }).success,
    ).toBe(true);

    const inconsistentMetrics = [
      { outsideMaskChangedPixelCount: 0, outsideMaskChangedPercentage: 0.01 },
      { outsideMaskChangedPixelCount: 1, outsideMaskChangedPercentage: 0 },
    ];
    for (const pixelMetrics of inconsistentMetrics) {
      expect(editTextLabPixelMetricsSchema.safeParse(pixelMetrics).success).toBe(false);
      expect(
        editTextLabRunResponseSchema.safeParse({
          ...succeededRun,
          pixelMetrics,
          verification: { ...successfulVerification, automaticPass: true },
        }).success,
      ).toBe(false);
    }
  });

  it("derives automaticPass from verification and outside-mask evidence", () => {
    expect(editTextLabRunResponseSchema.parse(succeededRun).verification?.automaticPass).toBe(true);
    expect(
      editTextLabRunResponseSchema.safeParse({
        ...succeededRun,
        verification: { ...successfulVerification, automaticPass: false },
      }).success,
    ).toBe(false);

    const falsePassCases = [
      {
        verification: {
          ...successfulVerification,
          normalizedTextMatch: false,
          automaticPass: false,
        },
        pixelMetrics: succeededRun.pixelMetrics,
      },
      {
        verification: { ...successfulVerification, oldTextDetected: true, automaticPass: false },
        pixelMetrics: succeededRun.pixelMetrics,
      },
      {
        verification: { ...successfulVerification, automaticPass: false },
        pixelMetrics: {
          outsideMaskChangedPixelCount: 1,
          outsideMaskChangedPercentage: 0.01,
        },
      },
      {
        verification: failedVerification,
        pixelMetrics: succeededRun.pixelMetrics,
      },
    ];

    for (const evidence of falsePassCases) {
      expect(editTextLabRunResponseSchema.safeParse({ ...succeededRun, ...evidence }).success).toBe(
        true,
      );
      expect(
        editTextLabRunResponseSchema.safeParse({
          ...succeededRun,
          ...evidence,
          verification: { ...evidence.verification, automaticPass: true },
        }).success,
      ).toBe(false);
    }
  });

  it("allows failed runs to retain verification and partial artifacts", () => {
    const parsed = editTextLabRunResponseSchema.parse({
      ...failedRun,
      pixelMetrics: succeededRun.pixelMetrics,
      verification: { ...successfulVerification, automaticPass: false },
    });

    expect(parsed.status).toBe("failed");
    expect(parsed.verification?.postEditText).toBe("GLOW SERUM");
    expect(parsed.artifacts.rawUrl).toContain("raw.png");
  });

  it("omits errorStage on success and requires it on failure", () => {
    expect(editTextLabRunResponseSchema.parse(succeededRun)).not.toHaveProperty("errorStage");
    expect(
      editTextLabRunResponseSchema.safeParse({ ...succeededRun, errorStage: null }).success,
    ).toBe(false);
    expect(
      editTextLabRunResponseSchema.safeParse({ ...failedRun, errorStage: undefined }).success,
    ).toBe(false);
    expect(editTextLabRunResponseSchema.safeParse({ ...runRequest }).success).toBe(false);
  });
});
