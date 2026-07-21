import { createHash } from "node:crypto";

import { type EditTextLabSample, editTextLabRunResponseSchema } from "@repo/shared";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import type { UploadOptions } from "../r2";
import { compositeEditTextLabImage, createEditTextLabMask } from "./mask";
import {
  EditTextLabIdentityError,
  aggregateVerificationText,
  createEditTextLabWorkflow,
  normalizeText,
} from "./workflow";

const dimensions = { width: 1024, height: 1024 };
const polygon = [
  { x: 0.4, y: 0.4 },
  { x: 0.6, y: 0.4 },
  { x: 0.6, y: 0.6 },
  { x: 0.4, y: 0.6 },
] as const;

async function image(width = 1024, height = 1024, color = "#223344") {
  return sharp({ create: { width, height, channels: 4, background: color } })
    .png()
    .toBuffer();
}

async function jpegImage(width = 1024, height = 1024) {
  return sharp({ create: { width, height, channels: 3, background: "#223344" } })
    .jpeg()
    .toBuffer();
}

function sample(): EditTextLabSample {
  return {
    sampleId: "wellness-packaging",
    titleKey: "title",
    scenarioKey: "scenario",
    sourceAssetPath: "fixture.png",
    promptAssetPath: "prompt.txt",
    sourceUrl: "https://img.example/source.png",
    sourceSha256: "a".repeat(64),
    dimensions,
    defaultSourceText: "OLD",
    defaultReplacementText: "NEW",
    expectedRegion: {
      text: "OLD",
      polygon: [...polygon],
      bbox: { x: 0.4, y: 0.4, width: 0.2, height: 0.2 },
    },
    provenance: {
      kind: "berryon-generated",
      model: "test",
      generatedAt: "2026-07-21",
      promptAssetPath: "prompt.txt",
      usage: "internal-eval",
    },
  };
}

async function createHarness(
  options: {
    output?: Buffer;
    failEdit?: boolean;
    failVerification?: boolean;
    failUploadAt?: number;
    createRunId?: () => string;
  } = {},
) {
  const source = await image();
  const calls: string[] = [];
  const uploadCalls: UploadOptions[] = [];
  let uploads = 0;
  let generatedRunIds = 0;
  const workflow = createEditTextLabWorkflow({
    clock: () => 1_700_000_000_000,
    createRecognitionId: () => "recognition-1",
    createRunId: options.createRunId ?? (() => `run-${++generatedRunIds}`),
    prepareSamples: async () => [sample()],
    loadSource: async () => ({ bytes: source, sourceSha256: "a".repeat(64), dimensions }),
    upload: async (uploadOptions) => {
      uploadCalls.push(uploadOptions);
      const { key } = uploadOptions;
      uploads += 1;
      calls.push(key.endsWith("mask.png") ? "mask" : key.split("/").at(-1)!.replace(".png", ""));
      if (uploads === options.failUploadAt) throw new Error("R2 unavailable");
      return { key, url: `https://img.example/${key}`, size: 1 };
    },
    recognize: async (url) => {
      calls.push(url.includes("protected") ? "verify" : "recognize");
      if (url.includes("protected")) {
        if (options.failVerification) throw new Error("verification OCR unavailable");
        return {
          regions: [
            {
              id: "verification",
              providerIndex: 0,
              text: "NEW",
              confidence: null,
              polygon: [...polygon],
              bbox: { x: 0.4, y: 0.4, width: 0.2, height: 0.2 },
            },
          ],
          providerRequestId: "verify-1",
          durationMs: 4,
        };
      }
      return { regions: [], providerRequestId: "ocr-1", durationMs: 3 };
    },
    edit: async () => {
      calls.push("edit");
      if (options.failEdit) throw new Error("fal failed");
      return {
        imageData: options.output ?? source,
        outputUrl: "https://fal.example/raw.png",
        providerRequestId: "edit-1",
        durationMs: 5,
      };
    },
  });
  return { workflow, calls, uploadCalls };
}

async function recognizedRun(workflow: ReturnType<typeof createEditTextLabWorkflow>) {
  const recognition = await workflow.recognize("wellness-packaging");
  return workflow.run({
    sampleId: "wellness-packaging",
    recognitionId: recognition.recognitionId,
    selectedRegionId: null,
    sourceText: "OLD",
    replacementText: "NEW",
    polygon: [...polygon],
  });
}

