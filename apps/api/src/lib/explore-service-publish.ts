import { randomUUID } from "node:crypto";
import type { PublishExploreWork } from "@repo/shared";
import { taskPayloadForDisplay } from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { aiImages, exploreAssets, exploreWorks, generationTasks, projects } from "../db/schema";
import type { IR2Service } from "../services/types";
import { assertActiveExploreCategory } from "./explore-category-service";
import { copyExploreAssetSnapshot } from "./explore-published-assets";
import { asMediaType, getPromptFromPayload } from "./explore-service-helpers";

type GenerationTaskRow = typeof generationTasks.$inferSelect;
type ExploreR2Service = Pick<IR2Service, "copyObject">;
type ErrorCode = "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND";
type MakeExploreError = (message: string, status: number, code: ErrorCode) => Error;

type PublishRow = Awaited<ReturnType<typeof getPublishRows>> & {
  selection: PublishExploreWork["selectedAssets"][number];
};

type CopiedPublishRow = PublishRow & {
  assetId: string;
  r2Key: string;
  r2Url: string;
};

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

async function assertProjectOwner(userId: string, projectId: string, makeError: MakeExploreError) {
  const [project] = await db
    .select({ id: projects.id, userId: projects.userId })
    .from(projects)
    .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
    .limit(1);

  if (!project) {
    throw makeError("Project not found", 404, "NOT_FOUND");
  }

  if (project.userId !== userId) {
    throw makeError("You do not have access to this project", 403, "FORBIDDEN");
  }
}

function assertTaskCanPublish(
  params: {
    task: GenerationTaskRow;
    userId: string;
    projectId: string;
    mediaId: string;
  },
  makeError: MakeExploreError,
) {
  if (params.task.userId !== params.userId) {
    throw makeError("You do not have access to this task", 403, "FORBIDDEN");
  }

  if (params.task.projectId !== params.projectId) {
    throw makeError("Task does not belong to this project", 403, "FORBIDDEN");
  }

  if (params.task.status !== "succeeded") {
    throw makeError("Only succeeded tasks can be published", 400, "BAD_REQUEST");
  }

  if (!taskHasMediaResult(params.task, params.mediaId)) {
    throw makeError("Selected media is not in task results", 400, "BAD_REQUEST");
  }
}

function taskHasMediaResult(task: GenerationTaskRow, mediaId: string) {
  return task.results?.some((item) => item.mediaId === mediaId) ?? false;
}

async function getPublishRows(input: {
  userId: string;
  projectId: string;
  selection: PublishExploreWork["selectedAssets"][number];
  makeError: MakeExploreError;
}) {
  const [task] = await db
    .select()
    .from(generationTasks)
    .where(eq(generationTasks.id, input.selection.taskId))
    .limit(1);

  if (!task) {
    throw input.makeError("Task not found", 404, "NOT_FOUND");
  }

  assertTaskCanPublish(
    {
      task,
      userId: input.userId,
      projectId: input.projectId,
      mediaId: input.selection.mediaId,
    },
    input.makeError,
  );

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
    throw input.makeError("Selected media was not found", 400, "BAD_REQUEST");
  }

  return { task, media };
}

export async function createPublishedExploreWork(
  userId: string,
  input: PublishExploreWork,
  r2Service: ExploreR2Service,
  makeError: MakeExploreError,
) {
  const publicCategorySlug = await assertActiveExploreCategory(input.publicCategorySlug, makeError);
  await assertProjectOwner(userId, input.projectId, makeError);

  const selectedMediaIds = new Set(input.selectedAssets.map((asset) => asset.mediaId));
  if (selectedMediaIds.size !== input.selectedAssets.length) {
    throw makeError("Selected assets must be unique", 400, "BAD_REQUEST");
  }

  const rows: PublishRow[] = [];
  for (const selection of input.selectedAssets) {
    const row = await getPublishRows({
      userId,
      projectId: input.projectId,
      selection,
      makeError,
    });
    rows.push({ ...row, selection });
  }

  if (input.coverMediaId) {
    const coverSelected = rows.some((row) => row.selection.mediaId === input.coverMediaId);
    if (!coverSelected) {
      throw makeError("Cover media must be one of the selected assets", 400, "BAD_REQUEST");
    }
  }

  const slug = await createUniqueSlug(input.title);
  const workId = randomUUID();
  const copiedRows: CopiedPublishRow[] = [];
  for (const row of rows) {
    const assetId = randomUUID();
    const copied = await copyExploreAssetSnapshot({
      r2Service,
      workId,
      assetId,
      media: row.media,
    });
    copiedRows.push({ ...row, assetId, ...copied });
  }

  return db.transaction(async (tx) => {
    const [work] = await tx
      .insert(exploreWorks)
      .values({
        id: workId,
        slug,
        userId,
        projectId: input.projectId,
        title: input.title,
        description: input.description ?? null,
        category: input.category ?? null,
        publicCategorySlug,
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
        copiedRows.map((row, index) => {
          const displayPayload = taskPayloadForDisplay(row.task.requestPayload);
          return {
            id: row.assetId,
            workId: work.id,
            generationTaskId: row.task.id,
            mediaId: row.media.id,
            mediaType: asMediaType(row.media.mediaType),
            sortOrder: index,
            title: row.selection.title ?? null,
            promptSnapshot: getPromptFromPayload(displayPayload),
            requestPayloadSnapshot: displayPayload,
            provider: row.task.provider,
            providerModel: row.task.providerModel,
            r2Key: row.r2Key,
            resultUrlSnapshot: row.r2Url,
            width: row.media.width,
            height: row.media.height,
            duration: row.media.duration,
          };
        }),
      )
      .returning();

    const coverMediaId = input.coverMediaId ?? copiedRows[0]?.media.id;
    const coverAsset = insertedAssets.find((asset) => asset.mediaId === coverMediaId) ?? null;

    if (coverAsset) {
      await tx
        .update(exploreWorks)
        .set({ coverAssetId: coverAsset.id, updatedAt: new Date() })
        .where(eq(exploreWorks.id, work.id));
    }

    return work.id;
  });
}
