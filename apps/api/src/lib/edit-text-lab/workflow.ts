import { randomUUID } from "node:crypto";

import type {
  EditTextLabCompleteArtifacts,
  EditTextLabPartialArtifacts,
  EditTextLabRecognitionSnapshot,
  EditTextLabRunFailure,
  EditTextLabRunRequest,
  EditTextLabRunResponse,
  EditTextLabRunSuccess,
  EditTextLabSample,
  EditTextLabVerification,
  NormalizedBoundingBox,
  NormalizedPoint,
  OcrRegion,
} from "@repo/shared";
import type { IR2Service } from "../../services/types";
import type { UploadOptions, UploadResult } from "../r2";
import {
  type EditTextLabCompositeResult,
  EditTextLabOutputSizeError,
  compositeEditTextLabImage,
  createEditTextLabMask,
} from "./mask";
import { type EditTextLabImageResult, editTextLabImage } from "./model";
import { type EditTextLabOcrResult, recognizeEditTextLabImage } from "./ocr";
import { EditTextLabRecognitionStore } from "./recognition-store";
import { ensureEditTextLabSamples, loadTrustedEditTextLabSource } from "./samples";

type ArtifactUploader = (options: UploadOptions) => Promise<UploadResult>;

type TrustedSource = {
  bytes: Buffer;
  sourceSha256: string;
  dimensions: EditTextLabSample["dimensions"];
};

export type EditTextLabWorkflowDependencies = {
  clock?: () => number;
  createRecognitionId?: () => string;
  recognitionStore?: EditTextLabRecognitionStore;
  prepareSamples?: (
    r2Service?: Pick<IR2Service, "headObject" | "isConfigured" | "upload">,
  ) => Promise<EditTextLabSample[]>;
  loadSource?: (sampleId: EditTextLabSample["sampleId"]) => Promise<TrustedSource>;
  upload?: ArtifactUploader;
  recognize?: (
    sourceUrl: string,
    dimensions: EditTextLabSample["dimensions"],
  ) => Promise<EditTextLabOcrResult>;
  edit?: (input: {
    sourceUrl: string;
    maskUrl: string;
    width: number;
    height: number;
    sourceText: string;
    replacementText: string;
  }) => Promise<EditTextLabImageResult>;
  composite?: (input: {
    source: Buffer;
    provider: Buffer;
    mask: Awaited<ReturnType<typeof createEditTextLabMask>>;
  }) => Promise<EditTextLabCompositeResult>;
};

export class EditTextLabIdentityError extends Error {
  constructor(
    public readonly reason:
      | "unknown-sample"
      | "recognition-missing"
      | "recognition-expired"
      | "recognition-mismatch",
  ) {
    super(`Edit Text Lab identity error: ${reason}`);
    this.name = "EditTextLabIdentityError";
  }
}

function normalizeText(value: string): string {
  return value.normalize("NFC").replace(/\s+/gu, " ").trim();
}

function roundPolygonAtApiBoundary(polygon: readonly NormalizedPoint[]): NormalizedPoint[] {
  return polygon.map((point) => ({
    x: Math.round(point.x * 1_000_000) / 1_000_000,
    y: Math.round(point.y * 1_000_000) / 1_000_000,
  }));
}

function bboxFromPolygon(polygon: readonly NormalizedPoint[]): NormalizedBoundingBox {
  const xs = polygon.map((point) => point.x);
  const ys = polygon.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function boundingBoxIou(left: NormalizedBoundingBox, right: NormalizedBoundingBox): number {
  const overlapWidth = Math.max(
    0,
    Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x),
  );
  const overlapHeight = Math.max(
    0,
    Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y),
  );
  const overlap = overlapWidth * overlapHeight;
  const total = left.width * left.height + right.width * right.height - overlap;
  return total === 0 ? 0 : overlap / total;
}

function sameSampleIdentity(
  snapshot: EditTextLabRecognitionSnapshot,
  sample: EditTextLabSample,
): boolean {
  return (
    snapshot.sampleId === sample.sampleId &&
    snapshot.sourceUrl === sample.sourceUrl &&
    snapshot.sourceSha256 === sample.sourceSha256 &&
    snapshot.dimensions.width === sample.dimensions.width &&
    snapshot.dimensions.height === sample.dimensions.height
  );
}

function artifactKey(sampleId: EditTextLabSample["sampleId"], runId: string, name: string): string {
  return `dev/edit-text-lab/v1/runs/${sampleId}/${runId}/${name}.png`;
}

