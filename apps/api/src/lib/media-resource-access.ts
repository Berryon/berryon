import {
  isMediaCdnHost,
  MAX_UPLOAD_SIZE,
  mediaKeyFromUrl,
  mediaReferenceSchema,
  publicMediaAssets,
} from "@repo/shared";
import { and, arrayOverlaps, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { getAdminEmails } from "../auth-admin-ids";
import { db } from "../db";
import {
  aiImages,
  assets,
  deliverableAttempts,
  flowShowcases,
  mediaUploads,
  user,
} from "../db/schema";
import { exploreAssets, exploreWorks } from "../db/schema-explore";
import { loadLogoCompositions } from "./composition-provenance";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";

const publicResources = new Map(
  Object.values(publicMediaAssets).map((asset) => [new URL(asset.url).pathname.slice(1), asset]),
);

export function mediaResourceKey(value: string): string {
  const parsed = mediaReferenceSchema.safeParse(value);
  if (!parsed.success)
    throw new GenerationTaskSubmissionError(
      "Upload media before submitting the task",
      400,
      "GENERATION_INPUT_REUPLOAD_REQUIRED",
    );
  const url = new URL(parsed.data);
  // Every media host (canonical plus the legacy aliases) serves the same bucket.
  if (!isMediaCdnHost(url.hostname) || url.search || url.hash) {
    throw new GenerationTaskSubmissionError(
      "Use an uploaded Berryon media resource",
      400,
      "GENERATION_INPUT_REUPLOAD_REQUIRED",
    );
  }
  const key = mediaKeyFromUrl(parsed.data);
  if (!key) {
    throw new GenerationTaskSubmissionError(
      "Invalid media resource URL",
      400,
      "GENERATION_INPUT_REUPLOAD_REQUIRED",
    );
  }
  return key;
}

/** Resolve permission from the official resource pool or persisted ownership/publication. */
export async function assertMediaResourceAccess(
  userId: string,
  urls: readonly string[],
): Promise<void> {
  await assertMediaResourceKeyAccess(userId, urls.map(mediaResourceKey));
}

type MediaAccessOptions = {
  reader?: Pick<typeof db, "select">;
  /** Showcase grants permit generation, but cannot authorize another grant. */
  includeShowcases?: boolean;
};

export async function assertMediaResourceKeyAccess(
  userId: string,
  keys: readonly string[],
  options?: MediaAccessOptions,
): Promise<void> {
  const permitted = await accessibleMediaResourceKeys(userId, keys, options);
  if (keys.some((key) => !permitted.has(key)))
    throw new GenerationTaskSubmissionError(
      "Media is not confirmed or accessible to this account",
      403,
      "GENERATION_INPUT_REUPLOAD_REQUIRED",
    );
}

export async function accessibleMediaResourceKeys(
  userId: string,
  resourceKeys: readonly string[],
  { reader = db, includeShowcases = true }: MediaAccessOptions = {},
) {
  const keys = [...new Set(resourceKeys)].filter((key) => !publicResources.has(key));
  const permitted = new Set(resourceKeys.filter((key) => publicResources.has(key)));
  if (keys.length === 0) return permitted;
  const [images, library, uploads] = await Promise.all([
    reader
      .select({ key: aiImages.r2Key })
      .from(aiImages)
      .where(
        and(
          eq(aiImages.userId, userId),
          eq(aiImages.status, "completed"),
          inArray(aiImages.r2Key, keys),
        ),
      ),
    reader
      .select({ key: assets.r2Key })
      .from(assets)
      .where(and(eq(assets.userId, userId), inArray(assets.r2Key, keys))),
    reader
      .select({ key: mediaUploads.r2Key })
      .from(mediaUploads)
      .where(
        and(
          eq(mediaUploads.userId, userId),
          isNotNull(mediaUploads.confirmedAt),
          inArray(mediaUploads.r2Key, keys),
        ),
      ),
  ]);
  for (const row of [...images, ...library, ...uploads])
    if (row.key !== null) permitted.add(row.key);
  const bases = keys.filter(
    (key) =>
      (key.startsWith("generation-prepared/") ||
        /^generation-results\/[^/]+\/[^/]+-logo\/\d+$/.test(key)) &&
      !permitted.has(key),
  );
  for (const { baseKey } of await loadLogoCompositions(userId, bases, undefined, reader))
    permitted.add(baseKey);
  // A carousel style reference is the raw plate of an accepted, owner-scoped cover.
  // Resolve the exact completed result key before granting access to its sibling object.
  const plates = new Map<string, string>();
  for (const key of keys) {
    const finalKey = key.replace(/^(generation-results\/[^/]+\/[^/]+)-plate(\/\d+)$/, "$1$2");
    if (finalKey !== key) plates.set(finalKey, key);
  }
  if (plates.size) {
    const accepted = await reader
      .select({ key: aiImages.r2Key, metadata: deliverableAttempts.metadata })
      .from(aiImages)
      .innerJoin(deliverableAttempts, eq(deliverableAttempts.resultAssetId, aiImages.id))
      .where(
        and(
          eq(aiImages.userId, userId),
          eq(aiImages.status, "completed"),
          inArray(aiImages.r2Key, [...plates.keys()]),
        ),
      );
    for (const row of accepted) {
      if (row.key && row.metadata.deliverable?.render?.template === "carousel")
        permitted.add(plates.get(row.key)!);
    }
  }
  const missing = keys.filter((key) => !permitted.has(key));
  if (missing.length === 0) return permitted;
  const exploreKeys = reader
    .select({ key: exploreAssets.r2Key })
    .from(exploreAssets)
    .innerJoin(exploreWorks, eq(exploreAssets.workId, exploreWorks.id))
    .where(
      and(
        inArray(exploreAssets.r2Key, missing),
        eq(exploreWorks.isPublic, true),
        eq(exploreWorks.remixAllowed, true),
        isNull(exploreWorks.deletedAt),
      ),
    );
  const published = includeShowcases
    ? await exploreKeys.unionAll(visibleShowcaseKeys(reader, userId, missing))
    : await exploreKeys;
  for (const row of published) permitted.add(row.key);
  return permitted;
}

function visibleShowcaseKeys(reader: Pick<typeof db, "select">, userId: string, missing: string[]) {
  // Check current visibility and the caller's email in the same query as Explore.
  // The overlap predicate can use the GIN index before expanding matching snapshots.
  const showcaseKeys = reader
    .select({ key: sql<string>`unnest(${flowShowcases.mediaKeys})`.as("key") })
    .from(flowShowcases)
    .innerJoin(user, eq(user.id, userId))
    .where(
      and(
        arrayOverlaps(flowShowcases.mediaKeys, missing),
        or(
          eq(flowShowcases.visibility, "public"),
          inArray(sql`lower(${user.email})`, [...getAdminEmails()]),
        ),
      ),
    )
    .as("showcase_keys");
  return reader
    .select({ key: showcaseKeys.key })
    .from(showcaseKeys)
    .where(inArray(showcaseKeys.key, missing));
}

/** Pricing uses resource metadata. Unknown dimensions are never quoted as a small image. */
export async function readVerifiedImageDimensions(
  url: string,
): Promise<{ width: number; height: number }> {
  const key = mediaResourceKey(url);
  const official = publicResources.get(key);
  if (official?.contentType.startsWith("image/") && official.width && official.height)
    return { width: official.width, height: official.height };
  const [upload] = await db
    .select({ width: mediaUploads.width, height: mediaUploads.height })
    .from(mediaUploads)
    .where(and(eq(mediaUploads.r2Key, key), isNotNull(mediaUploads.confirmedAt)));
  if (upload?.width && upload.height) return { width: upload.width, height: upload.height };
  const [image] = await db.select().from(aiImages).where(eq(aiImages.r2Key, key));
  // Generated dimensions come from the materializer's byte inspection.
  if (image?.source === "ai" && image.width > 0 && image.height > 0)
    return { width: image.width, height: image.height };
  // An existing resource predating upload receipts is inspected once, at the resource boundary.
  const { readR2Bytes } = await import("./r2");
  const { inspectUploadedImage } = await import("./media-upload-service");
  const [asset] = image ? [] : await db.select().from(assets).where(eq(assets.r2Key, key));
  const owner = image ?? asset;
  if (!owner)
    throw new GenerationTaskSubmissionError(
      "Image metadata is unavailable; upload the image first",
      400,
      "GENERATION_INPUT_REUPLOAD_REQUIRED",
    );
  const metadata = await inspectUploadedImage(await readR2Bytes(key, MAX_UPLOAD_SIZE));
  await db
    .insert(mediaUploads)
    .values({
      userId: owner.userId,
      purpose: "canvas",
      r2Key: key,
      stagingKey: `verified-existing/${key}`,
      filename: "existing-image",
      declaredSize: metadata.fileSize,
      ...metadata,
      confirmedAt: new Date(),
    })
    .onConflictDoNothing();
  return metadata;
}

export function collectMediaReferences(value: unknown): string[] {
  const fields = new Set([
    "assetUrl",
    "url",
    "src",
    "videoUrl",
    "sourceVideoUrl",
    "thumbnailUrl",
    "localPreviewUrl",
  ]);
  const pending = [value];
  const references: string[] = [];
  while (pending.length) {
    const current = pending.pop();
    if (!current || typeof current !== "object") continue;
    for (const [key, item] of Object.entries(current)) {
      if (fields.has(key) && typeof item === "string") references.push(item);
      else if (key === "referenceUrls" && Array.isArray(item))
        references.push(...item.filter((v): v is string => typeof v === "string"));
      else if (item && typeof item === "object") pending.push(item);
    }
  }
  return references;
}
