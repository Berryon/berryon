import { normalizeImageFile } from "@/lib/image-upload-file";

const MAX_REFERENCE_IMAGE_BYTES = 20 * 1024 * 1024;
const ACCEPTED_REFERENCE_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export type ReferenceImageState = { file: File; fileName: string; previewUrl: string };

export type ReferenceImageReadResult =
  | (ReferenceImageState & { error: null })
  | {
      file: null;
      error: "referenceReadFailed" | "referenceTooLarge" | "referenceTypeUnsupported";
    };

export async function readReferenceImageFile(file: File): Promise<ReferenceImageReadResult> {
  if (file.size > MAX_REFERENCE_IMAGE_BYTES) {
    return { file: null, error: "referenceTooLarge" };
  }

  try {
    const normalizedFile = await normalizeImageFile(file);
    if (!normalizedFile || !ACCEPTED_REFERENCE_IMAGE_TYPES.has(normalizedFile.type)) {
      return { file: null, error: "referenceTypeUnsupported" };
    }
    return {
      error: null,
      file: normalizedFile,
      fileName: normalizedFile.name,
      previewUrl: URL.createObjectURL(normalizedFile),
    };
  } catch {
    return { file: null, error: "referenceReadFailed" };
  }
}
