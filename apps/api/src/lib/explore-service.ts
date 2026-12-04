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
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { db } from "../db";
import { exploreAssets, exploreWorks, user } from "../db/schema";
import type { IR2Service } from "../services/types";
import {
  buildAssetDetail,
  buildSummary,
  createCursor,
  getAssetsByWorkIds,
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
import { createPublishedExploreWork } from "./explore-service-publish";

type ExploreR2Service = Pick<IR2Service, "copyObject">;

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

export async function listExploreWorks(input: ListExploreWorks): Promise<ListExploreWorksResponse> {
  const cursor = parseCursor(input.cursor);
  if (input.cursor != null && !cursor) {
    throw new ExploreServiceError("Invalid cursor", 400, "BAD_REQUEST");
  }

  const conditions = [eq(exploreWorks.isPublic, true), isNull(exploreWorks.deletedAt)];

  if (input.category) {
    conditions.push(eq(exploreWorks.category, input.category));
  }

  if (input.publicCategorySlug) {
    conditions.push(eq(exploreWorks.publicCategorySlug, input.publicCategorySlug));
  }

  if (input.tag) {
    conditions.push(sql<boolean>`${input.tag} = ANY(${exploreWorks.tags})`);
  }

  if (cursor) {
    const cursorUpdatedAt =
      cursor.updatedAt instanceof Date ? cursor.updatedAt.toISOString() : String(cursor.updatedAt);
    conditions.push(
      sql`(${exploreWorks.updatedAt}, ${exploreWorks.id}) < (${cursorUpdatedAt}::timestamptz, ${cursor.id}::uuid)`,
    );
  }

  const rows = await db
    .select({
      work: exploreWorks,
      author: { id: user.id, name: user.name, image: user.image },
    })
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
    .select({
      work: exploreWorks,
      author: { id: user.id, name: user.name, image: user.image },
    })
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

export async function publishExploreWork(
  userId: string,
  input: PublishExploreWork,
  r2Service: ExploreR2Service,
): Promise<ExploreWorkDetail> {
  const insertedWorkId = await createPublishedExploreWork(
    userId,
    input,
    r2Service,
    makeExploreError,
  );
  const detail = await getExploreWorkDetail({ workId: insertedWorkId });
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
  r2Service: ExploreR2Service,
): Promise<ExploreWorkDetail> {
  const workId = await updateExploreAssetsForWork(userId, input, makeExploreError, r2Service);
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
  if (!row.work.projectId) {
    throw new ExploreServiceError("Source project is no longer available", 400, "BAD_REQUEST");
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