function emptyArtifacts(): EditTextLabPartialArtifacts {
  return { maskUrl: null, maskSha256: null, rawUrl: null, protectedUrl: null, differenceUrl: null };
}

async function includesMaskCoverage(
  region: OcrRegion,
  mask: Awaited<ReturnType<typeof createEditTextLabMask>>,
): Promise<boolean> {
  const { bbox } = region;
  const { width, height } = mask.dimensions;
  const left = Math.max(0, Math.floor(bbox.x * width));
  const top = Math.max(0, Math.floor(bbox.y * height));
  const right = Math.min(width, Math.ceil((bbox.x + bbox.width) * width));
  const bottom = Math.min(height, Math.ceil((bbox.y + bbox.height) * height));
  const area = Math.max(0, right - left) * Math.max(0, bottom - top);
  if (area === 0) return false;
  let editable = 0;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      if (mask.pixels[y * width + x] >= 128) editable += 1;
    }
  }
  return editable / area >= 0.5;
}

async function aggregateVerificationText(
  regions: OcrRegion[],
  mask: Awaited<ReturnType<typeof createEditTextLabMask>>,
): Promise<string> {
  const included: OcrRegion[] = [];
  for (const region of regions) {
    if (await includesMaskCoverage(region, mask)) included.push(region);
  }
  return normalizeText(
    included
      .sort(
        (left, right) =>
          left.bbox.y - right.bbox.y ||
          left.bbox.x - right.bbox.x ||
          left.providerIndex - right.providerIndex,
      )
      .map((region) => region.text)
      .join(" "),
  );
}

