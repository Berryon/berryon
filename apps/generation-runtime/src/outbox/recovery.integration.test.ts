import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PostgresWorkflowStore } from "../adapters/postgres/store";
import type { GenerationWorkflowBindingLike } from "../dispatch/dispatch";
import { recoverOutbox } from "./recovery";

const databaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5434/berryon_test";
const admin = postgres(databaseUrl, { max: 1 });
const userPrefix = "runtime-outbox-test-";

async function fixture(status: "pending" | "dead" = "pending", attemptCount = 8) {
  const taskId = randomUUID();
  const userId = `${userPrefix}${randomUUID()}`;
  await admin`
    INSERT INTO "user" (id, name, email, email_verified, credits, permanent_balance, timezone)
    VALUES (${userId}, 'Outbox Test', ${`${userId}@example.com`}, TRUE, 88, 88, 'UTC')
  `;
  await admin`
    INSERT INTO generation_tasks (
      id, user_id, type, source, status, request_payload, provider, provider_model,
      credits_reserved, credits_from_permanent, credits_reservation_status,
      execution_engine, workflow_instance_id, execution_phase, idempotency_key
    ) VALUES (
      ${taskId}, ${userId}, 'image_generate', 'ui', 'queued',
      ${admin.json({
        operation: "generate",
        payload: {
          prompt: "outbox regression",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      })}, 'fal', 'nano-banana-2', 12, 12, 'reserved',
      'cloudflare_workflow', ${taskId}, 'dispatching', ${`outbox:${taskId}`}
    )
  `;
  await admin`
    INSERT INTO generation_dispatch_outbox (
      task_id, workflow_instance_id, status, attempt_count, next_attempt_at
    ) VALUES (${taskId}, ${taskId}, ${status}, ${attemptCount}, NOW() - INTERVAL '1 minute')
  `;
  return { taskId, userId };
}

function unavailableWorkflow() {
  return {
    create: vi.fn().mockRejectedValue(new Error("create result unknown")),
    get: vi.fn().mockRejectedValue(new Error("lookup unavailable")),
  } satisfies GenerationWorkflowBindingLike;
}

async function readTask(taskId: string) {
  const [task] = await admin`
    SELECT status, execution_phase, credits_reservation_status
    FROM generation_tasks WHERE id = ${taskId}
  `;
  return task;
}

