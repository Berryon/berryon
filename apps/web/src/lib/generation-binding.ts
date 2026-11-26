export type SerializableMetaValue =
  | string
  | number
  | boolean
  | null
  | SerializableMetaValue[]
  | { [key: string]: SerializableMetaValue | undefined };

export type SerializableMetaObject = {
  [key: string]: SerializableMetaValue | undefined;
};

export type GenerationBindingStatus = "pending" | "succeeded" | "failed" | "cancelled" | "applied";
export type GenerationBindingMediaType = "image" | "video";

export interface GenerationBinding extends SerializableMetaObject {
  version: 1;
  taskId: string;
  outputIndex: number;
  status: GenerationBindingStatus;
  mediaType: GenerationBindingMediaType;
  mediaId?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isGenerationStatus(value: unknown): value is GenerationBindingStatus {
  return (
    value === "pending" ||
    value === "succeeded" ||
    value === "failed" ||
    value === "cancelled" ||
    value === "applied"
  );
}

function isGenerationMediaType(value: unknown): value is GenerationBindingMediaType {
  return value === "image" || value === "video";
}

function parseGenerationBinding(value: unknown): GenerationBinding | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    value.version !== 1 ||
    typeof value.taskId !== "string" ||
    typeof value.outputIndex !== "number" ||
    !Number.isInteger(value.outputIndex) ||
    value.outputIndex < 0 ||
    !isGenerationStatus(value.status) ||
    !isGenerationMediaType(value.mediaType)
  ) {
    return null;
  }

  if (value.mediaId !== undefined && typeof value.mediaId !== "string") {
    return null;
  }

  const binding: GenerationBinding = {
    version: 1,
    taskId: value.taskId,
    outputIndex: value.outputIndex,
    status: value.status,
    mediaType: value.mediaType,
  };

  if (typeof value.mediaId === "string") {
    binding.mediaId = value.mediaId;
  }

  return binding;
}

export function readGenerationBinding(meta: unknown): GenerationBinding | null {
  if (!isRecord(meta)) {
    return null;
  }

  const nested = parseGenerationBinding(meta.generation);
  if (nested) {
    return nested;
  }

  if (meta.source === "generating" && typeof meta.taskId === "string") {
    return {
      version: 1,
      taskId: meta.taskId,
      outputIndex: 0,
      status: "pending",
      mediaType: isGenerationMediaType(meta.mediaType) ? meta.mediaType : "image",
    };
  }

  return null;
}

export function writeGenerationBinding(
  meta: SerializableMetaObject | undefined,
  binding: GenerationBinding,
): SerializableMetaObject {
  // Sanitize to strip undefined values — tldraw validates that all meta values
  // are JSON-serializable. The caller may spread shape.meta which can contain
  // undefined fields (e.g., from older shapes).
  return sanitizeSerializableMeta({
    ...(meta ?? {}),
    generation: { ...binding },
  });
}

export function sanitizeSerializableMeta(value: Record<string, unknown>): SerializableMetaObject {
  const clean: SerializableMetaObject = {};

  for (const [key, item] of Object.entries(value)) {
    const sanitized = sanitizeSerializableValue(item);
    if (sanitized !== undefined) {
      clean[key] = sanitized;
    }
  }

  return clean;
}

function sanitizeSerializableValue(value: unknown): SerializableMetaValue | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return value;
  }

  // NaN and ±Infinity are not JSON: persistence would silently turn them into null.
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }

  if (Array.isArray(value)) {
    const sanitizedItems = value
      .map((item) => sanitizeSerializableValue(item))
      .filter((item): item is SerializableMetaValue => item !== undefined);

    return sanitizedItems;
  }

  if (isRecord(value)) {
    return sanitizeSerializableMeta(value);
  }

  return undefined;
}
