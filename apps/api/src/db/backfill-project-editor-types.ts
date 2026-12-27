export type BackfillSqlTag = <T extends readonly object[]>(
  strings: TemplateStringsArray,
  ...values: (string | number)[]
) => PromiseLike<T>;

const BACKFILL_BATCH_SIZE = 500;
const SKIPPED_ROW_RETRY_DELAY_MS = 50;

type BackfillBatchRow = {
  selected_count: number;
  updated_count: number;
  max_id: string | null;
};

export async function backfillPendingProjectEditorTypes(
  client: BackfillSqlTag,
  batchSize = BACKFILL_BATCH_SIZE,
): Promise<{ batches: number; updated: number }> {
  let batches = 0;
  let totalUpdated = 0;
  let lastId: string | null = null;

  while (true) {
    const rows: BackfillBatchRow[] = lastId
      ? await client<BackfillBatchRow[]>`
          WITH batch AS (
            SELECT id
            FROM "projects"
            WHERE "editor_type" = 'pending' AND id > ${lastId}::uuid
            ORDER BY id
            LIMIT ${batchSize}
            FOR NO KEY UPDATE SKIP LOCKED
          ),
          updated AS (
            UPDATE "projects" p
            SET "editor_type" = CASE
              WHEN p."canvas_data"->>'format' = 'berryon-node-flow' THEN 'flow'
              ELSE 'canvas'
            END
            WHERE p.id = ANY(ARRAY(SELECT id FROM batch))
              AND p."editor_type" = 'pending'
            RETURNING p.id
          )
          SELECT
            (SELECT count(*)::int FROM batch) AS selected_count,
            (SELECT count(*)::int FROM updated) AS updated_count,
            (SELECT id FROM batch ORDER BY id DESC LIMIT 1) AS max_id
        `
      : await client<BackfillBatchRow[]>`
          WITH batch AS (
            SELECT id
            FROM "projects"
            WHERE "editor_type" = 'pending'
            ORDER BY id
            LIMIT ${batchSize}
            FOR NO KEY UPDATE SKIP LOCKED
          ),
          updated AS (
            UPDATE "projects" p
            SET "editor_type" = CASE
              WHEN p."canvas_data"->>'format' = 'berryon-node-flow' THEN 'flow'
              ELSE 'canvas'
            END
            WHERE p.id = ANY(ARRAY(SELECT id FROM batch))
              AND p."editor_type" = 'pending'
            RETURNING p.id
          )
          SELECT
            (SELECT count(*)::int FROM batch) AS selected_count,
            (SELECT count(*)::int FROM updated) AS updated_count,
            (SELECT id FROM batch ORDER BY id DESC LIMIT 1) AS max_id
        `;

    const result = rows[0];

    const selectedCount = Number(result?.selected_count ?? 0);
    const updatedCount = Number(result?.updated_count ?? 0);
    if (selectedCount === 0) {
      const [remaining] = await client<Array<{ present: number }>>`
        SELECT 1 AS present
        FROM "projects"
        WHERE "editor_type" = 'pending'
        LIMIT 1
      `;
      if (!remaining) break;
      lastId = null;
      await new Promise((resolve) => setTimeout(resolve, SKIPPED_ROW_RETRY_DELAY_MS));
      continue;
    }

    batches += 1;
    totalUpdated += updatedCount;
    lastId = result?.max_id ?? null;
  }

  return { batches, updated: totalUpdated };
}
