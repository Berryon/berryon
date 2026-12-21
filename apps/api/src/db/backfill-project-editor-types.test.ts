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

  it("completes deadlock-free with zero pending rows when a multi-project account is cascade-deleted concurrently", async () => {
    const doomedUser = await createTestUser();
    const survivorUser = await createTestUser();
    const admin = openClient();

    await admin`
      INSERT INTO "projects" (id, user_id, name, canvas_data, editor_type)
      SELECT
        gen_random_uuid(),
        CASE WHEN g <= 25 THEN ${doomedUser.id} ELSE ${survivorUser.id} END,
        'Cascade ' || g,
        CASE WHEN g % 4 = 0 THEN '{"format":"berryon-node-flow","version":2}'::json ELSE '[]'::json END,
        'canvas'
      FROM generate_series(1, 55) g
    `;
    await admin`
      UPDATE "projects"
      SET "editor_type" = 'pending'
      WHERE user_id IN (${doomedUser.id}, ${survivorUser.id})
    `;

    const [doomedFirst] = await admin<Array<{ id: string }>>`
      SELECT id FROM "projects" WHERE user_id = ${doomedUser.id} ORDER BY id DESC LIMIT 1
    `;
    const blocker = openClient();
    const deleter = openClient();
    const runner = openClient();

    let releaseBlocker!: () => void;
    const blockerHeld = new Promise<void>((resolve) => {
      releaseBlocker = resolve;
    });
    let lockReadyResolve!: () => void;
    const lockReady = new Promise<void>((resolve) => {
      lockReadyResolve = resolve;
    });

    const blockerTx = blocker.begin(async (tx) => {
      await tx`UPDATE "projects" SET name = 'Held before cascade' WHERE id = ${doomedFirst!.id}`;
      lockReadyResolve();
      await blockerHeld;
    });

    const [{ pid: deleterPid }] = await deleter<Array<{ pid: number }>>`
      SELECT pg_backend_pid()::int AS pid
    `;

    await lockReady;
    const deletePromise = deleter`DELETE FROM "user" WHERE id = ${doomedUser.id}`.execute();
    const waitDeadline = Date.now() + 5_000;
    let isBlocked = false;
    while (Date.now() < waitDeadline) {
      const [row] = await admin<Array<{ blocked: boolean }>>`
        SELECT cardinality(pg_blocking_pids(${deleterPid})) > 0 AS blocked
      `;
      if (row?.blocked) {
        isBlocked = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(isBlocked).toBe(true);

    const backfillPromise = backfillPendingProjectEditorTypes(runner, 10);
    await new Promise((resolve) => setTimeout(resolve, 40));
    releaseBlocker();

    await Promise.all([blockerTx, deletePromise, backfillPromise]);

    const remaining = await admin<Array<{ cnt: number }>>`
      SELECT count(*)::int AS cnt
      FROM "projects"
      WHERE user_id IN (${doomedUser.id}, ${survivorUser.id}) AND "editor_type" = 'pending'
    `;
    expect(remaining[0]?.cnt).toBe(0);

    const survivorSummary = await admin<Array<{ editor_type: string; cnt: number }>>`
      SELECT "editor_type", count(*)::int AS cnt
      FROM "projects"
      WHERE user_id = ${survivorUser.id}
      GROUP BY "editor_type"
      ORDER BY "editor_type"
    `;
    expect(survivorSummary).toEqual([
      { editor_type: "canvas", cnt: 23 },
      { editor_type: "flow", cnt: 7 },
    ]);
  });

  it("backfills skipped rows after a concurrent multi-project account delete rolls back", async () => {
    const owner = await createTestUser();
    const admin = openClient();

    await admin`
      INSERT INTO "projects" (id, user_id, name, canvas_data, editor_type)
      SELECT
        gen_random_uuid(),
        ${owner.id},
        'Rollback ' || g,
        CASE WHEN g % 3 = 0 THEN '{"format":"berryon-node-flow","version":2}'::json ELSE '[]'::json END,
        'canvas'
      FROM generate_series(1, 24) g
    `;
    await admin`UPDATE "projects" SET "editor_type" = 'pending' WHERE user_id = ${owner.id}`;

    const deleter = openClient();
    const runner = openClient();

    let releaseRollback!: () => void;
    const rollbackGate = new Promise<void>((resolve) => {
      releaseRollback = resolve;
    });
    let deleteExecuted!: () => void;
    const deleteReady = new Promise<void>((resolve) => {
      deleteExecuted = resolve;
    });

    const rolledBackTx = deleter
      .begin(async (tx) => {
        await tx`DELETE FROM "user" WHERE id = ${owner.id}`;
        deleteExecuted();
        await rollbackGate;
        throw new Error("intentional rollback");
      })
      .catch(() => undefined);

    await deleteReady;
    const backfillPromise = backfillPendingProjectEditorTypes(runner, 8);
    await new Promise((resolve) => setTimeout(resolve, 40));
    releaseRollback();

    await rolledBackTx;
    const stats = await backfillPromise;
    expect(stats.updated).toBe(24);

    const summary = await admin<Array<{ editor_type: string; cnt: number }>>`
      SELECT "editor_type", count(*)::int AS cnt
      FROM "projects"
      WHERE user_id = ${owner.id}
      GROUP BY "editor_type"
      ORDER BY "editor_type"
    `;
    expect(summary).toEqual([
      { editor_type: "canvas", cnt: 16 },
      { editor_type: "flow", cnt: 8 },
    ]);
  });
});
