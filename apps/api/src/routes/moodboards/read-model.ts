import type { MoodboardDetail, MoodboardImage, MoodboardSummary } from "@repo/shared";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "../../db";
import { assets, moodboardItems, moodboards } from "../../db/schema";

type AssetRow = typeof assets.$inferSelect;
type MoodboardRow = typeof moodboards.$inferSelect;
type MoodboardItemRow = typeof moodboardItems.$inferSelect;
type JoinedMoodboardItem = { item: MoodboardItemRow; asset: AssetRow };

function toIso(value: Date): string {
  return value.toISOString();
}

function toMoodboardImage(asset: AssetRow): MoodboardImage {
  return {
    assetId: asset.id,
    title: asset.title,
    url: asset.r2Url ?? "",
    thumbnailUrl: asset.thumbnailR2Url ?? null,
    width: asset.width,
    height: asset.height,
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
