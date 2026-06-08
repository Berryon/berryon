import { randomUUID } from "node:crypto";
import { getDb } from "../db";
import { assets, moodboardItems, moodboards } from "../db/schema";

interface SeedMoodboardOptions {
  name?: string;
  styleSummary?: string;
  title?: string;
  url?: string;
}

export async function seedTestMoodboard(userId: string, options: SeedMoodboardOptions = {}) {
  const db = getDb();
  const [asset] = await db
    .insert(assets)
    .values({
      userId,
      type: "image",
      title: options.title ?? "Mood reference",
      r2Key: `assets/${userId}/${randomUUID()}.png`,
      r2Url: options.url ?? "https://img.berryon.art/mood-reference.png",
      fileSize: 1024,
      mimeType: "image/png",
      width: 1024,
      height: 1024,
    })
    .returning();

  const [board] = await db
    .insert(moodboards)
    .values({
      userId,
      name: options.name ?? "Editorial Glass",
      styleSummary: options.styleSummary ?? "Soft daylight, reflective glass, restrained palette.",
    })
    .returning();

  await db.insert(moodboardItems).values({
    moodboardId: board.id,
    assetId: asset.id,
    sortOrder: 0,
  });

  return board;
}
