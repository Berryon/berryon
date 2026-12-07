import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { defaultTestDatabaseUrl } from "../test/workspace-config";

const migrationPath = resolve(
  import.meta.dirname,
  "../../drizzle/0030_backfill_generation_task_results.sql",
);
const migrationStatements = readFileSync(migrationPath, "utf8")
  .split("--> statement-breakpoint")
  .map((statement) => statement.trim())
  .filter(Boolean);

const databaseUrl = process.env.TEST_DATABASE_URL || defaultTestDatabaseUrl;

describe("0030 generation task results backfill", () => {
  it("backfills every legacy result shape without overwriting canonical results", async () => {
    const client = postgres(databaseUrl, { max: 1 });

    try {
      await client.begin(async (transaction) => {
        await transaction`
          CREATE TEMP TABLE ai_images (
            id uuid PRIMARY KEY,
            r2_url text NOT NULL
          ) ON COMMIT DROP
        `;
        await transaction`
          CREATE TEMP TABLE generation_tasks (
            id uuid PRIMARY KEY,
            status text NOT NULL,
            results jsonb,
            result_image_ids text[],
            result_image_id uuid,
            result_video_id uuid
          ) ON COMMIT DROP
        `;

        await transaction`
          INSERT INTO ai_images (id, r2_url)
          VALUES
            ('00000000-0000-4000-8000-000000000101', 'https://cdn.example/batch-first.webp'),
            ('00000000-0000-4000-8000-000000000102', 'https://cdn.example/batch-second.webp'),
            ('00000000-0000-4000-8000-000000000103', 'https://cdn.example/video.mp4'),
            ('00000000-0000-4000-8000-000000000104', 'https://cdn.example/canonical.webp')
        `;
        await transaction`
          INSERT INTO generation_tasks (
            id,
            status,
            results,
            result_image_ids,
            result_image_id,
            result_video_id
          )
          VALUES
            (
              '00000000-0000-4000-8000-000000000201',
              'succeeded',
              NULL,
              ARRAY[
                '00000000-0000-4000-8000-000000000102',
                '00000000-0000-4000-8000-000000000101'
              ],
              NULL,
              NULL
            ),
            (
              '00000000-0000-4000-8000-000000000202',
              'succeeded',
              NULL,
              NULL,
              '00000000-0000-4000-8000-000000000101',
              NULL
            ),
            (
              '00000000-0000-4000-8000-000000000203',
              'succeeded',
              NULL,
              NULL,
              NULL,
              '00000000-0000-4000-8000-000000000103'
            ),
            (
              '00000000-0000-4000-8000-000000000204',
              'failed',
              NULL,
              ARRAY['00000000-0000-4000-8000-000000000101'],
              NULL,
              NULL
            ),
            (
              '00000000-0000-4000-8000-000000000205',
              'succeeded',
              '[{
                "mediaId": "00000000-0000-4000-8000-000000000104",
                "url": "https://cdn.example/canonical.webp",
                "mediaType": "image"
              }]'::jsonb,
              ARRAY['00000000-0000-4000-8000-000000000101'],
              NULL,
              NULL
            )
        `;

        for (const statement of migrationStatements) {
          await transaction.unsafe(statement);
        }

        const rows = await transaction<
          Array<{
            id: string;
            results: Array<{ mediaId: string; mediaType: string; url: string }> | null;
          }>
        >`
          SELECT id::text, results
          FROM generation_tasks
          ORDER BY id
        `;

        expect(rows).toEqual([
          {
            id: "00000000-0000-4000-8000-000000000201",
            results: [
              {
                mediaId: "00000000-0000-4000-8000-000000000102",
                mediaType: "image",
                url: "https://cdn.example/batch-second.webp",
              },
              {
                mediaId: "00000000-0000-4000-8000-000000000101",
                mediaType: "image",
                url: "https://cdn.example/batch-first.webp",
              },
            ],
          },
          {
            id: "00000000-0000-4000-8000-000000000202",
            results: [
              {
                mediaId: "00000000-0000-4000-8000-000000000101",
                mediaType: "image",
                url: "https://cdn.example/batch-first.webp",
              },
            ],
          },
          {
            id: "00000000-0000-4000-8000-000000000203",
            results: [
              {
                mediaId: "00000000-0000-4000-8000-000000000103",
                mediaType: "video",
                url: "https://cdn.example/video.mp4",
              },
            ],
          },
          {
            id: "00000000-0000-4000-8000-000000000204",
            results: null,
          },
          {
            id: "00000000-0000-4000-8000-000000000205",
            results: [
              {
                mediaId: "00000000-0000-4000-8000-000000000104",
                mediaType: "image",
                url: "https://cdn.example/canonical.webp",
              },
            ],
          },
        ]);
      });
    } finally {
      await client.end();
    }
  });
});
