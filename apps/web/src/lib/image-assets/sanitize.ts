import type { GenerationTaskMoodboardMetadata, MidjourneyOptions } from "@repo/shared";
import type { GenerationBinding } from "../generation-binding";
import { type SerializableMetaValue, sanitizeSerializableMeta } from "../generation-binding";

/**
 * Strip undefined values from meta objects before passing to tldraw.
 * tldraw validates that all meta values are JSON-serializable — undefined causes a crash.
 */
export function sanitizeMeta(
  meta: Record<string, unknown>,
): Record<string, SerializableMetaValue | undefined> {
  return sanitizeSerializableMeta(meta);
}

// Metadata for AI-generated images
export interface ImageMeta {
  source:
    | "ai-generated"
    | "uploaded"
    | "draft"
    | "generating"
    | "uploading"
    | "decomposing"
    | "decomposed-layer";
  generation?: GenerationBinding;
  // Display name shown above the shape on canvas
  name?: string;
  // Media type: image or video
  mediaType?: "image" | "video";
  // Task ID for generating or uploading images
  taskId?: string;
  // AI generation info (only for ai-generated)
  modelId?: string;
  modelName?: string;
  moodboard?: GenerationTaskMoodboardMetadata;
  prompt?: string;
  artifactIntent?: string;
  // Source shapes for a revision; provenance only, never visibility or validity.
  supersedesShapeIds?: string[];
  aspectRatio?: string;
  imageSize?: string;
  // Reopening a shape restores the quality chosen at generation time.
  quality?: string;
  // Restore the requested size, which can differ from the output originalWidth/originalHeight.
  requestedWidth?: number;
  requestedHeight?: number;
  midjourneyOptions?: MidjourneyOptions;
  generatedAt?: number;
  // Database image ID (for berryon backend)
  imageId?: string;
  // Video URL (for video placeholders, opens in new tab on click)
  videoUrl?: string;
  // Video duration in seconds (for video shapes)
  duration?: number;
  // Video resolution requested from the provider
  resolution?: string;
  // Source video URL for derived video edits
  sourceVideoUrl?: string;
  // Image dimensions (for all images)
  originalWidth?: number;
  originalHeight?: number;
  // Upload info (for uploading images)
  uploadTaskId?: string;
  localPreviewUrl?: string; // Temporary base64 preview during upload
  originalFileName?: string;
  // Layer decomposition fields
  layerType?: "background" | "subject";
  layerIndex?: number;
  decompositionSourceId?: string;
  // Index signature for JsonObject compatibility
  [key: string]: SerializableMetaValue | undefined;
}
