import {
  KLING_V4_LONG_IMAGE_MODEL_ID,
  type KlingLongImageRequestFields,
  klingLongImageReferenceIssue,
  klingLongImageRequestIssue,
  publicMediaAssets,
} from "@repo/shared";
import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "../db";
import { aiImages, mediaUploads } from "../db/schema";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { mediaResourceKey } from "./media-resource-access";

const publicResources = new Map(
  Object.values(publicMediaAssets).map((asset) => [new URL(asset.url).pathname.slice(1), asset]),
);

export function assertKlingLongImageRequest(request: KlingLongImageRequestFields): void {
  const problem = klingLongImageRequestIssue(request);
  if (!problem) return;
  throw new GenerationTaskSubmissionError(problem.message, 400, problem.code, {
    field: String(problem.path[0] ?? "longImage"),
  });
}

export async function assertKlingLongImageReferenceFiles(urls: readonly string[]): Promise<void> {
  for (const [index, url] of urls.entries()) {
    const facts = await readReferenceFacts(url);
    const problem = klingLongImageReferenceIssue(facts);
    if (!problem) continue;
    throw new GenerationTaskSubmissionError(
      `${problem.message} (reference ${index + 1})`,
      400,
      problem.code,
      {
        field: "referenceImages",
        index,
      },
    );
  }
}

async function readReferenceFacts(url: string): Promise<{
  width?: number;
  height?: number;
  fileSize?: number;
  mimeType?: string;
}> {
  const key = mediaResourceKey(url);
  const official = publicResources.get(key);
  if (official?.contentType.startsWith("image/") && official.width && official.height) {
    return {
      width: official.width,
      height: official.height,
      fileSize: official.bytes,
      mimeType: official.contentType,
    };
  }
  const [upload] = await db
    .select({
      width: mediaUploads.width,
      height: mediaUploads.height,
      fileSize: mediaUploads.fileSize,
      declaredSize: mediaUploads.declaredSize,
      mimeType: mediaUploads.mimeType,
    })
    .from(mediaUploads)
    .where(and(eq(mediaUploads.r2Key, key), isNotNull(mediaUploads.confirmedAt)));
  if (upload?.width && upload.height) {
    return {
      width: upload.width,
      height: upload.height,
      fileSize: upload.fileSize ?? upload.declaredSize,
      mimeType: upload.mimeType,
    };
  }
  const [image] = await db
    .select({
      width: aiImages.width,
      height: aiImages.height,
      fileSize: aiImages.fileSize,
      mimeType: aiImages.mimeType,
    })
    .from(aiImages)
    .where(eq(aiImages.r2Key, key));
  if (image?.width && image.height) return image;
  throw new GenerationTaskSubmissionError(
    "Kling Image 4.0 Long Image references need known dimensions. Upload the image again.",
    400,
    "KLING_LONG_IMAGE_REF_DIMENSIONS",
    { field: "referenceImages" },
  );
}

export function isKlingLongImageModel(model: string | undefined): boolean {
  return model === KLING_V4_LONG_IMAGE_MODEL_ID;
}
