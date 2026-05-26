import { randomUUID } from "node:crypto";
import type { ListExploreProjectMedia, UpdateExploreAssets, UpdateExploreWork } from "@repo/shared";
import { and, desc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "../db";
import { aiImages, exploreAssets, exploreWorks, generationTasks } from "../db/schema";
import type { IR2Service } from "../services/types";
import { assertActiveExploreCategory } from "./explore-category-service";
import { copyExploreAssetSnapshot } from "./explore-published-assets";
import { asMediaType, getPromptFromPayload, parseCursor } from "./explore-service-helpers";

type ErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND";
type MakeExploreError = (message: string, status: number, code: ErrorCode) => Error;
type ExploreR2Service = Pick<IR2Service, "copyObject">;
type PreparedExploreAsset = {
  selection: UpdateExploreAssets["selectedMedia"][number];
  media: typeof aiImages.$inferSelect;
  assetId: string;
  r2Key: string;
  r2Url: string;
  generationTaskId: string | null;
  promptSnapshot: string | null;
  requestPayloadSnapshot: unknown;
  provider: string;
  providerModel: string;
  width: number;
  height: number;
  duration: number | null;
};

function toIso(date: Date) {
  return date.toISOString();
}

function createMediaCursor(media: Pick<typeof aiImages.$inferSelect, "createdAt" | "id">) {
  return `${media.createdAt.toISOString()}|${media.id}`;
}

async function getOwnedActiveWork(userId: string, workId: string, makeError: MakeExploreError) {
  const [work] = await db
    .select()
    .from(exploreWorks)
    .where(and(eq(exploreWorks.id, workId), isNull(exploreWorks.deletedAt)))
    .limit(1);

  if (!work) {
    throw makeError("Explore work not found", 404, "NOT_FOUND");
  }
  if (work.userId !== userId) {
    throw makeError("You do not have access to this work", 403, "FORBIDDEN");
  }
  return work;
}

const validProjectMediaConditions = (userId: string, projectId: string) => [
  eq(aiImages.userId, userId),
  eq(aiImages.projectId, projectId),
  eq(aiImages.status, "completed"),
  inArray(aiImages.mediaType, ["image", "video"]),
  sql<boolean>`${aiImages.r2Url} <> ''`,
  gt(aiImages.width, 0),
  gt(aiImages.height, 0),
];

export async function updateExploreWorkRecord(
  userId: string,
  input: UpdateExploreWork,
  makeError: MakeExploreError,
) {
  const work = await getOwnedActiveWork(userId, input.workId, makeError);
  const publicCategorySlug =
    input.publicCategorySlug === undefined
      ? undefined
      : await assertActiveExploreCategory(input.publicCategorySlug, makeError);

  if (input.coverAssetId) {
    const [coverAsset] = await db
      .select({ id: exploreAssets.id })
      .from(exploreAssets)
      .where(and(eq(exploreAssets.id, input.coverAssetId), eq(exploreAssets.workId, work.id)))
      .limit(1);
    if (!coverAsset) {
      throw makeError("Cover asset must belong to this work", 400, "BAD_REQUEST");
    }
  }

  await db
    .update(exploreWorks)
    .set({
      ...(input.title !== undefined && { title: input.title }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.category !== undefined && { category: input.category }),
      ...(input.publicCategorySlug !== undefined && { publicCategorySlug }),
      ...(input.tags !== undefined && { tags: input.tags }),
      ...(input.promptVisibility !== undefined && { promptVisibility: input.promptVisibility }),
      ...(input.referencesVisibility !== undefined && {
        referencesVisibility: input.referencesVisibility,
      }),
      ...(input.remixAllowed !== undefined && { remixAllowed: input.remixAllowed }),
      ...(input.coverAssetId !== undefined && { coverAssetId: input.coverAssetId }),
      updatedAt: new Date(),
    })
    .where(eq(exploreWorks.id, work.id));

  return work.id;
}

export async function listExploreProjectMediaForWork(
  userId: string,
  input: ListExploreProjectMedia,
  makeError: MakeExploreError,
) {
  const work = await getOwnedActiveWork(userId, input.workId, makeError);
  if (!work.projectId) {
    throw makeError("Source project is no longer available", 400, "BAD_REQUEST");
  }
  const cursor = parseCursor(input.cursor);
  if (input.cursor != null && !cursor) {
    throw makeError("Invalid cursor", 400, "BAD_REQUEST");
  }

  const conditions = validProjectMediaConditions(userId, work.projectId);
  if (cursor) {
    conditions.push(
      or(
        lt(aiImages.createdAt, cursor.updatedAt),
        and(eq(aiImages.createdAt, cursor.updatedAt), sql`${aiImages.id} < ${cursor.id}`),
      )!,
    );
  }

  const [currentAssets, mediaRows] = await Promise.all([
    db
      .select()
      .from(exploreAssets)
      .where(eq(exploreAssets.workId, work.id))
      .orderBy(exploreAssets.sortOrder, exploreAssets.createdAt),
    db
      .select()
      .from(aiImages)
      .where(and(...conditions))
      .orderBy(desc(aiImages.createdAt), desc(aiImages.id))
      .limit(input.size + 1),
  ]);
  const pageRows = mediaRows.slice(0, input.size);
  const assetsByMediaId = new Map<string, (typeof currentAssets)[number]>();
  for (const asset of currentAssets) {
    if (asset.mediaId) {
      assetsByMediaId.set(asset.mediaId, asset);
    }
  }

  return {
    work: { id: work.id, projectId: work.projectId, coverAssetId: work.coverAssetId },
    currentAssets: currentAssets.map((asset) => ({
      assetId: asset.id,
      mediaId: asset.mediaId ?? asset.id,
      mediaType: asMediaType(asset.mediaType),
      url: asset.resultUrlSnapshot,
      width: asset.width,
      height: asset.height,
      duration: asset.duration,
      title: asset.title,
      sortOrder: asset.sortOrder,
    })),
    media: pageRows.map((media) => {
      const selectedAsset = assetsByMediaId.get(media.id);
      return {
        id: media.id,
        projectId: media.projectId,
        mediaType: asMediaType(media.mediaType),
        url: media.r2Url,
        width: media.width,
        height: media.height,
        duration: media.duration,
        source: media.source,
        prompt: media.prompt,
        model: media.model,
        createdAt: toIso(media.createdAt),
        assetId: selectedAsset?.id ?? null,
        isSelected: Boolean(selectedAsset),
        sortOrder: selectedAsset?.sortOrder ?? null,
        title: selectedAsset?.title ?? media.originalFileName ?? null,
      };
    }),
    nextCursor:
      mediaRows.length > input.size ? createMediaCursor(pageRows[pageRows.length - 1]!) : null,
  };
}

type GenerationTaskSnapshot = Pick<
  typeof generationTasks.$inferSelect,
  | "id"
  | "requestPayload"
  | "provider"
  | "providerModel"
  | "resultImageId"
  | "resultVideoId"
  | "resultImageIds"
  | "results"
>;

function taskMatchesMedia(task: GenerationTaskSnapshot, mediaId: string) {
  return (
    task.resultImageId === mediaId ||
    task.resultVideoId === mediaId ||
    task.resultImageIds?.includes(mediaId) ||
    task.results?.some((result) => result.mediaId === mediaId)
  );
}

export async function updateExploreAssetsForWork(
  userId: string,
  input: UpdateExploreAssets,
  makeError: MakeExploreError,
  r2Service: ExploreR2Service,
) {
  const mediaIds = input.selectedMedia.map((media) => media.mediaId);
  if (new Set(mediaIds).size !== mediaIds.length) {
    throw makeError("Selected media must be unique", 400, "BAD_REQUEST");
  }

  const work = await getOwnedActiveWork(userId, input.workId, makeError);
  if (!work.projectId) {
    throw makeError("Source project is no longer available", 400, "BAD_REQUEST");
  }

  const mediaRows = await db
    .select()
    .from(aiImages)
    .where(
      and(...validProjectMediaConditions(userId, work.projectId), inArray(aiImages.id, mediaIds)),
    );
  if (mediaRows.length !== mediaIds.length) {
    throw makeError("Selected media must belong to this work project", 400, "BAD_REQUEST");
  }

  const existingAssets = await db
    .select()
    .from(exploreAssets)
    .where(and(eq(exploreAssets.workId, work.id), inArray(exploreAssets.mediaId, mediaIds)));
  const existingAssetByMediaId = new Map<string, (typeof existingAssets)[number]>();
  for (const asset of existingAssets) {
    if (asset.mediaId) {
      existingAssetByMediaId.set(asset.mediaId, asset);
    }
  }

  const mediaIdsNeedingSnapshots = mediaIds.filter(
    (mediaId) => !existingAssetByMediaId.has(mediaId),
  );
  const tasks: GenerationTaskSnapshot[] =
    mediaIdsNeedingSnapshots.length === 0
      ? []
      : await db
          .select({
            id: generationTasks.id,
            requestPayload: generationTasks.requestPayload,
            provider: generationTasks.provider,
            providerModel: generationTasks.providerModel,
            resultImageId: generationTasks.resultImageId,
            resultVideoId: generationTasks.resultVideoId,
            resultImageIds: generationTasks.resultImageIds,
            results: generationTasks.results,
          })
          .from(generationTasks)
          .where(
            and(
              eq(generationTasks.userId, userId),
              eq(generationTasks.projectId, work.projectId),
              eq(generationTasks.status, "succeeded"),
            ),
          );
  const mediaById = new Map(mediaRows.map((media) => [media.id, media]));
  const preparedAssets: PreparedExploreAsset[] = [];
  for (const selection of input.selectedMedia) {
    const media = mediaById.get(selection.mediaId)!;
    const existingAsset = existingAssetByMediaId.get(media.id);
    if (existingAsset) {
      preparedAssets.push({
        selection,
        media,
        assetId: existingAsset.id,
        generationTaskId: existingAsset.generationTaskId,
        promptSnapshot: existingAsset.promptSnapshot,
        requestPayloadSnapshot: existingAsset.requestPayloadSnapshot,
        provider: existingAsset.provider,
        providerModel: existingAsset.providerModel,
        r2Key: existingAsset.r2Key,
        r2Url: existingAsset.resultUrlSnapshot,
        width: existingAsset.width,
        height: existingAsset.height,
        duration: existingAsset.duration,
      });
      continue;
    }

    const assetId = randomUUID();
    const copied = await copyExploreAssetSnapshot({
      r2Service,
      workId: work.id,
      assetId,
      media,
    });
    const task = tasks.find((candidate) => taskMatchesMedia(candidate, media.id));
    preparedAssets.push({
      selection,
      media,
      assetId,
      generationTaskId: task?.id ?? null,
      promptSnapshot: task ? getPromptFromPayload(task.requestPayload) : media.prompt,
      requestPayloadSnapshot: task?.requestPayload ?? null,
      provider: task?.provider ?? (media.source === "upload" ? "upload" : "unknown"),
      providerModel: task?.providerModel ?? media.model ?? "unknown",
      r2Key: copied.r2Key,
      r2Url: copied.r2Url,
      width: media.width,
      height: media.height,
      duration: media.duration,
    });
  }

  return db.transaction(async (tx) => {
    const [lockedWork] = await tx
      .select()
      .from(exploreWorks)
      .where(and(eq(exploreWorks.id, input.workId), isNull(exploreWorks.deletedAt)))
      .for("update");

    if (!lockedWork) {
      throw makeError("Explore work not found", 404, "NOT_FOUND");
    }
    if (lockedWork.userId !== userId) {
      throw makeError("You do not have access to this work", 403, "FORBIDDEN");
    }
    if (lockedWork.projectId !== work.projectId) {
      throw makeError("Source project changed while updating assets", 400, "BAD_REQUEST");
    }

    await tx.delete(exploreAssets).where(eq(exploreAssets.workId, work.id));
    const insertedAssets = await tx
      .insert(exploreAssets)
      .values(
        preparedAssets.map((prepared, index) => {
          const { media, selection } = prepared;
          return {
            id: prepared.assetId,
            workId: work.id,
            generationTaskId: prepared.generationTaskId,
            mediaId: media.id,
            mediaType: asMediaType(media.mediaType),
            sortOrder: index,
            title: selection.title ?? null,
            promptSnapshot: prepared.promptSnapshot,
            requestPayloadSnapshot: prepared.requestPayloadSnapshot,
            provider: prepared.provider,
            providerModel: prepared.providerModel,
            r2Key: prepared.r2Key,
            resultUrlSnapshot: prepared.r2Url,
            width: prepared.width,
            height: prepared.height,
            duration: prepared.duration,
          };
        }),
      )
      .returning();
    const coverMediaId = input.coverMediaId ?? input.selectedMedia[0]?.mediaId;
    const coverAsset = insertedAssets.find((asset) => asset.mediaId === coverMediaId);
    await tx
      .update(exploreWorks)
      .set({ coverAssetId: coverAsset?.id ?? null, updatedAt: new Date() })
      .where(eq(exploreWorks.id, work.id));
    return work.id;
  });
}

export async function deleteExploreWorkRecord(
  userId: string,
  workId: string,
  makeError: MakeExploreError,
) {
  const work = await getOwnedActiveWork(userId, workId, makeError);
  await db
    .update(exploreWorks)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(exploreWorks.id, work.id));
  return { deleted: true, workId: work.id };
}