describe("Edit Text Lab workflow", () => {
  it("uses only a trusted prepared sample and orders artifacts before model and verification calls", async () => {
    const { workflow, calls, uploadCalls } = await createHarness();
    const run = await recognizedRun(workflow);

    expect(calls).toEqual([
      "recognize",
      "mask",
      "edit",
      "raw",
      "protected",
      "verify",
      "difference",
    ]);
    expect(run).toMatchObject({
      status: "succeeded",
      errorCode: null,
      expectedReplacementText: "NEW",
      groundTruthRegionIou: expect.closeTo(1),
      providerRequestIds: { recognition: "ocr-1", edit: "edit-1", verification: "verify-1" },
      verification: {
        status: "succeeded",
        postEditText: "NEW",
        normalizedTextMatch: true,
        oldTextDetected: false,
        automaticPass: true,
      },
      pixelMetrics: { outsideMaskChangedPixelCount: 0 },
    });
    expect(run.artifacts.maskUrl).toContain(
      "/runs/wellness-packaging/1700000000000-run-1/mask.png",
    );
    const uploadedMask = uploadCalls.find((upload) => upload.key.endsWith("/mask.png"));
    expect(uploadedMask).toBeDefined();
    const maskBytes = uploadedMask!.data;
    const maskMetadata = await sharp(maskBytes).metadata();
    const maskPixels = await sharp(maskBytes).raw().toBuffer();
    expect(maskMetadata).toMatchObject({ channels: 1, hasAlpha: false });
    expect(new Set(maskPixels)).toEqual(new Set([0, 255]));
    expect(run.artifacts.maskSha256).toBe(createHash("sha256").update(maskBytes).digest("hex"));
    expect(uploadCalls.find((upload) => upload.key.endsWith("/raw.png"))?.contentType).toBe(
      "image/png",
    );
  });

  it("treats edit and output-size failures as HTTP-union-ready records with retained artifacts", async () => {
    const failedEdit = await createHarness({ failEdit: true });
    const editRun = await recognizedRun(failedEdit.workflow);
    expect(editRun).toMatchObject({
      status: "failed",
      errorCode: "EDIT_FAILED",
      errorStage: "edit",
      artifacts: { maskUrl: expect.any(String), rawUrl: null },
    });

    const wrongOutput = await image(512, 512);
    const mismatch = await createHarness({ output: wrongOutput });
    const mismatchRun = await recognizedRun(mismatch.workflow);
    expect(mismatchRun).toMatchObject({
      status: "failed",
      errorCode: "OUTPUT_SIZE_MISMATCH",
      errorStage: "output-validation",
      artifacts: { maskUrl: expect.any(String), rawUrl: expect.any(String), protectedUrl: null },
    });
    const rawUpload = mismatch.uploadCalls.find((upload) => upload.key.endsWith("/raw.png"));
    expect(rawUpload).toMatchObject({ contentType: "image/png", data: wrongOutput });
  });

  it("retains malformed provider bytes before rejecting output validation", async () => {
    const malformed = Buffer.from("not an image");
    const { workflow, uploadCalls } = await createHarness({ output: malformed });
    const run = await recognizedRun(workflow);

    const rawUpload = uploadCalls.find((upload) => upload.key.endsWith("/raw.png"));
    expect(rawUpload).toMatchObject({
      data: malformed,
      contentType: "application/octet-stream",
    });
    expect(rawUpload?.key).toContain("/1700000000000-run-1/raw.png");
    expect(run).toMatchObject({
      status: "failed",
      errorCode: "EDIT_FAILED",
      errorStage: "output-validation",
      artifacts: { maskUrl: expect.any(String), rawUrl: expect.any(String), protectedUrl: null },
    });
    expect(editTextLabRunResponseSchema.parse(run)).toEqual(run);
  });

  it("retains detectable non-PNG provider bytes with their actual content type", async () => {
    const jpeg = await jpegImage();
    const { workflow, uploadCalls } = await createHarness({ output: jpeg });
    const run = await recognizedRun(workflow);

    const rawUpload = uploadCalls.find((upload) => upload.key.endsWith("/raw.png"));
    expect(rawUpload).toMatchObject({ data: jpeg, contentType: "image/jpeg" });
    expect(run).toMatchObject({
      status: "failed",
      errorCode: "EDIT_FAILED",
      errorStage: "output-validation",
      artifacts: { rawUrl: expect.any(String), protectedUrl: null },
    });
  });

  it("retains previously uploaded evidence when artifact storage fails", async () => {
    const { workflow } = await createHarness({ failUploadAt: 3 });
    const run = await recognizedRun(workflow);
    expect(run).toMatchObject({
      status: "failed",
      errorCode: "ARTIFACT_UPLOAD_FAILED",
      errorStage: "artifact-upload",
      artifacts: { maskUrl: expect.any(String), rawUrl: expect.any(String), protectedUrl: null },
    });
  });

  it("forces retained verification automaticPass false when difference upload fails", async () => {
    const { workflow } = await createHarness({ failUploadAt: 4 });
    const run = await recognizedRun(workflow);

    expect(run).toMatchObject({
      status: "failed",
      errorCode: "ARTIFACT_UPLOAD_FAILED",
      errorStage: "artifact-upload",
      artifacts: {
        maskUrl: expect.any(String),
        rawUrl: expect.any(String),
        protectedUrl: expect.any(String),
        differenceUrl: null,
      },
      verification: {
        status: "succeeded",
        postEditText: "NEW",
        normalizedTextMatch: true,
        oldTextDetected: false,
        automaticPass: false,
      },
    });
    expect(editTextLabRunResponseSchema.parse(run)).toEqual(run);
  });

  it("keeps protected output when verification OCR fails and never assigns an automatic pass", async () => {
    const { workflow } = await createHarness({ failVerification: true });
    const run = await recognizedRun(workflow);

    expect(run).toMatchObject({
      status: "succeeded",
      artifacts: { protectedUrl: expect.any(String), differenceUrl: expect.any(String) },
      verification: {
        status: "failed",
        errorCode: "OCR_VERIFICATION_FAILED",
        postEditText: null,
        normalizedTextMatch: null,
        oldTextDetected: null,
        automaticPass: false,
      },
    });
  });

  it("uses 50-percent mask coverage, reading order, NFC, whitespace normalization, and exact old-text detection inputs", async () => {
    const mask = await createEditTextLabMask({
      dimensions: { width: 100, height: 100 },
      polygon: [...polygon],
    });
    const text = await aggregateVerificationText(
      [
        {
          id: "later",
          providerIndex: 2,
          text: " second ",
          confidence: null,
          polygon: [...polygon],
          bbox: { x: 0.4, y: 0.52, width: 0.1, height: 0.05 },
        },
        {
          id: "outside",
          providerIndex: 1,
          text: "ignored",
          confidence: null,
          polygon: [...polygon],
          bbox: { x: 0, y: 0, width: 0.1, height: 0.1 },
        },
        {
          id: "first",
          providerIndex: 0,
          text: " Cafe\u0301 ",
          confidence: null,
          polygon: [...polygon],
          bbox: { x: 0.4, y: 0.42, width: 0.1, height: 0.05 },
        },
      ],
      mask,
    );

    expect(text).toBe("Café second");
    expect(normalizeText("  Café\nsecond  ")).toBe(text);
    expect(text.includes(normalizeText("Café"))).toBe(true);
  });

  it("returns an INVALID_REGION union and makes repeated-clock run keys collision-free", async () => {
    const { workflow, calls } = await createHarness();
    const recognition = await workflow.recognize("wellness-packaging");
    const invalid = await workflow.run({
      sampleId: "wellness-packaging",
      recognitionId: recognition.recognitionId,
      selectedRegionId: null,
      sourceText: "OLD",
      replacementText: "NEW",
      polygon: [
        { x: 0.2, y: 0.2 },
        { x: 0.2, y: 0.4 },
        { x: 0.2, y: 0.6 },
      ],
    });
    expect(invalid).toMatchObject({
      status: "failed",
      errorCode: "INVALID_REGION",
      errorStage: "region-validation",
    });

    await recognizedRun(workflow);
    await recognizedRun(workflow);
    expect(calls.filter((call) => call === "mask")).toHaveLength(2);
  });

  it("uses injected globally unique IDs across workflow instances at the same clock", async () => {
    const first = await createHarness({ createRunId: () => "run-a" });
    const second = await createHarness({ createRunId: () => "run-b" });

    await recognizedRun(first.workflow);
    await recognizedRun(second.workflow);
    const firstMaskKey = first.uploadCalls.find((upload) => upload.key.endsWith("/mask.png"))?.key;
    const secondMaskKey = second.uploadCalls.find((upload) =>
      upload.key.endsWith("/mask.png"),
    )?.key;

    expect(firstMaskKey).toContain("/1700000000000-run-a/mask.png");
    expect(secondMaskKey).toContain("/1700000000000-run-b/mask.png");
    expect(firstMaskKey).not.toBe(secondMaskKey);
  });

  it("rounds run evidence at the API boundary and rejects a deliberately corrupted composite", async () => {
    const source = await image();
    const corruptedWorkflow = createEditTextLabWorkflow({
      createRecognitionId: () => "recognition-1",
      prepareSamples: async () => [sample()],
      loadSource: async () => ({ bytes: source, sourceSha256: "a".repeat(64), dimensions }),
      upload: async ({ key }) => ({ key, url: `https://img.example/${key}`, size: 1 }),
      recognize: async () => ({ regions: [], providerRequestId: "ocr-1", durationMs: 1 }),
      edit: async () => ({
        imageData: source,
        outputUrl: "https://fal.example/raw.png",
        providerRequestId: "edit-1",
        durationMs: 1,
      }),
      composite: async ({ source: sourceImage, provider, mask }) => {
        const result = await compositeEditTextLabImage({ source: sourceImage, provider, mask });
        return {
          ...result,
          pixelMetrics: { outsideMaskChangedPixelCount: 1, outsideMaskChangedPercentage: 0.1 },
        };
      },
    });
    const recognition = await corruptedWorkflow.recognize("wellness-packaging");
    const run = await corruptedWorkflow.run({
      sampleId: "wellness-packaging",
      recognitionId: recognition.recognitionId,
      selectedRegionId: null,
      sourceText: "OLD",
      replacementText: "NEW",
      polygon: [
        { x: 0.40000049, y: 0.4 },
        { x: 0.6, y: 0.4 },
        { x: 0.6, y: 0.6 },
        { x: 0.40000049, y: 0.6 },
      ],
    });

    expect(run).toMatchObject({
      status: "failed",
      errorCode: "PIXEL_GUARD_FAILED",
      errorStage: "composite",
      polygon: expect.arrayContaining([{ x: 0.4, y: 0.4 }]),
      pixelMetrics: { outsideMaskChangedPixelCount: 1 },
    });
  });

  it("rejects missing, expired, and manifest-mismatched recognition identity outside Eval attempts", async () => {
    const { workflow } = await createHarness();
    await expect(
      workflow.run({
        sampleId: "wellness-packaging",
        recognitionId: "missing",
        selectedRegionId: null,
        sourceText: "OLD",
        replacementText: "NEW",
        polygon: [...polygon],
      }),
    ).rejects.toBeInstanceOf(EditTextLabIdentityError);

    let currentSample = sample();
    const matchingWorkflow = createEditTextLabWorkflow({
      prepareSamples: async () => [currentSample],
      loadSource: async () => ({
        bytes: await image(),
        sourceSha256: currentSample.sourceSha256,
        dimensions,
      }),
      recognize: async () => ({ regions: [], providerRequestId: "ocr-1", durationMs: 1 }),
    });
    const recognition = await matchingWorkflow.recognize("wellness-packaging");
    currentSample = { ...currentSample, sourceSha256: "b".repeat(64) };
    await expect(
      matchingWorkflow.run({
        sampleId: "wellness-packaging",
        recognitionId: recognition.recognitionId,
        selectedRegionId: null,
        sourceText: "OLD",
        replacementText: "NEW",
        polygon: [...polygon],
      }),
    ).rejects.toBeInstanceOf(EditTextLabIdentityError);
  });
});
