import { i18n } from "@/i18n";
import type { RefImage } from "./reference-image-stack";

type UploadReferenceImage = (ref: RefImage) => Promise<string>;

function isBlobUrl(value: string) {
  return value.startsWith("blob:");
}

function getLocalReferenceUploadRequiredMessage() {
  return (
    i18n.t("canvas:errors.localReferenceUploadRequired") ||
    "Local reference image must be uploaded before generation."
  );
}

export async function resolveReferenceImageUrls(
  refs: readonly RefImage[],
  uploadReferenceImage: UploadReferenceImage,
): Promise<string[]> {
  const urls: string[] = [];

  for (const ref of refs) {
    if (ref.uploadedSrc) {
      urls.push(ref.uploadedSrc);
      continue;
    }

    if (ref.file) {
      urls.push(await uploadReferenceImage(ref));
      continue;
    }

    if (isBlobUrl(ref.src)) {
      throw new Error(getLocalReferenceUploadRequiredMessage());
    }

    urls.push(ref.src);
  }

  return urls;
}