describe("exhausted outbox settlement integration", () => {
  beforeEach(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
  });
  afterAll(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
    await admin.end({ timeout: 1 });
  });

  it.each(["pending", "dead"] as const)(
    "settles an exhausted %s dispatch once without creating another Workflow",
    async (status) => {
      const { taskId, userId } = await fixture(status);
      const workflow = unavailableWorkflow();
      expect(await recoverOutbox(admin, workflow)).toMatchObject({ claimed: 1, dead: 1 });
      expect(await recoverOutbox(admin, workflow)).toMatchObject({ claimed: 0 });
      expect(workflow.create).not.toHaveBeenCalled();
      expect(workflow.get).not.toHaveBeenCalled();
      expect(await readTask(taskId)).toMatchObject({
        status: "failed",
        credits_reservation_status: "refunded",
      });
      const [account] =
        await admin`SELECT credits, permanent_balance FROM "user" WHERE id = ${userId}`;
      expect(account).toMatchObject({ credits: 100, permanent_balance: 100 });
      expect(await admin`SELECT id FROM credit_records WHERE user_id = ${userId}`).toHaveLength(1);
      // A delayed create/dispatch cannot make a terminal task eligible again.
      const store = new PostgresWorkflowStore(databaseUrl);
      const task = (await store.loadTask(taskId))!;
      await expect(store.prepareAttempt(task)).rejects.toThrow("workflow_task_is_terminal");
    },
  );

  it("settles the final failed create without relying on a successful status lookup", async () => {
    const { taskId } = await fixture("pending", 7);
    const workflow = unavailableWorkflow();
    expect(await recoverOutbox(admin, workflow)).toMatchObject({ dead: 1 });
    expect(workflow.create).toHaveBeenCalledOnce();
    expect(workflow.get).toHaveBeenCalledOnce();
    expect(await readTask(taskId)).toMatchObject({
      status: "failed",
      credits_reservation_status: "refunded",
    });
  });

  it("fences a prepared Workflow that starts running after dispatch exhaustion", async () => {
    const { taskId, userId } = await fixture();
    const store = new PostgresWorkflowStore(databaseUrl);
    const task = (await store.loadTask(taskId))!;
    const attempt = await store.prepareAttempt(task);
    const lane = await store.acquireLane(task, attempt, 0);
    expect(lane.kind).toBe("acquired");
    expect(await recoverOutbox(admin, unavailableWorkflow())).toMatchObject({ dead: 1 });
    expect(await store.markRunning(task, attempt)).toMatchObject({ status: "failed" });
    expect(
      await admin`SELECT id FROM generation_lane_leases WHERE task_id = ${taskId}`,
    ).toHaveLength(0);
    expect(await admin`SELECT id FROM credit_records WHERE user_id = ${userId}`).toHaveLength(1);
  });

  it("preserves a running submission when create and lookup both return ambiguous errors", async () => {
    const { taskId, userId } = await fixture("pending", 7);
    const store = new PostgresWorkflowStore(databaseUrl);
    const workflow = unavailableWorkflow();
    workflow.create.mockImplementationOnce(async () => {
      const task = (await store.loadTask(taskId))!;
      const attempt = await store.prepareAttempt(task);
      const running = await store.markRunning(task, attempt);
      await store.markSubmissionUnknown(running, attempt, "transport_error");
      throw new Error("create response lost after Workflow started");
    });
    expect(await recoverOutbox(admin, workflow)).toMatchObject({ dispatched: 1, dead: 0 });
    expect(await recoverOutbox(admin, workflow)).toMatchObject({ claimed: 0 });
    expect(workflow.create).toHaveBeenCalledOnce();
    expect(await readTask(taskId)).toMatchObject({
      status: "running",
      execution_phase: "submission_unknown",
      credits_reservation_status: "reserved",
    });
    expect(await admin`SELECT id FROM credit_records WHERE user_id = ${userId}`).toHaveLength(0);
  });

  it("keeps an unexpired final claim leased until its owner can finish", async () => {
    const { taskId } = await fixture();
    await admin`
      UPDATE generation_dispatch_outbox SET next_attempt_at = NOW() + INTERVAL '1 minute'
      WHERE task_id = ${taskId}
    `;
    expect(await recoverOutbox(admin, unavailableWorkflow())).toMatchObject({ claimed: 0 });
    expect(await readTask(taskId)).toMatchObject({
      status: "queued",
      credits_reservation_status: "reserved",
    });
  });

  it("rolls back terminal writes if refund fails and retries after the claim expires", async () => {
    const { taskId, userId } = await fixture();
    await admin`UPDATE "user" SET timezone = 'invalid/timezone' WHERE id = ${userId}`;
    const workflow = unavailableWorkflow();
    await expect(recoverOutbox(admin, workflow)).rejects.toThrow();
    expect(await readTask(taskId)).toMatchObject({
      status: "queued",
      credits_reservation_status: "reserved",
    });
    const [outbox] =
      await admin`SELECT status FROM generation_dispatch_outbox WHERE task_id = ${taskId}`;
    expect(outbox.status).toBe("pending");
    await admin`UPDATE "user" SET timezone = 'UTC' WHERE id = ${userId}`;
    await admin`
      UPDATE generation_dispatch_outbox SET next_attempt_at = NOW() - INTERVAL '1 minute'
      WHERE task_id = ${taskId}
    `;
    expect(await recoverOutbox(admin, workflow)).toMatchObject({ dead: 1 });
    expect(await admin`SELECT id FROM credit_records WHERE user_id = ${userId}`).toHaveLength(1);
    expect(workflow.create).not.toHaveBeenCalled();
  });
});
