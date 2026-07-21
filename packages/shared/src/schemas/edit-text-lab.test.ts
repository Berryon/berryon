import { describe, expect, it } from "vitest";

import {
  editTextLabPrepareRequestSchema,
  editTextLabPrepareResponseSchema,
  editTextLabRecognizeRequestSchema,
  editTextLabRecognizeResponseSchema,
  editTextLabRunRequestSchema,
  editTextLabRunResponseSchema,
  editTextLabSampleSchema,
  ocrRegionSchema,
} from "./edit-text-lab";

const dimensions = { width: 1024, height: 1024 };

const polygon = [
  { x: 0.2, y: 0.3 },
  { x: 0.6, y: 0.3 },
  { x: 0.6, y: 0.4 },
  { x: 0.2, y: 0.4 },
];

const bbox = { x: 0.2, y: 0.3, width: 0.4, height: 0.1 };

const sample = {
  sampleId: "wellness-packaging",
  titleKey: "editTextLab.samples.wellnessPackaging.title",
  scenarioKey: "editTextLab.samples.wellnessPackaging.scenario",
  sourceAssetPath: "apps/api/fixtures/edit-text-lab/v1/images/wellness-packaging.png",
  promptAssetPath: "apps/api/fixtures/edit-text-lab/v1/prompts/wellness-packaging.txt",
  sourceUrl: "https://cdn.berryon.art/dev/edit-text-lab/v1/samples/wellness-packaging.png",
  sourceSha256: "a".repeat(64),
  dimensions,
  defaultSourceText: "CALM SERUM",
  defaultReplacementText: "GLOW SERUM",
  expectedRegion: {
    text: "CALM SERUM",
    polygon,
    bbox,
  },
  provenance: {
    kind: "berryon-generated",
    model: "gpt-image-2",
    generatedAt: "2026-07-17",
    promptAssetPath: "apps/api/fixtures/edit-text-lab/v1/prompts/wellness-packaging.txt",
    usage: "internal-eval",
  },
};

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

describe("Edit Text Lab shared contracts", () => {
  it("accepts normalized OCR polygon and bounding-box coordinates", () => {
    const parsed = ocrRegionSchema.parse(recognition.regions[0]);

    expect(parsed.polygon).toEqual(polygon);
    expect(parsed.bbox).toEqual(bbox);
    expect(parsed.confidence).toBeNull();
  });

  it("accepts complete fixture metadata and provenance", () => {
    const parsed = editTextLabSampleSchema.parse(sample);

    expect(parsed.sampleId).toBe("wellness-packaging");
    expect(parsed.sourceSha256).toHaveLength(64);
    expect(parsed.dimensions).toEqual(dimensions);
    expect(parsed.provenance.usage).toBe("internal-eval");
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

  it("accepts route requests and the prepare response", () => {
    expect(editTextLabPrepareRequestSchema.parse({})).toEqual({});
    expect(editTextLabRecognizeRequestSchema.parse({ sampleId: sample.sampleId })).toEqual({
      sampleId: sample.sampleId,
    });
    expect(editTextLabRunRequestSchema.parse(runRequest).polygon).toEqual(polygon);

    const prepared = editTextLabPrepareResponseSchema.parse({ samples: [sample] });
    expect(prepared.samples).toHaveLength(1);
  });

  it("accepts a succeeded run with nullable verification text metrics", () => {
    const response = editTextLabRunResponseSchema.parse({
      status: "succeeded",
      errorCode: null,
      errorStage: null,
      sampleId: sample.sampleId,
      recognitionId: recognition.recognitionId,
      sourceUrl: sample.sourceUrl,
      sourceSha256: sample.sourceSha256,
      dimensions,
      sourceText: runRequest.sourceText,
      replacementText: runRequest.replacementText,
      polygon,
      recognition,
      providerRequestIds: {
        recognition: "fal-ocr-001",
        edit: "fal-edit-001",
        verification: "fal-ocr-002",
      },
      artifacts: {
        maskUrl: "https://cdn.berryon.art/mask.png",
        maskSha256: "b".repeat(64),
        rawUrl: "https://cdn.berryon.art/raw.png",
        protectedUrl: "https://cdn.berryon.art/protected.png",
        differenceUrl: "https://cdn.berryon.art/difference.png",
      },
      pixelMetrics: {
        outsideMaskChangedPixelCount: 0,
        outsideMaskChangedPercentage: 0,
      },
      timings,
      verification: {
        status: "failed",
        errorCode: "OCR_VERIFICATION_FAILED",
        postEditText: null,
        normalizedTextMatch: null,
        oldTextDetected: null,
        automaticPass: false,
      },
    });

    expect(response.status).toBe("succeeded");
    expect(response.verification.status).toBe("failed");
    expect(response.verification.postEditText).toBeNull();
  });

  it("accepts a failed run while retaining partial artifacts", () => {
    const response = editTextLabRunResponseSchema.parse({
      status: "failed",
      errorCode: "OUTPUT_SIZE_MISMATCH",
      errorStage: "output-validation",
      sampleId: sample.sampleId,
      recognitionId: recognition.recognitionId,
      sourceUrl: sample.sourceUrl,
      sourceSha256: sample.sourceSha256,
      dimensions,
      sourceText: runRequest.sourceText,
      replacementText: runRequest.replacementText,
      polygon,
      recognition,
      providerRequestIds: {
        recognition: "fal-ocr-001",
        edit: "fal-edit-001",
        verification: null,
      },
      artifacts: {
        maskUrl: "https://cdn.berryon.art/mask.png",
        maskSha256: "b".repeat(64),
        rawUrl: "https://cdn.berryon.art/raw.png",
        protectedUrl: null,
        differenceUrl: null,
      },
      pixelMetrics: null,
      timings: { ...timings, compositeMs: null, verificationMs: null },
      verification: null,
    });

    expect(response.errorCode).toBe("OUTPUT_SIZE_MISMATCH");
    expect(response.artifacts.rawUrl).toContain("raw.png");
    expect(response.artifacts.protectedUrl).toBeNull();
  });

  it("rejects out-of-range coordinates and missing discriminators", () => {
    expect(() =>
      ocrRegionSchema.parse({
        ...recognition.regions[0],
        polygon: [{ x: 1.1, y: 0.2 }, ...polygon.slice(1)],
      }),
    ).toThrow();
    expect(() =>
      editTextLabRunRequestSchema.parse({
        ...runRequest,
        polygon: [{ x: 0.2, y: -0.1 }, ...polygon.slice(1)],
      }),
    ).toThrow();
    expect(() =>
      editTextLabRunResponseSchema.parse({
        ...runRequest,
        sourceUrl: sample.sourceUrl,
      }),
    ).toThrow();
    expect(() =>
      editTextLabRecognizeResponseSchema.parse({
        ...recognition,
        status: "unknown",
      }),
    ).toThrow();
  });
});
