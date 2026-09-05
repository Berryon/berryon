const MAX_REFERENCE_IMAGE_BYTES = 20 * 1024 * 1024;
const ACCEPTED_REFERENCE_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export type ReferenceImageState = { file: File; fileName: string; previewUrl: string };

export type ReferenceImageReadResult =
  | (ReferenceImageState & { error: null })
  | {
      file: null;
      error: "referenceReadFailed" | "referenceTooLarge" | "referenceTypeUnsupported";
    };

export function readReferenceImageFile(file: File): ReferenceImageReadResult {
  if (!ACCEPTED_REFERENCE_IMAGE_TYPES.has(file.type)) {
    return { file: null, error: "referenceTypeUnsupported" };
  }
  if (file.size > MAX_REFERENCE_IMAGE_BYTES) {
    return { file: null, error: "referenceTooLarge" };
  }

  return {
    error: null,
    file,
    fileName: file.name,
    previewUrl: URL.createObjectURL(file),
  };
}
