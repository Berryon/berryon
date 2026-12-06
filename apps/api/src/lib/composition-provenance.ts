import { extractImageTaskPayload, mediaKeyFromUrl } from "@repo/shared";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../db";
import { generationTasks } from "../db/schema";

// The namespace alone is never evidence of ownership. Match the exact saved output
// or clean base of a completed task after scoping the query to its owner.
export async function loadImageCompositions(userId: string, keys: string[], projectId?: string) {
  const ids = new Set<string>();
  for (const key of keys) {
    const match =
      /^generation-(?:results|prepared)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\//i.exec(
        key,
      );
    if (match) ids.add(match[1]);
  }
  if (!ids.size) return [];
  const rows = await db
    .select({ results: generationTasks.results, request: generationTasks.requestPayload })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, userId),
        projectId ? eq(generationTasks.projectId, projectId) : undefined,
        eq(generationTasks.status, "succeeded"),
        eq(generationTasks.type, "image_generate"),
        isNull(generationTasks.deletedAt),
        inArray(generationTasks.id, [...ids]),
      ),
    );
  return rows.flatMap((row) => {
    const metadata = extractImageTaskPayload(row.request).metadata;
    const logo = metadata?.exactLogo;
    const text = metadata?.exactText;
    if (!logo && !text) return [];
    return (row.results ?? []).flatMap((result) => {
      if (!result.compositionBaseUrl) return [];
      const key = mediaKeyFromUrl(result.url);
      const baseKey = mediaKeyFromUrl(result.compositionBaseUrl);
      if (!key || !baseKey || (!keys.includes(key) && !keys.includes(baseKey))) return [];
      return [
        {
          key,
          baseKey,
          baseUrl: result.compositionBaseUrl,
          ...(logo && { logo }),
          ...(text && { text }),
        },
      ];
    });
  });
}
