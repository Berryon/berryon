import { randomUUID } from "node:crypto";
import type {
  DeleteExploreWork,
  ExploreWorkDetail,
  GetExploreWorkDetail,
  ListExploreProjectMedia,
  ListExploreWorks,
  ListExploreWorksResponse,
  PublishExploreWork,
  RemixExploreAsset,
  RemixExploreAssetResponse,
  SaveExploreWork,
  UpdateExploreAssets,
  UpdateExploreWork,
} from "@repo/shared";
import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { db } from "../db";
import {
  aiImages,
  exploreAssets,
  exploreWorks,
  generationTasks,
  projects,
  user,
} from "../db/schema";
import {
  asMediaType,
  buildAssetDetail,
  buildSummary,
  createCursor,
  getAssetsByWorkIds,
  getPromptFromPayload,
  getSummaryAssetsByWorkIds,
  groupAssetsByWorkId,
  parseCursor,
  pickCoverAsset,
  sanitizePublicRequestPayload,
} from "./explore-service-helpers";
import {
  deleteExploreWorkRecord,
  listExploreProjectMediaForWork,
  updateExploreAssetsForWork,
  updateExploreWorkRecord,
} from "./explore-service-management";

type GenerationTaskRow = typeof generationTasks.$inferSelect;

type ExploreErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND";

export class ExploreServiceError extends Error {
  constructor(
    message: string,
    public readonly status: ContentfulStatusCode,
    public readonly code: ExploreErrorCode,
  ) {
    super(message);
    this.name = "ExploreServiceError";
  }
}

function slugify(title: string) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return base || "work";
}

