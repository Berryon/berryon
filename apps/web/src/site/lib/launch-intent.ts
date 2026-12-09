import { appUrl } from "./routes";

type LaunchParamPrimitive = string | number | boolean | null;
export type LaunchParamValue =
  | LaunchParamPrimitive
  | LaunchParamValue[]
  | { [key: string]: LaunchParamValue };

export type LaunchIntent = {
  source?: "marketing";
  toolSlug?: string;
  promptId?: string;
  prompt?: string;
  modelId?: string;
  mode?: string;
  requiresUpload?: boolean;
  params?: Record<string, unknown>;
};

type StringIntentKey = "toolSlug" | "promptId" | "prompt" | "modelId" | "mode";

const BLOCKED_PAYLOAD_KEYS = new Set([
  "base64",
  "blob",
  "data",
  "dataUrl",
  "file",
  "files",
  "localPreviewUrl",
  "previewUrl",
]);

export function encodeLaunchIntent(intent: unknown) {
  return encodeURIComponent(JSON.stringify(sanitizeLaunchIntent(intent)));
}

export function buildLaunchIntentUrl(intent: LaunchIntent) {
  return `${appUrl()}?${new URLSearchParams({ intent: encodeLaunchIntent(intent) })}`;
}

function sanitizeLaunchIntent(intent: unknown): LaunchIntent {
  if (!isPlainObject(intent)) {
    return { source: "marketing" };
  }

  const sanitized: LaunchIntent = { source: "marketing" };
  copyString(intent, sanitized, "toolSlug");
  copyString(intent, sanitized, "promptId");
  copyString(intent, sanitized, "prompt");
  copyString(intent, sanitized, "modelId");
  copyString(intent, sanitized, "mode");

  if (typeof intent.requiresUpload === "boolean") {
    sanitized.requiresUpload = intent.requiresUpload;
  }

  const params = sanitizeParams(intent.params);
  if (params) {
    sanitized.params = params;
  }

  return sanitized;
}

function copyString(source: Record<string, unknown>, target: LaunchIntent, key: StringIntentKey) {
  const value = source[key];
  if (typeof value === "string" && !isUnsafeString(value)) {
    target[key] = value;
  }
}

function sanitizeParams(value: unknown): Record<string, LaunchParamValue> | undefined {
  if (!isPlainObject(value)) {
    return undefined;
  }

  const params: Record<string, LaunchParamValue> = {};
  for (const [key, entry] of Object.entries(value)) {
    const cleanValue = sanitizeParamValue(entry, key);
    if (cleanValue !== undefined) {
      params[key] = cleanValue;
    }
  }

  return Object.keys(params).length > 0 ? params : undefined;
}

function sanitizeParamValue(value: unknown, key: string): LaunchParamValue | undefined {
  if (BLOCKED_PAYLOAD_KEYS.has(key)) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (typeof value === "string") {
    return isUnsafeString(value) ? undefined : value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (Array.isArray(value)) {
    const items = value
      .map((item) => sanitizeParamValue(item, key))
      .filter((item) => item !== undefined);
    return items.length > 0 ? items : undefined;
  }

  if (isPlainObject(value)) {
    const params = sanitizeParams(value);
    return params && Object.keys(params).length > 0 ? params : undefined;
  }

  return undefined;
}

function isUnsafeString(value: string) {
  return value.startsWith("data:") || value.startsWith("blob:");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}
