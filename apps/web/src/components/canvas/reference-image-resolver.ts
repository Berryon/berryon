import { i18n } from "@/i18n";
import type { RefImage } from "./reference-image-stack";

function isBlobUrl(value: string) {
  return value.startsWith("blob:");
}

function getLocalReferenceUploadRequiredMessage() {
  return (
    i18n.t("canvas:errors.localReferenceUploadRequired") ||
    "Local reference image must be uploaded before generation."
  );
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
