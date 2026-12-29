import type { MoodboardDetail, MoodboardImage, MoodboardSummary } from "@repo/shared";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "../../db";
import { assets, moodboardItems, moodboards } from "../../db/schema";
import { resolveStoredMediaUrl } from "../../lib/media-url";

type AssetRow = typeof assets.$inferSelect;
type MoodboardImageAsset = Pick<
  AssetRow,
  "id" | "title" | "r2Url" | "thumbnailR2Url" | "width" | "height"
>;
type MoodboardRow = typeof moodboards.$inferSelect;
type MoodboardItemRow = typeof moodboardItems.$inferSelect;
type JoinedMoodboardItem = { item: MoodboardItemRow; asset: AssetRow };
type PreviewAssetRow = MoodboardImageAsset & {
  moodboardId: string;
  imageCount: number | string;
};

function toIso(value: Date): string {
  return value.toISOString();
}

function toMoodboardImage(asset: MoodboardImageAsset): MoodboardImage {
  return {
    assetId: asset.id,
    title: asset.title,
    url: asset.r2Url ? resolveStoredMediaUrl(asset.r2Url) : "",
    thumbnailUrl: asset.thumbnailR2Url ? resolveStoredMediaUrl(asset.thumbnailR2Url) : null,
    width: asset.width,
    height: asset.height,
  };
}

function buildEmptyMoodboardSummary(board: MoodboardRow): MoodboardSummary {
  return {
    id: board.id,
    name: board.name,
    description: board.description,
    tags: board.tags,
    styleSummary: board.styleSummary,
    imageCount: 0,
    coverImage: null,
    previewImages: [],
    createdAt: toIso(board.createdAt),
    updatedAt: toIso(board.updatedAt),
  };
}

export function buildMoodboardSummary(
  board: MoodboardRow,
  groupedItems: Map<string, JoinedMoodboardItem[]>,
  coverAssets: Map<string, AssetRow>,
): MoodboardSummary {
  const items = groupedItems.get(board.id) ?? [];
  const previewImages = items.slice(0, 4).map(({ asset }) => toMoodboardImage(asset));
  const coverAsset = board.coverAssetId ? coverAssets.get(board.coverAssetId) : null;

  return {
    id: board.id,
    name: board.name,
    description: board.description,
    tags: board.tags,
    styleSummary: board.styleSummary,
    imageCount: items.length,
    coverImage: coverAsset ? toMoodboardImage(coverAsset) : (previewImages[0] ?? null),
    previewImages,
    createdAt: toIso(board.createdAt),
    updatedAt: toIso(board.updatedAt),
  };
}

export function buildMoodboardDetail(
  board: MoodboardRow,
  groupedItems: Map<string, JoinedMoodboardItem[]>,
  coverAssets: Map<string, AssetRow>,
): MoodboardDetail {
  const summary = buildMoodboardSummary(board, groupedItems, coverAssets);
  const items = (groupedItems.get(board.id) ?? []).map(({ item, asset }) => ({
    id: item.id,
    assetId: item.assetId,
    note: item.note,
    sortOrder: item.sortOrder,
    image: toMoodboardImage(asset),
    createdAt: toIso(item.createdAt),
    updatedAt: toIso(item.updatedAt),
  }));

  return { ...summary, items };
}

