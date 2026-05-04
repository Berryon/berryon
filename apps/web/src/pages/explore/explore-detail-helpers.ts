import type { GetExploreWorkDetail } from "@repo/shared";

export interface RequestParamRow {
  labelKey: string;
  value: string | number;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function buildExploreDetailParams(slugOrId: string, assetId?: string): GetExploreWorkDetail {
  const lookup = UUID_PATTERN.test(slugOrId) ? { workId: slugOrId } : { slug: slugOrId };
  return assetId ? { ...lookup, assetId } : lookup;
}

function getPayloadObject(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const record = payload as Record<string, unknown>;
  const nestedPayload = record.payload;
  if (nestedPayload && typeof nestedPayload === "object" && !Array.isArray(nestedPayload)) {
    return nestedPayload as Record<string, unknown>;
  }
  return record;
}

function pushStringRow(
  rows: RequestParamRow[],
  payload: Record<string, unknown>,
  key: string,
  labelKey = key,
) {
  const value = payload[key];
  if (typeof value === "string" && value.trim()) {
    rows.push({ labelKey, value });
  }
}

function countReferenceInputs(payload: Record<string, unknown>): number {
  const keys = [
    "referenceImages",
    "referenceImageUrls",
    "reference_image_urls",
    "inputImages",
    "images",
  ];

  return keys.reduce((total, key) => {
    const value = payload[key];
    return total + (Array.isArray(value) ? value.length : 0);
  }, 0);
}

export function getExploreRequestParamRows(payload: unknown): RequestParamRow[] {
  const record = getPayloadObject(payload);
  if (!record) return [];

  const rows: RequestParamRow[] = [];
  pushStringRow(rows, record, "quality");
  pushStringRow(rows, record, "aspectRatio");
  pushStringRow(rows, record, "aspect_ratio", "aspectRatio");

  const width = typeof record.width === "number" ? record.width : undefined;
  const height = typeof record.height === "number" ? record.height : undefined;
  if (width && height) {
    rows.push({ labelKey: "dimensions", value: `${width} x ${height}` });
  } else {
    pushStringRow(rows, record, "imageSize", "size");
    pushStringRow(rows, record, "size");
  }

  const duration = typeof record.duration === "number" ? record.duration : undefined;
  if (duration) rows.push({ labelKey: "duration", value: `${duration}s` });

  const outputs = record.numberOfImages ?? record.num_outputs;
  if (typeof outputs === "number") rows.push({ labelKey: "outputs", value: outputs });

  const references = countReferenceInputs(record);
  if (references > 0) rows.push({ labelKey: "references", value: references });

  return rows;
}
