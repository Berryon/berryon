import {
  getReferenceImageIssue,
  getReferenceImagePreparationSpec,
  KLING_LONG_IMAGE_MAX_BYTES,
  needsReferenceImagePreparation,
  publicMediaAssets,
  type ReferenceImageFacts,
  type ReferenceImageKind,
} from "@repo/shared";
import { and, inArray, isNotNull } from "drizzle-orm";
import { db } from "../db";
import { aiImages, assets, mediaUploads } from "../db/schema";
import { exploreAssets } from "../db/schema-explore";
import type { IR2Service } from "../services/types";
import type { SubmitGenerationRequest } from "./generation-task-pricing";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { prepareImage } from "./image-processing";
import { isKlingLongImageModel } from "./kling-long-image-references";
import { mediaResourceKey } from "./media-resource-access";
import { mediaCdnUrl } from "./media-url";

const publicResources = new Map(
  Object.values(publicMediaAssets).map((asset) => [new URL(asset.url).pathname.slice(1), asset]),
);

const LEGACY_PREPARE_CONCURRENCY = 4;

export function getTaskReferenceImageSpec(input: SubmitGenerationRequest): {
  kind: ReferenceImageKind;
  urls: string[];
  maxInputBytes?: number;
} | null {
  if (input.type === "image_generate") {
    const urls = [...new Set(input.request.referenceImages ?? [])];
    if (urls.length === 0) return null;
    return {
      kind: "image",
      urls,
      ...(isKlingLongImageModel(input.request.model)
        ? { maxInputBytes: KLING_LONG_IMAGE_MAX_BYTES }
        : {}),
    };
  }
  if (input.type === "image_inpaint") {
    const urls = [...new Set(input.request.referenceImages ?? [])];
    if (urls.length === 0) return null;
    return { kind: "image", urls };
  }
  if (input.type === "video_generate") {
    const urls = [
      ...new Set([
        ...(input.request.referenceImages ?? []),
        ...(input.request.startImage ? [input.request.startImage] : []),
        ...(input.request.endImage ? [input.request.endImage] : []),
      ]),
    ];
    if (urls.length === 0) return null;
    return { kind: "video", urls };
  }
  if (input.type === "video_edit") {
    const urls = [...new Set(input.request.referenceImages ?? [])];
    if (urls.length === 0) return null;
    return { kind: "video", urls };
  }
  return null;
}

export async function readReferenceImageFactsByUrl(
  urls: readonly string[],
): Promise<Map<string, ReferenceImageFacts>> {
  const factsByUrl = new Map<string, ReferenceImageFacts>();
  if (urls.length === 0) return factsByUrl;

  const keyToUrls = new Map<string, string[]>();
  const dbKeys: string[] = [];

  for (const url of urls) {
    let key: string;
    try {
      key = mediaResourceKey(url);
    } catch {
      // Non-CDN URLs can only reach here when a test mocks assertMediaResourceAccess;
      // internal/media only fetches allowlisted Berryon CDN hosts.
      continue;
    }
    const official = publicResources.get(key);
    if (official?.contentType.startsWith("image/")) {
      factsByUrl.set(url, {
        width: official.width,
        height: official.height,
        fileSize: official.bytes,
        mimeType: official.contentType,
      });
      continue;
    }
    const list = keyToUrls.get(key);
    if (list) {
      list.push(url);
    } else {
      keyToUrls.set(key, [url]);
      dbKeys.push(key);
    }
  }

  if (dbKeys.length === 0) return factsByUrl;

  const [uploads, images, library, published] = await Promise.all([
    db
      .select({
        r2Key: mediaUploads.r2Key,
        width: mediaUploads.width,
        height: mediaUploads.height,
        fileSize: mediaUploads.fileSize,
        declaredSize: mediaUploads.declaredSize,
        mimeType: mediaUploads.mimeType,
      })
      .from(mediaUploads)
      .where(and(inArray(mediaUploads.r2Key, dbKeys), isNotNull(mediaUploads.confirmedAt))),
    db
      .select({
        r2Key: aiImages.r2Key,
        width: aiImages.width,
        height: aiImages.height,
        fileSize: aiImages.fileSize,
        mimeType: aiImages.mimeType,
      })
      .from(aiImages)
      .where(inArray(aiImages.r2Key, dbKeys)),
    db
      .select({
        r2Key: assets.r2Key,
        width: assets.width,
        height: assets.height,
        fileSize: assets.fileSize,
        mimeType: assets.mimeType,
      })
      .from(assets)
      .where(inArray(assets.r2Key, dbKeys)),
    db
      .select({
        r2Key: exploreAssets.r2Key,
        width: exploreAssets.width,
        height: exploreAssets.height,
      })
      .from(exploreAssets)
      .where(inArray(exploreAssets.r2Key, dbKeys)),
  ]);

  const factsByKey = new Map<string, ReferenceImageFacts>();
  const recordIfComplete = (key: string | null, facts: ReferenceImageFacts) => {
    if (!key) return;
    const prev = factsByKey.get(key);
    factsByKey.set(key, {
      width: prev?.width && prev.width > 0 ? prev.width : facts.width,
      height: prev?.height && prev.height > 0 ? prev.height : facts.height,
      fileSize: prev?.fileSize && prev.fileSize > 0 ? prev.fileSize : facts.fileSize,
      mimeType: prev?.mimeType ?? facts.mimeType,
    });
  };

  for (const row of uploads) {
    recordIfComplete(row.r2Key, {
      width: row.width,
      height: row.height,
      fileSize: row.fileSize ?? row.declaredSize,
      mimeType: row.mimeType,
    });
  }
  for (const row of images) {
    recordIfComplete(row.r2Key, {
      width: row.width,
      height: row.height,
      fileSize: row.fileSize,
      mimeType: row.mimeType,
    });
  }
  for (const row of library) {
    recordIfComplete(row.r2Key, {
      width: row.width,
      height: row.height,
      fileSize: row.fileSize,
      mimeType: row.mimeType,
    });
  }
  for (const row of published) {
    recordIfComplete(row.r2Key, {
      width: row.width,
      height: row.height,
    });
  }

  for (const [key, matchingUrls] of keyToUrls) {
    const facts = factsByKey.get(key) ?? {};
    for (const url of matchingUrls) {
      factsByUrl.set(url, facts);
    }
  }

  return factsByUrl;
}

