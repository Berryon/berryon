import type {
  EditTextLabRecognitionSnapshot,
  EditTextLabSample,
  NormalizedBoundingBox,
  NormalizedPoint,
  OcrRegion,
} from "@repo/shared";
import type { EditTextLabMask } from "./mask";

export function normalizeText(value: string): string {
  return value.normalize("NFC").replace(/\s+/gu, " ").trim();
}

export function roundPolygonAtApiBoundary(polygon: readonly NormalizedPoint[]): NormalizedPoint[] {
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

export function polygonGroundTruthIou(
  polygon: readonly NormalizedPoint[],
  expected: NormalizedBoundingBox,
): number {
  const actual = bboxFromPolygon(polygon);
  const overlapWidth = Math.max(
    0,
    Math.min(actual.x + actual.width, expected.x + expected.width) - Math.max(actual.x, expected.x),
  );
  const overlapHeight = Math.max(
    0,
    Math.min(actual.y + actual.height, expected.y + expected.height) -
      Math.max(actual.y, expected.y),
  );
  const overlap = overlapWidth * overlapHeight;
  const total = actual.width * actual.height + expected.width * expected.height - overlap;
  return total === 0 ? 0 : overlap / total;
}

export function sameSampleIdentity(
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

async function includesMaskCoverage(region: OcrRegion, mask: EditTextLabMask): Promise<boolean> {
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

export async function aggregateVerificationText(
  regions: OcrRegion[],
  mask: EditTextLabMask,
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
