import assert from "node:assert/strict";
import postgres from "postgres";
import { test } from "vitest";
import { selectCoverRows } from "./backfill-video-cover-selection";

// Session-local temporary tables shadow the application tables; no persisted rows are changed.
const url =
  process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5435/berryon_test";
const databaseName = new URL(url).pathname.replace(/^\/+/, "");
if (!/(?:^|_)test$/.test(databaseName)) {
  throw new Error(`Expected a *_test database, got ${databaseName}`);
}

test("cover selection bounds both lookup and processing across project, force, since and limit", async () => {
  const queries: string[] = [];
  const sql = postgres(url, {
    max: 1,
    debug: (_connection, query) => {
      queries.push(query);
    },
  });
  try {
    await sql`create temporary table ai_images (id text, r2_url text, duration int,
      media_type text, project_id text, created_at timestamptz, cover_r2_url text)`;
    await sql`create temporary table assets (id text, r2_url text, duration int,
      type text, created_at timestamptz, thumbnail_r2_url text)`;
    await sql`insert into ai_images select i::text, 'https://cdn.berryon.ai/video/' || i, 5,
      'video', case when i <= 5 then 'target' else 'other' end, '2026-11-01'::timestamptz,
      case when i = 1 then 'covered' else null end from generate_series(1, 30) i`;
    await sql`insert into assets select i::text, 'https://cdn.berryon.ai/uploads/' || i, 5,
      'video', '2026-11-02'::timestamptz, null from generate_series(1, 30) i`;
    const options = { force: false, projectId: null, since: null, limit: 20 };
    const lookups = () => queries.filter((query) => /select id, r2_url, duration/.test(query));
    queries.length = 0;
    const scoped = await selectCoverRows(sql, { ...options, projectId: "target" });
    assert.equal(scoped.imageRows.length, 4);
    assert.equal(scoped.assetRows.length, 0);
    assert.equal(lookups().length, 1, "project scope must not query the asset library");
    assert.match(lookups()[0], /project_id = \$\d/);
    assert.match(lookups()[0], /limit \$\d/);
    const forced = await selectCoverRows(sql, { ...options, projectId: "target", force: true });
    assert.equal(forced.imageRows.length, 5);
    queries.length = 0;
    const full = await selectCoverRows(sql, options);
    assert.equal(full.imageRows.length + full.assetRows.length, 20);
    assert.equal(lookups().length, 1, "exhausted limit must skip asset lookup");
    queries.length = 0;
    const recent = await selectCoverRows(sql, { ...options, since: "2026-11-02" });
    assert.equal(recent.imageRows.length, 0);
    assert.equal(recent.assetRows.length, 20);
    assert.equal(lookups().length, 2);
    assert.ok(
      lookups().every((query) => /limit \$\d/.test(query)),
      "every lookup is bounded",
    );
    await sql`delete from ai_images where project_id = 'other'`;
    const mixed = await selectCoverRows(sql, options);
    assert.equal(mixed.imageRows.length, 4);
    assert.equal(mixed.assetRows.length, 16, "asset query uses only the remaining budget");
    const unlimited = await selectCoverRows(sql, { ...options, limit: null });
    assert.equal(unlimited.imageRows.length + unlimited.assetRows.length, 34);
  } finally {
    await sql.end();
  }
});
