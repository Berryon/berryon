import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresWorkflowStore } from "./store";

const databaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5434/berryon_test";
const admin = postgres(databaseUrl, { max: 1 });
const userPrefix = "runtime-store-test-";

async function insertTask(createdAt: Date, providerModel = "nano-banana-2") {
  const taskId = randomUUID();
  const userId = `${userPrefix}${randomUUID()}`;
  await admin`
    INSERT INTO "user" (id, name, email, email_verified)
    VALUES (${userId}, 'Runtime Store', ${`${userId}@example.com`}, TRUE)
  `;
  await admin`
    INSERT INTO generation_tasks (
      id, user_id, type, source, status, priority, request_payload,
      provider, provider_model, credits_reservation_status,
      idempotency_key, execution_engine, workflow_instance_id,
      execution_phase, state_version, created_at, updated_at
    )
    VALUES (
      ${taskId}, ${userId}, 'image_generate', 'ui', 'queued', 0,
      ${admin.json({
        operation: "generate",
        payload: {
          projectId: randomUUID(),
          prompt: "store integration",
          model: providerModel,
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      })},
      'fal', ${providerModel}, 'reserved', ${`store:${taskId}`},
      'cloudflare_workflow', ${taskId}, 'dispatching', 0, ${createdAt}, ${createdAt}
    )
  `;
  return { taskId, userId };
}

