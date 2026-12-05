import { i18n } from "@/i18n";
import type { RefImage } from "./reference-image-stack";

function isBlobUrl(value: string) {
  return value.startsWith("blob:");
}

function getLocalReferenceUploadRequiredMessage() {
  const fallback = "Local reference image must be uploaded before generation.";
  if (!i18n.isInitialized) return fallback;
  return i18n.t("canvas:errors.localReferenceUploadRequired", {
    defaultValue: fallback,
  });
}

export function getReferenceImageQuoteUrls(refs: readonly RefImage[]): string[] {
  return refs.map((ref) => ref.uploadedSrc || ref.src);
}

export function resolveReferenceImageUrls(refs: readonly RefImage[]): string[] {
  const urls: string[] = [];

  for (const ref of refs) {
    if (ref.uploadedSrc) {
      urls.push(ref.uploadedSrc);
      continue;
    }

    if (ref.file || isBlobUrl(ref.src)) {
      throw new Error(getLocalReferenceUploadRequiredMessage());
    }

    urls.push(ref.src);
  }

  return urls;
}