async function createUniqueSlug(title: string) {
  const base = slugify(title);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = randomUUID().slice(0, 8);
    const slug = `${base}-${suffix}`;
    const [existing] = await db
      .select({ id: exploreWorks.id })
      .from(exploreWorks)
      .where(eq(exploreWorks.slug, slug))
      .limit(1);

    if (!existing) {
      return slug;
    }
  }

  return `${base}-${randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export async function listExploreWorks(input: ListExploreWorks): Promise<ListExploreWorksResponse> {
  const cursor = parseCursor(input.cursor);
  if (input.cursor != null && !cursor) {
    throw new ExploreServiceError("Invalid cursor", 400, "BAD_REQUEST");
  }

  const conditions = [eq(exploreWorks.isPublic, true), isNull(exploreWorks.deletedAt)];

  if (input.category) {
    conditions.push(eq(exploreWorks.category, input.category));
  }

  if (input.tag) {
    conditions.push(sql<boolean>`${input.tag} = ANY(${exploreWorks.tags})`);
  }

  if (cursor) {
    conditions.push(
      or(
        lt(exploreWorks.updatedAt, cursor.updatedAt),
        and(eq(exploreWorks.updatedAt, cursor.updatedAt), sql`${exploreWorks.id} < ${cursor.id}`),
      )!,
    );
  }

  const rows = await db
    .select({ work: exploreWorks, author: user })
    .from(exploreWorks)
    .innerJoin(user, eq(user.id, exploreWorks.userId))
    .where(and(...conditions))
    .orderBy(desc(exploreWorks.updatedAt), desc(exploreWorks.id))
    .limit(input.size + 1);

  const pageRows = rows.slice(0, input.size);
  const workIds = pageRows.map((row) => row.work.id);
  const assets = await getSummaryAssetsByWorkIds(workIds);
  const assetsByWorkId = groupAssetsByWorkId(assets);

  const works = pageRows.map((row) => {
    const workAssets = assetsByWorkId.get(row.work.id) ?? [];
    return buildSummary({
      work: row.work,
      author: row.author,
      mediaCount: workAssets.length,
      coverAsset: pickCoverAsset(row.work, workAssets),
    });
  });

  let nextCursor: string | null = null;
  if (rows.length > input.size) {
    const lastPageRow = pageRows[pageRows.length - 1];
    if (lastPageRow) {
      nextCursor = createCursor(lastPageRow.work);
    }
  }

  return { works, nextCursor };
}

export async function getExploreWorkDetail(
  input: GetExploreWorkDetail,
): Promise<ExploreWorkDetail | null> {
  let resolvedWorkId = input.workId ?? null;

  if (!resolvedWorkId && input.assetId) {
    const [asset] = await db
      .select({ workId: exploreAssets.workId })
      .from(exploreAssets)
      .where(eq(exploreAssets.id, input.assetId))
      .limit(1);
    resolvedWorkId = asset?.workId ?? null;
  }

  const conditions = [eq(exploreWorks.isPublic, true), isNull(exploreWorks.deletedAt)];

  if (resolvedWorkId) {
    conditions.push(eq(exploreWorks.id, resolvedWorkId));
  } else if (input.slug) {
    conditions.push(eq(exploreWorks.slug, input.slug));
  } else {
    return null;
  }

  const [row] = await db
    .select({ work: exploreWorks, author: user })
    .from(exploreWorks)
    .innerJoin(user, eq(user.id, exploreWorks.userId))
    .where(and(...conditions))
    .limit(1);

  if (!row) {
    return null;
  }

  const assets = await getAssetsByWorkIds([row.work.id]);
  const summary = buildSummary({
    work: row.work,
    author: row.author,
    mediaCount: assets.length,
    coverAsset: pickCoverAsset(row.work, assets),
  });

  return {
    ...summary,
    promptVisibility: row.work.promptVisibility as ExploreWorkDetail["promptVisibility"],
    referencesVisibility: row.work
      .referencesVisibility as ExploreWorkDetail["referencesVisibility"],
    assets: assets.map((asset) => buildAssetDetail({ work: row.work, asset })),
  };
}

async function assertProjectOwner(userId: string, projectId: string) {
  const [project] = await db
    .select({ id: projects.id, userId: projects.userId })
    .from(projects)
    .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
    .limit(1);

  if (!project) {
    throw new ExploreServiceError("Project not found", 404, "NOT_FOUND");
  }

  if (project.userId !== userId) {
    throw new ExploreServiceError("You do not have access to this project", 403, "FORBIDDEN");
  }
}

function assertTaskCanPublish(params: {
  task: GenerationTaskRow;
  userId: string;
  projectId: string;
  mediaId: string;
}) {
  if (params.task.userId !== params.userId) {
    throw new ExploreServiceError("You do not have access to this task", 403, "FORBIDDEN");
  }

  if (params.task.projectId !== params.projectId) {
    throw new ExploreServiceError("Task does not belong to this project", 403, "FORBIDDEN");
  }

  if (params.task.status !== "succeeded") {
    throw new ExploreServiceError("Only succeeded tasks can be published", 400, "BAD_REQUEST");
  }

  const result = params.task.results?.find((item) => item.mediaId === params.mediaId);
  if (!result) {
    throw new ExploreServiceError("Selected media is not in task results", 400, "BAD_REQUEST");
  }
}

async function getPublishRows(input: {
  userId: string;
  projectId: string;
  selection: PublishExploreWork["selectedAssets"][number];
}) {
  const [task] = await db
    .select()
    .from(generationTasks)
    .where(eq(generationTasks.id, input.selection.taskId))
    .limit(1);

  if (!task) {
    throw new ExploreServiceError("Task not found", 404, "NOT_FOUND");
  }

  assertTaskCanPublish({
    task,
    userId: input.userId,
    projectId: input.projectId,
    mediaId: input.selection.mediaId,
  });

  const [media] = await db
    .select()
    .from(aiImages)
    .where(
      and(
        eq(aiImages.id, input.selection.mediaId),
        eq(aiImages.userId, input.userId),
        eq(aiImages.projectId, input.projectId),
      ),
    )
    .limit(1);

  if (!media) {
    throw new ExploreServiceError("Selected media was not found", 400, "BAD_REQUEST");
  }

  return { task, media };
}

type PublishRow = Awaited<ReturnType<typeof getPublishRows>> & {
  selection: PublishExploreWork["selectedAssets"][number];
};

export async function publishExploreWork(
  userId: string,
  input: PublishExploreWork,
): Promise<ExploreWorkDetail> {
  await assertProjectOwner(userId, input.projectId);

  const selectedMediaIds = new Set(input.selectedAssets.map((asset) => asset.mediaId));
  if (selectedMediaIds.size !== input.selectedAssets.length) {
    throw new ExploreServiceError("Selected assets must be unique", 400, "BAD_REQUEST");
  }

  const rows: PublishRow[] = [];
  for (const selection of input.selectedAssets) {
    const row = await getPublishRows({
      userId,
      projectId: input.projectId,
      selection,
    });
    rows.push({ ...row, selection });
  }

  if (input.coverMediaId) {
    const coverSelected = rows.some((row) => row.selection.mediaId === input.coverMediaId);
    if (!coverSelected) {
      throw new ExploreServiceError(
        "Cover media must be one of the selected assets",
        400,
        "BAD_REQUEST",
      );
    }
  }

  const slug = await createUniqueSlug(input.title);
  const workId = await db.transaction(async (tx) => {
    const [work] = await tx
      .insert(exploreWorks)
      .values({
        slug,
        userId,
        projectId: input.projectId,
        title: input.title,
        description: input.description ?? null,
        category: input.category ?? null,
        tags: input.tags,
        isPublic: true,
        promptVisibility: input.promptVisibility,
        referencesVisibility: input.referencesVisibility,
        remixAllowed: input.remixAllowed,
      })
      .returning();

    const insertedAssets = await tx
      .insert(exploreAssets)
      .values(
        rows.map((row, index) => ({
          workId: work.id,
          generationTaskId: row.task.id,
          mediaId: row.media.id,
          mediaType: asMediaType(row.media.mediaType),
          sortOrder: index,
          title: row.selection.title ?? null,
          promptSnapshot: getPromptFromPayload(row.task.requestPayload),
          requestPayloadSnapshot: row.task.requestPayload,
          provider: row.task.provider,
          providerModel: row.task.providerModel,
          resultUrlSnapshot: row.media.r2Url,
          width: row.media.width,
          height: row.media.height,
          duration: row.media.duration,
        })),
      )
      .returning();

    const coverMediaId = input.coverMediaId ?? rows[0]?.media.id;
    const coverAsset = insertedAssets.find((asset) => asset.mediaId === coverMediaId) ?? null;

    if (coverAsset) {
      await tx
        .update(exploreWorks)
        .set({ coverAssetId: coverAsset.id, updatedAt: new Date() })
        .where(eq(exploreWorks.id, work.id));
    }

    return work.id;
  });

  const detail = await getExploreWorkDetail({ workId });
  if (!detail) {
    throw new ExploreServiceError("Published work was not found", 404, "NOT_FOUND");
  }

  return detail;
}

const makeExploreError = (
  message: string,
  status: number,
  code: ExploreErrorCode,
): ExploreServiceError => new ExploreServiceError(message, status as ContentfulStatusCode, code);

export async function updateExploreWork(
  userId: string,
  input: UpdateExploreWork,
): Promise<ExploreWorkDetail> {
  const workId = await updateExploreWorkRecord(userId, input, makeExploreError);
  const detail = await getExploreWorkDetail({ workId });
  if (!detail) {
    throw new ExploreServiceError("Explore work not found", 404, "NOT_FOUND");
  }
  return detail;
}

export async function listExploreProjectMedia(userId: string, input: ListExploreProjectMedia) {
  return listExploreProjectMediaForWork(userId, input, makeExploreError);
}

export async function updateExploreAssets(
  userId: string,
  input: UpdateExploreAssets,
): Promise<ExploreWorkDetail> {
  const workId = await updateExploreAssetsForWork(userId, input, makeExploreError);
  const detail = await getExploreWorkDetail({ workId });
  if (!detail) {
    throw new ExploreServiceError("Explore work not found", 404, "NOT_FOUND");
  }
  return detail;
}

export async function deleteExploreWork(userId: string, workId: DeleteExploreWork["workId"]) {
  return deleteExploreWorkRecord(userId, workId, makeExploreError);
}

export async function saveExploreWork(userId: string, input: SaveExploreWork) {
  const work = await getExploreWorkDetail({ workId: input.workId });
  if (!work) {
    throw new ExploreServiceError("Explore work not found", 404, "NOT_FOUND");
  }

  if (input.assetId && !work.assets.some((asset) => asset.id === input.assetId)) {
    throw new ExploreServiceError("Explore asset not found", 404, "NOT_FOUND");
  }

  return {
    saved: true,
    userId,
    workId: input.workId,
    assetId: input.assetId ?? null,
  };
}

export async function getRemixPayload(
  userId: string,
  input: RemixExploreAsset,
): Promise<RemixExploreAssetResponse> {
  const [row] = await db
    .select({ asset: exploreAssets, work: exploreWorks })
    .from(exploreAssets)
    .innerJoin(exploreWorks, eq(exploreWorks.id, exploreAssets.workId))
    .where(
      and(
        eq(exploreAssets.id, input.assetId),
        eq(exploreWorks.isPublic, true),
        isNull(exploreWorks.deletedAt),
      ),
    )
    .limit(1);

  if (!row) {
    throw new ExploreServiceError("Explore asset not found", 404, "NOT_FOUND");
  }

  if (!row.work.remixAllowed) {
    throw new ExploreServiceError("Remix is not allowed for this work", 403, "FORBIDDEN");
  }

  if (row.work.promptVisibility === "hidden") {
    throw new ExploreServiceError("Remix is not available for hidden prompts", 403, "FORBIDDEN");
  }

  const requestPayload = sanitizePublicRequestPayload(
    row.asset.requestPayloadSnapshot,
    row.work.referencesVisibility === "public",
  );
  if (requestPayload == null) {
    throw new ExploreServiceError("Remix payload is not available", 400, "BAD_REQUEST");
  }

  void userId;

  return {
    assetId: row.asset.id,
    projectId: row.work.projectId,
    requestPayload: requestPayload as RemixExploreAssetResponse["requestPayload"],
    provider: row.asset.provider,
    providerModel: row.asset.providerModel,
  };
}
