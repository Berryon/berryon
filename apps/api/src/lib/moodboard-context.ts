import type { MoodboardContext } from "@repo/shared";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { assets, moodboardItems, moodboards } from "../db/schema";
import { resolveStoredMediaUrl } from "./media-url";

export async function loadMoodboardContext(
  userId: string,
  moodboardId: string,
): Promise<MoodboardContext | null> {
  const [board] = await db
    .select({
      id: moodboards.id,
      name: moodboards.name,
      styleSummary: moodboards.styleSummary,
    })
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

  const rows = await db
    .select({ url: assets.r2Url })
    .from(moodboardItems)
    .innerJoin(assets, eq(moodboardItems.assetId, assets.id))
    .where(
      and(
        eq(moodboardItems.moodboardId, moodboardId),
        eq(assets.userId, userId),
        eq(assets.type, "image"),
      ),
    )
    .orderBy(asc(moodboardItems.sortOrder), asc(moodboardItems.createdAt));

  return {
    id: board.id,
    name: board.name,
    styleSummary: board.styleSummary,
    referenceImages: rows
      .map((row) => (row.url ? resolveStoredMediaUrl(row.url) : null))
      .filter((url): url is string => Boolean(url)),
  };
}