export async function loadMoodboardSummaries(
  userId: string,
  boards: MoodboardRow[],
): Promise<MoodboardSummary[]> {
  if (boards.length === 0) return [];

  const db = getDb();
  const boardIds = boards.map((board) => board.id);
  const boardIdSql = sql.join(
    boardIds.map((id) => sql`${id}`),
    sql`, `,
  );
  const rows = (await db.execute(sql`
    WITH ranked_items AS (
      SELECT
        ${moodboardItems.moodboardId} AS "moodboardId",
        ${moodboardItems.assetId} AS "assetId",
        row_number() OVER (
          PARTITION BY ${moodboardItems.moodboardId}
          ORDER BY ${moodboardItems.sortOrder} ASC, ${moodboardItems.createdAt} ASC
        ) AS "itemRank",
        count(*) OVER (PARTITION BY ${moodboardItems.moodboardId}) AS "imageCount"
      FROM ${moodboardItems}
      INNER JOIN ${assets} ON ${moodboardItems.assetId} = ${assets.id}
      WHERE ${moodboardItems.moodboardId} IN (${boardIdSql})
        AND ${assets.userId} = ${userId}
        AND ${assets.type} = 'image'
    )
    SELECT
      ranked_items."moodboardId",
      ranked_items."imageCount",
      ${assets.id},
      ${assets.title},
      ${assets.r2Url} AS "r2Url",
      ${assets.thumbnailR2Url} AS "thumbnailR2Url",
      ${assets.width},
      ${assets.height}
    FROM ranked_items
    INNER JOIN ${assets} ON ranked_items."assetId" = ${assets.id}
    WHERE ranked_items."itemRank" <= 4
    ORDER BY ranked_items."moodboardId", ranked_items."itemRank"
  `)) as unknown as PreviewAssetRow[];

  const groupedPreviews = new Map<string, MoodboardImage[]>();
  const imageCounts = new Map<string, number>();
  for (const row of rows) {
    const previews = groupedPreviews.get(row.moodboardId) ?? [];
    previews.push(toMoodboardImage(row));
    groupedPreviews.set(row.moodboardId, previews);
    imageCounts.set(row.moodboardId, Number(row.imageCount));
  }

  const coverAssets = await loadCoverAssets(userId, boards);

  return boards.map((board) => {
    const previewImages = groupedPreviews.get(board.id) ?? [];
    const coverAsset = board.coverAssetId ? coverAssets.get(board.coverAssetId) : null;
    return {
      ...buildEmptyMoodboardSummary(board),
      imageCount: imageCounts.get(board.id) ?? 0,
      coverImage: coverAsset ? toMoodboardImage(coverAsset) : (previewImages[0] ?? null),
      previewImages,
    };
  });
}

export async function loadMoodboardRows(userId: string, boardIds: string[]) {
  if (boardIds.length === 0) {
    return {
      groupedItems: new Map<string, JoinedMoodboardItem[]>(),
      coverAssets: new Map<string, AssetRow>(),
    };
  }

  const db = getDb();
  const rows = await db
    .select({ item: moodboardItems, asset: assets })
    .from(moodboardItems)
    .innerJoin(assets, eq(moodboardItems.assetId, assets.id))
    .where(and(inArray(moodboardItems.moodboardId, boardIds), eq(assets.userId, userId)))
    .orderBy(asc(moodboardItems.sortOrder), asc(moodboardItems.createdAt));

  const groupedItems = new Map<string, JoinedMoodboardItem[]>();
  for (const row of rows) {
    const list = groupedItems.get(row.item.moodboardId) ?? [];
    list.push(row);
    groupedItems.set(row.item.moodboardId, list);
  }

  return { groupedItems, coverAssets: new Map<string, AssetRow>() };
}

export async function loadCoverAssets(userId: string, boards: MoodboardRow[]) {
  const coverIds = [
    ...new Set(boards.map((board) => board.coverAssetId).filter((id): id is string => Boolean(id))),
  ];
  if (coverIds.length === 0) return new Map<string, AssetRow>();

  const db = getDb();
  const rows = await db
    .select()
    .from(assets)
    .where(and(eq(assets.userId, userId), inArray(assets.id, coverIds), eq(assets.type, "image")));

  return new Map(rows.map((asset) => [asset.id, asset]));
}

export async function loadMoodboardDetail(userId: string, moodboardId: string) {
  const db = getDb();
  const [board] = await db
    .select()
    .from(moodboards)
    .where(
      and(
        eq(moodboards.id, moodboardId),
        eq(moodboards.userId, userId),
        isNull(moodboards.deletedAt),
      ),
    )
    .limit(1);

  if (!board) return null;

  const { groupedItems } = await loadMoodboardRows(userId, [board.id]);
  const coverAssets = await loadCoverAssets(userId, [board]);
  return buildMoodboardDetail(board, groupedItems, coverAssets);
}

export async function assertOwnedImageAssets(userId: string, assetIds: string[]) {
  const uniqueIds = [...new Set(assetIds)];
  if (uniqueIds.length === 0) return [];

  const db = getDb();
  const rows = await db
    .select()
    .from(assets)
    .where(and(eq(assets.userId, userId), eq(assets.type, "image"), inArray(assets.id, uniqueIds)));

  if (rows.length !== uniqueIds.length) {
    return null;
  }

  const assetsById = new Map(rows.map((asset) => [asset.id, asset]));
  return uniqueIds
    .map((id) => assetsById.get(id))
    .filter((asset): asset is AssetRow => Boolean(asset));
}

export async function assertMoodboardExists(userId: string, moodboardId: string) {
  const db = getDb();
  const [board] = await db
    .select()
    .from(moodboards)
    .where(
      and(
        eq(moodboards.id, moodboardId),
        eq(moodboards.userId, userId),
        isNull(moodboards.deletedAt),
      ),
    )
    .limit(1);
  return board ?? null;
}
