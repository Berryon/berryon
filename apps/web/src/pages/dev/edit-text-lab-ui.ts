import type {
  EditTextLabRecognizeResponse,
  EditTextLabSample,
  NormalizedPoint,
  OcrRegion,
} from "@repo/shared";
import { normalizeEditText } from "./edit-text-lab-state";
import type { EditTextLabAttempt } from "./edit-text-lab-types";

export type EditTextLabSampleWorkbench = {
  recognition: EditTextLabRecognizeResponse | null;
  regions: OcrRegion[];
  selectedRegionId: string | null;
  sourceText: string;
  replacementText: string;
  drawing: boolean;
};

export function createManualEditTextRegion(polygon: NormalizedPoint[], index: number): OcrRegion {
  const xs = polygon.map((point) => point.x);
  const ys = polygon.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    id: `manual-${Date.now()}-${index}`,
    providerIndex: 1_000_000 + index,
    text: "",
    confidence: null,
    polygon,
    bbox: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
  };
}

export function makeEditTextLabWorkbench(
  sample: EditTextLabSample,
  current?: EditTextLabSampleWorkbench,
): EditTextLabSampleWorkbench {
  return (
    current ?? {
      recognition: null,
      regions: [],
      selectedRegionId: null,
      sourceText: sample.defaultSourceText,
      replacementText: sample.defaultReplacementText,
      drawing: false,
    }
  );
}

export function isEditTextLabRunReady({
  recognitionId,
  region,
  sourceText,
  replacementText,
}: {
  recognitionId: string | null;
  region: OcrRegion | null;
  sourceText: string;
  replacementText: string;
}): boolean {
  const normalizedSource = normalizeEditText(sourceText);
  const normalizedReplacement = normalizeEditText(replacementText);
  return Boolean(
    recognitionId &&
      region &&
      normalizedSource &&
      normalizedReplacement &&
      normalizedSource !== normalizedReplacement,
  );
}

export function canHumanPassEditTextAttempt(attempt: EditTextLabAttempt | undefined): boolean {
  return Boolean(
    attempt?.kind === "run" &&
      attempt.status === "succeeded" &&
      attempt.run?.pixelMetrics?.outsideMaskChangedPixelCount === 0,
  );
}