/**
 * Validates reference images at submission time against hard upstream limits
 * and returns only the subset of URLs that need on-demand resizing /
 * normalization before provider submission.
 */
export async function evaluateTaskReferenceImages(
  input: SubmitGenerationRequest,
): Promise<string[]> {
  const target = getTaskReferenceImageSpec(input);
  if (!target) return [];

  const factsByUrl = await readReferenceImageFactsByUrl(target.urls);
  const urlsToPrepare: string[] = [];

  for (const [index, url] of target.urls.entries()) {
    const facts = factsByUrl.get(url);
    if (!facts) continue;
    const issue = getReferenceImageIssue(facts, { maxInputBytes: target.maxInputBytes });
    if (issue) {
      throw new GenerationTaskSubmissionError(
        `${issue.message} (reference ${index + 1})`,
        400,
        issue.code,
        { field: "referenceImages", index },
      );
    }
    if (needsReferenceImagePreparation(facts, target.kind)) {
      urlsToPrepare.push(url);
    }
  }

  return urlsToPrepare;
}

/**
 * Legacy-worker fallback for oversized / non-standard reference images.
 * Mirrors the Cloudflare Workflow `ServiceBindingInputPreparer` contract using
 * local Sharp + `generation-prepared/` R2 objects so local dev and self-host
 * receive the same upstream protection.
 */
export async function prepareLegacyReferenceImageUrls(
  taskId: string,
  urls: readonly string[],
  kind: ReferenceImageKind,
  r2Service: Pick<IR2Service, "readBytes" | "upload">,
): Promise<Map<string, string>> {
  const uniqueUrls = [...new Set(urls)];
  const replacements = new Map<string, string>();
  if (uniqueUrls.length === 0) return replacements;

  const spec = getReferenceImagePreparationSpec(kind);
  let cursor = 0;

  await Promise.all(
    Array.from({ length: Math.min(LEGACY_PREPARE_CONCURRENCY, uniqueUrls.length) }, async () => {
      while (cursor < uniqueUrls.length) {
        const index = cursor;
        cursor += 1;
        const sourceUrl = uniqueUrls[index]!;
        const sourceKey = mediaResourceKey(sourceUrl);
        const sourceBytes = await r2Service.readBytes(sourceKey, KLING_LONG_IMAGE_MAX_BYTES);
        const normalized = await prepareImage(sourceBytes, {
          format: spec.imageFormat,
          resizeMaxDimension: spec.resizeMaxDimension,
          maxBytes: spec.maxBytes,
        });
        const targetKey = `generation-prepared/${taskId}/legacy/${index}`;
        const uploaded = await r2Service.upload({
          key: targetKey,
          data: normalized.data,
          contentType: normalized.mimeType,
          metadata: {
            "materialization-version": "1",
            "media-type": "image",
            width: String(normalized.info.width),
            height: String(normalized.info.height),
          },
        });
        replacements.set(sourceUrl, uploaded.url || mediaCdnUrl(targetKey));
      }
    }),
  );

  return replacements;
}

export function replaceReferenceUrlsInArray(
  urls: readonly string[] | undefined,
  replacements: ReadonlyMap<string, string>,
): string[] | undefined {
  if (!urls || replacements.size === 0) return urls ? [...urls] : undefined;
  return urls.map((url) => replacements.get(url) ?? url);
}
