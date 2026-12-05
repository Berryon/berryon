import { and, eq, isNull, lt } from "drizzle-orm";
import { db } from "../db";
import { mediaUploads } from "../db/schema";
import type { IR2Service } from "../services/types";

/** Confirm expires after 24h. Only uploads still unconfirmed after seven days are disposable. */
// ponytail: retain confirmed inputs for retries; add reference-aware cleanup after retention is defined.
export async function cleanupAbandonedMediaUploads(r2: IR2Service, now = new Date()) {
  const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const rows = await db
    .select()
    .from(mediaUploads)
    .where(and(isNull(mediaUploads.confirmedAt), lt(mediaUploads.createdAt, cutoff)))
    .limit(100);
  for (const row of rows) {
    // Preserve the receipt if either delete fails so the next pass retries it.
    await r2.delete(row.stagingKey);
    await r2.delete(row.r2Key);
    await db
      .delete(mediaUploads)
      .where(and(eq(mediaUploads.id, row.id), isNull(mediaUploads.confirmedAt)));
  }
  return rows.length;
}
