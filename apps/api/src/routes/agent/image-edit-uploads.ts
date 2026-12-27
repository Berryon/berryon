import { and, asc, eq } from "drizzle-orm";
import { db } from "../../db";
import { aiImages } from "../../db/schema";
import { resolveStoredMediaUrl } from "../../lib/media-url";

/** A project upload receipt pins the original independently of subsequent canvas edits. */
export async function projectImageUploads(userId: string, projectId: string) {
  const rows = await db
    .select({
      id: aiImages.id,
      url: aiImages.r2Url,
      label: aiImages.originalFileName,
      createdAt: aiImages.createdAt,
    })
    .from(aiImages)
    .where(
      and(
        eq(aiImages.userId, userId),
        eq(aiImages.projectId, projectId),
        eq(aiImages.source, "upload"),
        eq(aiImages.mediaType, "image"),
        eq(aiImages.status, "completed"),
      ),
    )
    .orderBy(asc(aiImages.createdAt), asc(aiImages.id))
    .limit(64);
  return rows.map(({ url, ...rest }) => ({
    ...rest,
    url: url ? resolveStoredMediaUrl(url) : url,
  }));
}