describe("Postgres Workflow store integration", () => {
  beforeEach(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
  });

  afterAll(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
    await admin.end({ timeout: 1 });
  });

  it("prepares, starts, records, polls, and cancels one attempt idempotently", async () => {
    const fixture = await insertTask(new Date("2026-08-18T01:00:00.000Z"));
    const store = new PostgresWorkflowStore(databaseUrl);
    const task = await store.loadTask(fixture.taskId);
    expect(task).not.toBeNull();

    const firstAttempt = await store.prepareAttempt(task!);
    await expect(store.prepareAttempt(task!)).resolves.toEqual(firstAttempt);
    const lane = await store.acquireLane(task!, firstAttempt, 0);
    expect(lane.kind).toBe("acquired");
    if (lane.kind !== "acquired") throw new Error("expected lane acquisition");

    const running = await store.markRunning(task!, firstAttempt);
    expect(running).toMatchObject({ status: "running", stateVersion: 1 });
    await expect(store.markRunning(running, firstAttempt)).resolves.toMatchObject({
      status: "running",
      stateVersion: 1,
    });
    const accepted = await store.recordSubmissionAccepted(running, firstAttempt, "fal-request-1");
    await expect(
      store.recordSubmissionAccepted(running, accepted, "fal-request-1"),
    ).resolves.toEqual(accepted);

    const poll = await store.preparePoll(running, accepted, lane.lease, 0);
    expect(poll).toMatchObject({
      kind: "continue",
      attempt: { providerRequestId: "fal-request-1", pollCount: 1 },
    });
    if (poll.kind !== "continue") throw new Error("expected poll continuation");

    await admin`
      UPDATE generation_tasks
      SET cancellation_requested_at = NOW(), state_version = state_version + 1
      WHERE id = ${fixture.taskId}
    `;
    await expect(store.preparePoll(running, poll.attempt, poll.lease, 1)).resolves.toMatchObject({
      kind: "cancelled",
      task: { cancellationRequestedAt: expect.any(String), stateVersion: 2 },
    });
    await store.releaseLane(poll.lease);
    expect(
      await admin`SELECT id FROM generation_lane_leases WHERE task_id = ${fixture.taskId}`,
    ).toHaveLength(0);
  });

  it("enforces lane capacity and admits an earlier waiting task first", async () => {
    const base = Date.parse("2026-08-18T02:00:00.000Z");
    const fixtures = await Promise.all(
      Array.from({ length: 11 }, (_, index) => insertTask(new Date(base + index * 1_000))),
    );
    const store = new PostgresWorkflowStore(databaseUrl);
    const tasks = await Promise.all(fixtures.map((fixture) => store.loadTask(fixture.taskId)));
    const attempts = await Promise.all(tasks.map((task) => store.prepareAttempt(task!)));

    const laterFirst = await store.acquireLane(tasks[1]!, attempts[1], 0);
    expect(laterFirst.kind).toBe("wait");
    const acquired = [];
    for (let index = 0; index < 10; index += 1) {
      const lane = await store.acquireLane(tasks[index]!, attempts[index], 0);
      expect(lane.kind).toBe("acquired");
      if (lane.kind !== "acquired") throw new Error("expected lane acquisition");
      acquired.push(lane);
    }
    const saturated = await store.acquireLane(tasks[10]!, attempts[10], 0);
    expect(saturated.kind).toBe("wait");

    await store.markRunning(tasks[0]!, attempts[0]);
    await store.releaseLane(acquired[0]!.lease);
    await expect(store.acquireLane(tasks[10]!, attempts[10], 0)).resolves.toMatchObject({
      kind: "acquired",
    });
  });

  it.each(["callback", "task"])(
    "rejects a submit acknowledgement conflicting with an earlier %s identity",
    async (source) => {
      const fixture = await insertTask(new Date());
      const store = new PostgresWorkflowStore(databaseUrl);
      const task = (await store.loadTask(fixture.taskId))!;
      const attempt = await store.prepareAttempt(task);
      const running = await store.markRunning(task, attempt);
      if (source === "callback") {
        await admin`UPDATE generation_attempts SET callback_request_id = 'first-id'
          WHERE id = ${attempt.attemptId}`;
      } else {
        await admin`UPDATE generation_tasks SET provider_request_id = 'first-id'
          WHERE id = ${task.taskId}`;
      }
      await expect(store.recordSubmissionAccepted(running, attempt, "other-id")).rejects.toThrow(
        "provider_request_identity_conflict",
      );
      expect((await store.getLatestAttempt(task.taskId))?.providerRequestId).toBeNull();
      await expect(
        store.recordSubmissionAccepted(running, attempt, "first-id"),
      ).resolves.toMatchObject({
        providerRequestId: "first-id",
      });
    },
  );

  it("persists output checkpoints and defers recovery without changing the public state", async () => {
    const fixture = await insertTask(new Date());
    const store = new PostgresWorkflowStore(databaseUrl);
    const task = (await store.loadTask(fixture.taskId))!;
    const attempt = await store.prepareAttempt(task);
    const running = await store.markRunning(task, attempt);
    const accepted = await store.recordSubmissionAccepted(running, attempt, "durable-request");
    await store.deferRecovery(task.taskId, "media_unavailable", "private provider error");
    expect(await store.getLatestAttempt(task.taskId)).toMatchObject({
      status: "waiting_provider",
      startedAt: expect.any(String),
      recoveryPending: true,
    });
    const outputs = [
      { index: 0, mediaType: "image" as const, sourceUrl: "https://fal.media/a.png" },
    ];
    await store.recordProviderOutputs(running, accepted, outputs);
    await store.recordProviderOutputs(running, accepted, [
      { ...outputs[0], sourceUrl: "https://fal.media/replay.png" },
    ]);
    expect(await store.getLatestAttempt(task.taskId)).toMatchObject({
      providerOutputs: outputs,
      recoveryPending: false,
    });
    await store.markPhase(task.taskId, attempt.attemptId, "finalizing");
    expect(await store.loadTask(task.taskId)).toMatchObject({
      status: "running",
      executionPhase: "finalizing",
      creditsReservationStatus: "reserved",
    });
    const [row] = await admin`
      SELECT error_message FROM generation_attempts WHERE id = ${attempt.attemptId}
    `;
    expect(row.error_message).toBe("generation recovery pending");
  });

  it("allows verified late delivery only for refunded delivery timeouts", async () => {
    const fixture = await insertTask(new Date());
    const store = new PostgresWorkflowStore(databaseUrl);
    const task = (await store.loadTask(fixture.taskId))!;
    const attempt = await store.prepareAttempt(task);
    await store.markRunning(task, attempt);
    await admin`
      UPDATE generation_tasks SET status = 'failed', error_code = 'generation_delivery_timeout',
        credits_reservation_status = 'refunded' WHERE id = ${task.taskId}
    `;
    await admin`
      UPDATE generation_attempts SET status = 'submission_unknown', callback_request_id = 'late-request'
      WHERE id = ${attempt.attemptId}
    `;
    expect(await store.getLatestAttempt(task.taskId)).toMatchObject({
      providerRequestId: null,
      callbackRequestId: "late-request",
    });
    const accepted = await store.recordSubmissionAccepted(task, attempt, "late-request");
    await admin`
      UPDATE generation_attempts SET provider_deadline_at = NOW() - INTERVAL '1 hour'
      WHERE id = ${attempt.attemptId}
    `;
    const lane = await store.acquireLane(task, accepted, 0);
    if (lane.kind !== "acquired") throw new Error("expected late recovery lane acquisition");
    expect(await store.preparePoll(task, accepted, lane.lease, 0)).toMatchObject({
      kind: "continue",
      task: { status: "failed", creditsReservationStatus: "refunded" },
      attempt: { status: "waiting_provider", providerRequestId: "late-request" },
    });
    await store.recordProviderOutputs(task, accepted, [
      { index: 0, mediaType: "image", sourceUrl: "https://fal.media/late.png" },
    ]);
    await store.deferRecovery(task.taskId, "settlement_unavailable", "private");
    expect(await store.loadTask(task.taskId)).toMatchObject({
      status: "failed",
      errorCode: "generation_delivery_timeout",
      creditsReservationStatus: "refunded",
      executionPhase: "materializing",
    });
    await admin`
      UPDATE generation_tasks SET cancellation_requested_at = NOW() WHERE id = ${task.taskId}
    `;
    await store.markPhase(task.taskId, attempt.attemptId, "finalizing");
    expect(await store.loadTask(task.taskId)).toMatchObject({ executionPhase: "materializing" });
  });

  it.each(["provider_rejected", "generation_delivery_timeout"])(
    "does not reopen failed attempts or persist recovery checkpoints for %s tasks",
    async (errorCode) => {
      const fixture = await insertTask(new Date());
      const store = new PostgresWorkflowStore(databaseUrl);
      const task = (await store.loadTask(fixture.taskId))!;
      const attempt = await store.prepareAttempt(task);
      await store.markRunning(task, attempt);
      await admin`
      UPDATE generation_tasks SET status = 'failed', error_code = ${errorCode},
        credits_reservation_status = 'refunded' WHERE id = ${task.taskId}
    `;
      await admin`UPDATE generation_attempts SET status = 'failed' WHERE id = ${attempt.attemptId}`;
      await expect(store.recordSubmissionAccepted(task, attempt, "too-late")).rejects.toThrow(
        "provider_submission_after_terminal",
      );
      await store.recordProviderOutputs(task, attempt, [
        { index: 0, mediaType: "image", sourceUrl: "https://fal.media/ignored.png" },
      ]);
      await store.deferRecovery(task.taskId, "recovery_pending", "private");
      await expect(store.acquireLane(task, attempt, 0)).resolves.toEqual({ kind: "cancelled" });
      await expect(
        store.preparePoll(
          task,
          attempt,
          {
            laneKey: "fal",
            attemptId: attempt.attemptId,
            leaseToken: "ignored",
            expiresAtMs: 0,
          },
          0,
        ),
      ).resolves.toMatchObject({ kind: "cancelled" });
      expect(await store.getLatestAttempt(task.taskId)).toMatchObject({
        status: "failed",
        providerOutputs: null,
        recoveryPending: false,
      });
    },
  );

  it("starts the provider budget after admission and does not extend it on replay", async () => {
    const fixture = await insertTask(new Date());
    const store = new PostgresWorkflowStore(databaseUrl);
    const task = (await store.loadTask(fixture.taskId))!;
    const attempt = await store.prepareAttempt(task);
    // Simulate a queue wait longer than the original provider deadline.
    await admin`
      UPDATE generation_attempts
      SET provider_deadline_at = NOW() - INTERVAL '1 second'
      WHERE id = ${attempt.attemptId}
    `;
    const lane = await store.acquireLane(task, attempt, 0);
    if (lane.kind !== "acquired") throw new Error("expected lane acquisition");
    const running = await store.markRunning(task, attempt);
    const [started] = await admin`
      SELECT provider_deadline_at, started_at FROM generation_attempts
      WHERE id = ${attempt.attemptId}
    `;
    expect(started.provider_deadline_at.getTime() - started.started_at.getTime()).toBe(600_000);
    await store.markRunning(running, attempt);
    const [replayed] = await admin`
      SELECT provider_deadline_at FROM generation_attempts WHERE id = ${attempt.attemptId}
    `;
    expect(replayed.provider_deadline_at).toEqual(started.provider_deadline_at);
    const accepted = await store.recordSubmissionAccepted(running, attempt, "after-queue-request");
    expect(await store.preparePoll(running, accepted, lane.lease, 0)).toMatchObject({
      kind: "continue",
    });
  });

  it("admits earlier tasks first across models sharing one provider lane", async () => {
    const base = Date.parse("2026-08-18T03:00:00.000Z");
    const [earlierFixture, laterFixture] = await Promise.all([
      insertTask(new Date(base), "nano-banana-2"),
      insertTask(new Date(base + 1_000), "seedream-4.5"),
    ]);
    const store = new PostgresWorkflowStore(databaseUrl);
    const earlierTask = await store.loadTask(earlierFixture.taskId);
    const laterTask = await store.loadTask(laterFixture.taskId);
    const earlierAttempt = await store.prepareAttempt(earlierTask!);
    const laterAttempt = await store.prepareAttempt(laterTask!);

    await expect(store.acquireLane(laterTask!, laterAttempt, 0)).resolves.toMatchObject({
      kind: "wait",
    });
    await expect(store.acquireLane(earlierTask!, earlierAttempt, 0)).resolves.toMatchObject({
      kind: "acquired",
    });
  });
});