export function createEditTextLabWorkflow(dependencies: EditTextLabWorkflowDependencies = {}) {
  const clock = dependencies.clock ?? Date.now;
  const recognitionStore =
    dependencies.recognitionStore ?? new EditTextLabRecognitionStore({ clock });
  const prepareSamples = async (
    r2Service?: Pick<IR2Service, "headObject" | "isConfigured" | "upload">,
  ) => {
    if (dependencies.prepareSamples) return dependencies.prepareSamples(r2Service);
    if (!r2Service) throw new Error("Edit Text Lab sample storage is unavailable");
    return ensureEditTextLabSamples(r2Service);
  };
  const loadSource = dependencies.loadSource ?? loadTrustedEditTextLabSource;
  const recognize = dependencies.recognize ?? recognizeEditTextLabImage;
  const edit = dependencies.edit ?? editTextLabImage;
  const composite = dependencies.composite ?? compositeEditTextLabImage;
  let runSequence = 0;

  async function findSample(
    sampleId: EditTextLabSample["sampleId"],
    r2Service?: Pick<IR2Service, "headObject" | "isConfigured" | "upload">,
  ): Promise<EditTextLabSample> {
    const sample = (await prepareSamples(r2Service)).find((item) => item.sampleId === sampleId);
    if (!sample) throw new EditTextLabIdentityError("unknown-sample");
    return sample;
  }

  function uploader(r2Service?: Pick<IR2Service, "upload">): ArtifactUploader {
    if (dependencies.upload) return dependencies.upload;
    if (r2Service) return (options) => r2Service.upload(options);
    throw new Error("Edit Text Lab artifact uploader is unavailable");
  }

  async function uploadArtifact(
    upload: ArtifactUploader,
    sampleId: EditTextLabSample["sampleId"],
    runId: string,
    name: "mask" | "raw" | "protected" | "difference",
    data: Buffer,
  ): Promise<string> {
    const result = await upload({
      key: artifactKey(sampleId, runId, name),
      data,
      contentType: "image/png",
      metadata: { purpose: "edit-text-lab-artifact", sampleid: sampleId },
    });
    return result.url;
  }

  async function recognizeSample(
    sampleId: EditTextLabSample["sampleId"],
    r2Service?: Pick<IR2Service, "headObject" | "isConfigured" | "upload">,
  ): Promise<EditTextLabRecognitionSnapshot> {
    const sample = await findSample(sampleId, r2Service);
    const recognitionId = (dependencies.createRecognitionId ?? randomUUID)();
    const recognizeStartedAt = clock();
    try {
      const result = await recognize(sample.sourceUrl, sample.dimensions);
      const snapshot: EditTextLabRecognitionSnapshot = {
        recognitionId,
        status: "succeeded",
        errorCode: null,
        sampleId: sample.sampleId,
        sourceUrl: sample.sourceUrl,
        sourceSha256: sample.sourceSha256,
        dimensions: sample.dimensions,
        providerRequestId: result.providerRequestId,
        durationMs: result.durationMs,
        regions: result.regions,
      };
      recognitionStore.put(snapshot);
      return snapshot;
    } catch {
      const snapshot: EditTextLabRecognitionSnapshot = {
        recognitionId,
        status: "failed",
        errorCode: "OCR_FAILED",
        sampleId: sample.sampleId,
        sourceUrl: sample.sourceUrl,
        sourceSha256: sample.sourceSha256,
        dimensions: sample.dimensions,
        providerRequestId: null,
        durationMs: Math.max(0, Math.round(clock() - recognizeStartedAt)),
        regions: [],
      };
      recognitionStore.put(snapshot);
      return snapshot;
    }
  }

  async function run(
    request: EditTextLabRunRequest,
    r2Service?: Pick<IR2Service, "headObject" | "isConfigured" | "upload">,
  ): Promise<EditTextLabRunResponse> {
    const sample = await findSample(request.sampleId, r2Service);
    const resolved = recognitionStore.resolve(request.recognitionId);
    if (resolved.status === "missing") throw new EditTextLabIdentityError("recognition-missing");
    if (resolved.status === "expired") throw new EditTextLabIdentityError("recognition-expired");
    const recognition = resolved.snapshot;
    if (!sameSampleIdentity(recognition, sample))
      throw new EditTextLabIdentityError("recognition-mismatch");
    const source = await loadSource(sample.sampleId);
    if (
      source.sourceSha256 !== sample.sourceSha256 ||
      source.dimensions.width !== sample.dimensions.width ||
      source.dimensions.height !== sample.dimensions.height
    ) {
      throw new EditTextLabIdentityError("recognition-mismatch");
    }
    const polygon = roundPolygonAtApiBoundary(request.polygon);

    const startedAt = clock();
    const runId = `${startedAt}-${++runSequence}`;
    const artifacts = emptyArtifacts();
    const base = {
      sampleId: sample.sampleId,
      recognitionId: recognition.recognitionId,
      sourceUrl: sample.sourceUrl,
      sourceSha256: sample.sourceSha256,
      dimensions: sample.dimensions,
      sourceText: request.sourceText,
      replacementText: request.replacementText,
      expectedReplacementText: sample.defaultReplacementText,
      groundTruthRegionIou: boundingBoxIou(bboxFromPolygon(polygon), sample.expectedRegion.bbox),
      polygon,
      recognition,
      providerRequestIds: {
        recognition: recognition.providerRequestId,
        edit: null,
        verification: null,
      } as { recognition: string | null; edit: string | null; verification: string | null },
      timings: {
        ocrMs: recognition.durationMs,
        maskMs: null as number | null,
        editMs: null as number | null,
        compositeMs: null as number | null,
        verificationMs: null as number | null,
        totalMs: 0,
      },
    };
    const fail = (
      errorCode: EditTextLabRunFailure["errorCode"],
      errorStage: EditTextLabRunFailure["errorStage"],
      pixelMetrics: EditTextLabRunFailure["pixelMetrics"] = null,
      verification: EditTextLabVerification | null = null,
    ): EditTextLabRunFailure => ({
      ...base,
      status: "failed",
      errorCode,
      errorStage,
      artifacts,
      pixelMetrics,
      verification:
        verification?.status === "succeeded"
          ? { ...verification, automaticPass: false }
          : verification,
      timings: { ...base.timings, totalMs: Math.max(0, Math.round(clock() - startedAt)) },
    });

    let mask: Awaited<ReturnType<typeof createEditTextLabMask>>;
    try {
      const maskStartedAt = clock();
      mask = await createEditTextLabMask({
        dimensions: sample.dimensions,
        polygon,
      });
      base.timings.maskMs = Math.max(0, Math.round(clock() - maskStartedAt));
    } catch {
      return fail("INVALID_REGION", "region-validation");
    }

    const upload = uploader(r2Service);
    try {
      artifacts.maskUrl = await uploadArtifact(upload, sample.sampleId, runId, "mask", mask.png);
      artifacts.maskSha256 = mask.sha256;
    } catch {
      return fail("ARTIFACT_UPLOAD_FAILED", "artifact-upload");
    }

    let editResult: EditTextLabImageResult;
    try {
      editResult = await edit({
        sourceUrl: sample.sourceUrl,
        maskUrl: artifacts.maskUrl,
        width: sample.dimensions.width,
        height: sample.dimensions.height,
        sourceText: request.sourceText,
        replacementText: request.replacementText,
      });
      base.providerRequestIds.edit = editResult.providerRequestId;
      base.timings.editMs = editResult.durationMs;
    } catch {
      return fail("EDIT_FAILED", "edit");
    }

    try {
      artifacts.rawUrl = await uploadArtifact(
        upload,
        sample.sampleId,
        runId,
        "raw",
        editResult.imageData,
      );
    } catch {
      return fail("ARTIFACT_UPLOAD_FAILED", "artifact-upload");
    }

    let compositeResult: EditTextLabCompositeResult;
    try {
      const compositeStartedAt = clock();
      compositeResult = await composite({
        source: source.bytes,
        provider: editResult.imageData,
        mask,
      });
      base.timings.compositeMs = Math.max(0, Math.round(clock() - compositeStartedAt));
    } catch (error) {
      if (error instanceof EditTextLabOutputSizeError)
        return fail("OUTPUT_SIZE_MISMATCH", "output-validation");
      return fail("PIXEL_GUARD_FAILED", "composite");
    }
    if (compositeResult.pixelMetrics.outsideMaskChangedPixelCount !== 0) {
      return fail("PIXEL_GUARD_FAILED", "composite", compositeResult.pixelMetrics);
    }

    try {
      artifacts.protectedUrl = await uploadArtifact(
        upload,
        sample.sampleId,
        runId,
        "protected",
        compositeResult.protectedPng,
      );
    } catch {
      return fail("ARTIFACT_UPLOAD_FAILED", "artifact-upload", compositeResult.pixelMetrics);
    }

    let verification: EditTextLabVerification;
    try {
      const verificationResult = await recognize(artifacts.protectedUrl, sample.dimensions);
      base.providerRequestIds.verification = verificationResult.providerRequestId;
      base.timings.verificationMs = verificationResult.durationMs;
      const postEditText = await aggregateVerificationText(verificationResult.regions, mask);
      const normalizedReplacement = normalizeText(request.replacementText);
      const normalizedSource = normalizeText(request.sourceText);
      const normalizedTextMatch = postEditText === normalizedReplacement;
      const oldTextDetected =
        normalizedSource.length > 0 && postEditText.includes(normalizedSource);
      verification = {
        status: "succeeded",
        errorCode: null,
        postEditText,
        normalizedTextMatch,
        oldTextDetected,
        automaticPass:
          normalizedTextMatch &&
          !oldTextDetected &&
          compositeResult.pixelMetrics.outsideMaskChangedPixelCount === 0,
      };
    } catch {
      verification = {
        status: "failed",
        errorCode: "OCR_VERIFICATION_FAILED",
        postEditText: null,
        normalizedTextMatch: null,
        oldTextDetected: null,
        automaticPass: false,
      };
    }

    try {
      artifacts.differenceUrl = await uploadArtifact(
        upload,
        sample.sampleId,
        runId,
        "difference",
        compositeResult.differencePng,
      );
    } catch {
      return fail(
        "ARTIFACT_UPLOAD_FAILED",
        "artifact-upload",
        compositeResult.pixelMetrics,
        verification,
      );
    }

    const completeArtifacts: EditTextLabCompleteArtifacts = {
      maskUrl: artifacts.maskUrl!,
      maskSha256: artifacts.maskSha256!,
      rawUrl: artifacts.rawUrl!,
      protectedUrl: artifacts.protectedUrl!,
      differenceUrl: artifacts.differenceUrl!,
    };
    const success: EditTextLabRunSuccess = {
      ...base,
      status: "succeeded",
      errorCode: null,
      artifacts: completeArtifacts,
      pixelMetrics: compositeResult.pixelMetrics,
      verification,
      timings: { ...base.timings, totalMs: Math.max(0, Math.round(clock() - startedAt)) },
    };
    return success;
  }

  return {
    prepare: async (r2Service?: Pick<IR2Service, "headObject" | "isConfigured" | "upload">) =>
      prepareSamples(r2Service),
    recognize: recognizeSample,
    run,
  };
}

export { aggregateVerificationText, normalizeText };
