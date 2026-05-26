import { randomUUID } from "node:crypto";
import { getDb } from "../../db";
import {
  aiImages,
  exploreAssets,
  exploreCategories,
  exploreWorks,
  generationTasks,
} from "../../db/schema";

export type SeededTaskResult = {
  taskId: string;
  mediaId: string;
  r2Key: string;
  imageUrl: string;
  requestPayload: {
    projectId: string;
    prompt: string;
    model: string;
    aspectRatio: string;
    imageSize: string;
    numberOfImages: number;
  };
};

export type SeededExploreWork = SeededTaskResult & {
  workId: string;
  assetId: string;
  slug: string;
};

export async function seedExploreCategory(options: {
  slug: string;
  labelZh?: string;
  labelEn?: string;
  descriptionZh?: string | null;
  descriptionEn?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}) {
  await getDb()
    .insert(exploreCategories)
    .values({
      slug: options.slug,
      labelZh: options.labelZh ?? options.slug,
      labelEn: options.labelEn ?? options.slug,
      descriptionZh: options.descriptionZh ?? null,
      descriptionEn: options.descriptionEn ?? null,
      sortOrder: options.sortOrder ?? 10,
      isActive: options.isActive ?? true,
    })
    .onConflictDoUpdate({
      target: exploreCategories.slug,
      set: {
        labelZh: options.labelZh ?? options.slug,
        labelEn: options.labelEn ?? options.slug,
        descriptionZh: options.descriptionZh ?? null,
        descriptionEn: options.descriptionEn ?? null,
        sortOrder: options.sortOrder ?? 10,
        isActive: options.isActive ?? true,
        updatedAt: new Date(),
      },
    });
}

function resolveReservationStatus(status: "succeeded" | "failed" | "running") {
  if (status === "failed") {
    return "refunded";
  }
  if (status === "running") {
    return "reserved";
  }
  return "consumed";
}

export async function seedImageTask(options: {
  userId: string;
  projectId: string;
  status?: "succeeded" | "failed" | "running";
  prompt?: string;
}): Promise<SeededTaskResult> {
  const db = getDb();
  const taskId = randomUUID();
  const mediaId = randomUUID();
  const prompt = options.prompt ?? "cinematic glass studio, product render, soft rim light";
  const status = options.status ?? "succeeded";
  const r2Key = `projects/${options.projectId}/images/${mediaId}.png`;
  const imageUrl = `https://img.berryon.art/${r2Key}`;
  const requestPayload = {
    projectId: options.projectId,
    prompt,
    model: "nano-banana-2",
    aspectRatio: "4:3",
    imageSize: "1K",
    numberOfImages: 1,
  };

  await db.insert(aiImages).values({
    id: mediaId,
    projectId: options.projectId,
    userId: options.userId,
    source: "ai",
    mediaType: "image",
    prompt,
    model: "nano-banana-2",
    aspectRatio: "4:3",
    imageSize: "1K",
    r2Key,
    r2Url: imageUrl,
    width: 1024,
    height: 768,
    fileSize: 512_000,
    mimeType: "image/png",
    creditsUsed: 8,
    status: "completed",
  });

  await db.insert(generationTasks).values({
    id: taskId,
    projectId: options.projectId,
    userId: options.userId,
    type: "image_generate",
    status,
    priority: 0,
    requestPayload,
    provider: "fal",
    providerModel: "nano-banana-2",
    creditsReserved: 8,
    creditsFromPermanent: 8,
    creditsReservationStatus: resolveReservationStatus(status),
    attemptCount: status === "running" ? 1 : 0,
    resultImageId: mediaId,
    resultImageIds: [mediaId],
    resultUrls: [imageUrl],
    results: [{ mediaId, url: imageUrl, mediaType: "image" }],
    startedAt: new Date("2026-04-20T10:00:00.000Z"),
    finishedAt: status === "running" ? null : new Date("2026-04-20T10:01:00.000Z"),
  });

  return { taskId, mediaId, r2Key, imageUrl, requestPayload };
}

export async function seedProjectMedia(options: {
  userId: string;
  projectId: string;
  mediaType?: "image" | "video" | "audio";
  status?: string;
  r2Url?: string;
  width?: number;
  height?: number;
  source?: string;
  prompt?: string | null;
  model?: string | null;
}) {
  const db = getDb();
  const mediaId = randomUUID();
  const mediaType = options.mediaType ?? "image";
  const extension = mediaType === "video" ? "mp4" : "png";
  const r2Key = `projects/${options.projectId}/${mediaType}s/${mediaId}.${extension}`;
  const r2Url = options.r2Url ?? `https://img.berryon.art/${r2Key}`;

  await db.insert(aiImages).values({
    id: mediaId,
    projectId: options.projectId,
    userId: options.userId,
    source: options.source ?? "upload",
    mediaType,
    prompt: options.prompt ?? null,
    model: options.model ?? null,
    r2Key,
    r2Url,
    width: options.width ?? 1024,
    height: options.height ?? 768,
    fileSize: 512_000,
    mimeType: mediaType === "video" ? "video/mp4" : "image/png",
    duration: mediaType === "video" ? 5 : null,
    creditsUsed: 0,
    status: options.status ?? "completed",
  });

  return { mediaId, r2Key, r2Url, mediaType };
}

export async function seedExploreWork(options: {
  userId: string;
  projectId: string;
  title?: string;
  category?: string | null;
  publicCategorySlug?: string | null;
  promptVisibility?: "public" | "hidden";
  isPublic?: boolean;
  deletedAt?: Date | null;
}): Promise<SeededExploreWork> {
  const db = getDb();
  const taskResult = await seedImageTask({
    userId: options.userId,
    projectId: options.projectId,
    prompt: "public gallery prompt with detailed lighting instructions",
  });
  const workId = randomUUID();
  const assetId = randomUUID();
  const slug = `explore-work-${randomUUID()}`;
  const publishedR2Key = `explore/${workId}/assets/${assetId}.png`;
  const publishedUrl = `https://img.berryon.art/${publishedR2Key}`;

  await db.insert(exploreWorks).values({
    id: workId,
    slug,
    userId: options.userId,
    projectId: options.projectId,
    title: options.title ?? "Cinematic Product Study",
    description: "A public explore work seeded from a completed generation.",
    category: options.category ?? "product",
    publicCategorySlug: options.publicCategorySlug ?? null,
    tags: ["studio", "lighting"],
    coverAssetId: assetId,
    isPublic: options.isPublic ?? true,
    promptVisibility: options.promptVisibility ?? "public",
    referencesVisibility: "hidden",
    remixAllowed: true,
    deletedAt: options.deletedAt ?? null,
    createdAt: new Date("2026-04-21T10:00:00.000Z"),
    updatedAt: new Date("2026-04-21T10:00:00.000Z"),
  });

  await db.insert(exploreAssets).values({
    id: assetId,
    workId,
    generationTaskId: taskResult.taskId,
    mediaId: taskResult.mediaId,
    mediaType: "image",
    sortOrder: 0,
    title: "Hero frame",
    promptSnapshot: taskResult.requestPayload.prompt,
    requestPayloadSnapshot: taskResult.requestPayload,
    provider: "fal",
    providerModel: "nano-banana-2",
    r2Key: publishedR2Key,
    resultUrlSnapshot: publishedUrl,
    width: 1024,
    height: 768,
  });

  return { ...taskResult, imageUrl: publishedUrl, workId, assetId, slug };
}
