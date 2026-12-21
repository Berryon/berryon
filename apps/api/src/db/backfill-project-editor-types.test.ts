import postgres from "postgres";
import { afterEach, describe, expect, it } from "vitest";
import { createTestUser } from "../test/setup";
import { backfillPendingProjectEditorTypes } from "./backfill-project-editor-types";

const clients: postgres.Sql[] = [];

function openClient() {
  const client = postgres(process.env.DATABASE_URL!, { max: 1 });
  clients.push(client);
  return client;
}

afterEach(async () => {
  while (clients.length > 0) {
    const client = clients.pop()!;
    await client.end({ timeout: 5 });
  }
});

describe("backfillPendingProjectEditorTypes", () => {
  it("backfills pending flow and canvas projects completely without premature exit on concurrent deletes", async () => {
    const owner = await createTestUser();
    const admin = openClient();

    await admin`
      INSERT INTO "projects" (id, user_id, name, canvas_data, editor_type)
      SELECT
        gen_random_uuid(),
        ${owner.id},
        'Proj ' || g,
        CASE WHEN g % 4 = 0 THEN '{"format":"berryon-node-flow","version":2}'::json ELSE '[]'::json END,
        'canvas'
      FROM generate_series(1, 35) g
    `;
    await admin`UPDATE "projects" SET "editor_type" = 'pending' WHERE user_id = ${owner.id}`;

    const lockedRows = await admin<Array<{ id: string }>>`
      SELECT id FROM "projects" WHERE user_id = ${owner.id} ORDER BY id LIMIT 3
    `;
    const blocker = openClient();
    const runner = openClient();

    let releaseBlocker!: () => void;
    const blockerHeld = new Promise<void>((resolve) => {
      releaseBlocker = resolve;
    });
    let lockAcquired!: () => void;
    const lockReady = new Promise<void>((resolve) => {
      lockAcquired = resolve;
    });

    const blockerTx = blocker.begin(async (tx) => {
      await tx`DELETE FROM "projects" WHERE id = ${lockedRows[0]!.id}`;
      lockAcquired();
      await blockerHeld;
    });

    await lockReady;
    const backfillPromise = backfillPendingProjectEditorTypes(runner, 10);
    await new Promise((resolve) => setTimeout(resolve, 30));
    releaseBlocker();

    await blockerTx;
    const stats = await backfillPromise;
    expect(stats.updated).toBe(34);

    const summary = await admin<Array<{ editor_type: string; cnt: number }>>`
      SELECT "editor_type", count(*)::int AS cnt
      FROM "projects"
      WHERE user_id = ${owner.id}
      GROUP BY "editor_type"
      ORDER BY "editor_type"
    `;
    const pending = summary.find((row) => row.editor_type === "pending");
    expect(pending).toBeUndefined();
    const total = summary.reduce((sum, row) => sum + row.cnt, 0);
    expect(total).toBe(34);

    const secondRun = await backfillPendingProjectEditorTypes(runner, 10);
    expect(secondRun).toEqual({ batches: 0, updated: 0 });
  });

  it("completes deadlock-free when two instances run backfill concurrently with an active row lock", async () => {
    const owner = await createTestUser();
    const admin = openClient();

    await admin`
      INSERT INTO "projects" (id, user_id, name, canvas_data, editor_type)
      SELECT
        gen_random_uuid(),
        ${owner.id},
        'Concurrent ' || g,
        CASE WHEN g % 3 = 0 THEN '{"format":"berryon-node-flow","version":2}'::json ELSE '[]'::json END,
        'canvas'
      FROM generate_series(1, 60) g
    `;
    await admin`UPDATE "projects" SET "editor_type" = 'pending' WHERE user_id = ${owner.id}`;

    const [midRow] = await admin<Array<{ id: string }>>`
      SELECT id FROM "projects" WHERE user_id = ${owner.id} ORDER BY id OFFSET 15 LIMIT 1
    `;
    const blocker = openClient();
    const runnerA = openClient();
    const runnerB = openClient();

    let releaseBlocker!: () => void;
    const blockerHeld = new Promise<void>((resolve) => {
      releaseBlocker = resolve;
    });
    let lockAcquired!: () => void;
    const lockReady = new Promise<void>((resolve) => {
      lockAcquired = resolve;
    });

    const blockerTx = blocker.begin(async (tx) => {
      await tx`UPDATE "projects" SET name = 'Renamed during backfill' WHERE id = ${midRow!.id}`;
      lockAcquired();
      await blockerHeld;
    });

    await lockReady;
    const runA = backfillPendingProjectEditorTypes(runnerA, 20);
    const runB = backfillPendingProjectEditorTypes(runnerB, 20);
    await new Promise((resolve) => setTimeout(resolve, 40));
    releaseBlocker();

    const [, statsA, statsB] = await Promise.all([blockerTx, runA, runB]);
    expect(statsA.updated + statsB.updated).toBe(60);

    const remaining = await admin<Array<{ cnt: number }>>`
      SELECT count(*)::int AS cnt FROM "projects" WHERE user_id = ${owner.id} AND "editor_type" = 'pending'
    `;
    expect(remaining[0]?.cnt).toBe(0);

    const flowCount = await admin<Array<{ cnt: number }>>`
      SELECT count(*)::int AS cnt FROM "projects" WHERE user_id = ${owner.id} AND "editor_type" = 'flow'
    `;
    expect(flowCount[0]?.cnt).toBe(20);
  });
});
