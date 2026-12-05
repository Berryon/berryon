import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { GenerationWorkflowBindingLike } from "../dispatch/dispatch";
import { recoverErroredGenerationWorkflows } from "./recovery";

const databaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5434/berryon_test";
const admin = postgres(databaseUrl, { max: 1 });
const concurrent = postgres(databaseUrl, { max: 1 });
const userPrefix = "runtime-workflow-recovery-test-";

async function fixture(now: Date, ageMinutes = 3, type = "image_generate") {
  const taskId = randomUUID();
  const attemptId = randomUUID();
  const userId = `${userPrefix}${randomUUID()}`;
  const createdAt = new Date(now.getTime() - ageMinutes * 60_000);
  await admin`
    INSERT INTO "user" (
      id, name, email, email_verified, credits, daily_balance,
      subscription_balance, permanent_balance, timezone
    ) VALUES (${userId}, 'Recovery Test', ${`${userId}@example.com`}, TRUE, 88, 0, 0, 88, 'UTC')
  `;
  await admin`
    INSERT INTO generation_tasks (
      id, user_id, type, source, status, request_payload, provider, provider_model,
      credits_reserved, credits_from_permanent, credits_reservation_status,
      idempotency_key, execution_engine, workflow_instance_id, execution_phase,
      created_at, updated_at
    ) VALUES (
      ${taskId}, ${userId}, ${type}, 'ui', 'running', '{}'::jsonb, 'apimart', 'gpt-image-2',
      12, 12, 'reserved', ${`recovery:${taskId}`}, 'cloudflare_workflow', ${taskId},
      'submission_unknown', ${createdAt}, ${createdAt}::timestamptz + INTERVAL '537 microseconds'
    )
  `;
  await admin`
    INSERT INTO generation_attempts (
      id, task_id, number, submission_key, provider, provider_model,
      provider_endpoint, input_fingerprint, status, provider_deadline_at, started_at
    ) VALUES (
      ${attemptId}, ${taskId}, 1, ${`recovery:${attemptId}`}, 'apimart', 'gpt-image-2',
      'v1/images/generations', ${"0".repeat(64)}, 'submission_unknown',
      ${new Date(now.getTime() + 600_000)}, ${createdAt}
    )
  `;
  return { taskId, attemptId, userId };
}

function binding(status = "errored") {
  const restart = vi.fn(async (_id: string) => {});
  const workflow: GenerationWorkflowBindingLike = {
    create: vi.fn(),
    get: vi.fn(async (id) => ({
      id,
      status: async () => ({ status }),
      restart: () => restart(id),
    })),
  };
  return { workflow, restart };
}

describe("generation Workflow recovery database integration", () => {
  beforeEach(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
  });
  afterAll(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
    await admin.end({ timeout: 1 });
    await concurrent.end({ timeout: 1 });
  });

  it("refunds image/video delivery deadlines once without restarting unknown submissions", async () => {
    const now = new Date();
    const image = await fixture(now, 6);
    const video = await fixture(now, 11, "video_generate");
    const waitingVideo = await fixture(now, 6, "video_generate");
    const { workflow, restart } = binding();
    for (let replay = 0; replay < 2; replay += 1) {
      const summary = await recoverErroredGenerationWorkflows(admin, workflow, now);
      expect(summary.failures).toEqual([]);
    }
    for (const entry of [image, video]) {
      const [task] = await admin`
        SELECT status, error_code, credits_reservation_status FROM generation_tasks
        WHERE id = ${entry.taskId}
      `;
      expect(task).toEqual({
        status: "failed",
        error_code: "generation_delivery_timeout",
        credits_reservation_status: "refunded",
      });
      const [account] =
        await admin`SELECT credits, permanent_balance FROM "user" WHERE id = ${entry.userId}`;
      expect(account).toEqual({ credits: 100, permanent_balance: 100 });
      const refunds =
        await admin`SELECT amount FROM credit_records WHERE user_id = ${entry.userId}`;
      expect(refunds).toEqual([{ amount: 12 }]);
    }
    const [waiting] =
      await admin`SELECT status FROM generation_tasks WHERE id = ${waitingVideo.taskId}`;
    expect(waiting.status).toBe("running");
    expect(restart).not.toHaveBeenCalled();
  });

  it("resumes callback identities and cached outputs from the latest attempt, never unknown IDs", async () => {
    const now = new Date();
    const callback = await fixture(now);
    const cached = await fixture(now);
    const unknown = await fixture(now);
    await admin`
      UPDATE generation_attempts SET callback_request_id = 'callback-candidate', recovery_pending = TRUE
      WHERE id = ${callback.attemptId}
    `;
    await admin`
      UPDATE generation_tasks SET status = 'failed', error_code = 'generation_delivery_timeout',
        credits_reservation_status = 'refunded' WHERE id = ${callback.taskId}
    `;
    await admin`
      UPDATE generation_attempts SET provider_outputs = '[{"index":0,"mediaType":"image","sourceUrl":"https://example.com/image.png"}]'::jsonb,
        recovery_pending = TRUE WHERE id = ${cached.attemptId}
    `;
    // An older succeeded attempt must not hide the newer callback-bearing attempt.
    await admin`UPDATE generation_attempts SET number = 2 WHERE id = ${callback.attemptId}`;
    await admin`
      INSERT INTO generation_attempts (
        id, task_id, number, submission_key, provider, provider_model, provider_endpoint,
        input_fingerprint, status, provider_deadline_at
      ) VALUES (${randomUUID()}, ${callback.taskId}, 1, ${randomUUID()}, 'apimart', 'gpt-image-2',
        'v1/images/generations', ${"0".repeat(64)}, 'succeeded', ${now})
    `;
    const { workflow, restart } = binding();
    expect((await recoverErroredGenerationWorkflows(admin, workflow, now)).failures).toEqual([]);
    expect(restart.mock.calls.map(([id]) => id).sort()).toEqual(
      [callback.taskId, cached.taskId].sort(),
    );
    expect(workflow.get).not.toHaveBeenCalledWith(unknown.taskId);
  });

  it("keeps cancellation, definitive failure and expired recovery-window fences", async () => {
    const now = new Date();
    const cancellation = await fixture(now, 6);
    const rejected = await fixture(now, 6);
    const old = await fixture(now, 25 * 60);
    for (const entry of [cancellation, rejected, old]) {
      await admin`
        UPDATE generation_attempts SET callback_request_id = ${`provider-${entry.attemptId}`}, recovery_pending = TRUE
        WHERE id = ${entry.attemptId}
      `;
    }
    await admin`UPDATE generation_tasks SET cancellation_requested_at = ${now} WHERE id = ${cancellation.taskId}`;
    await admin`
      UPDATE generation_tasks SET status = 'failed', error_code = 'provider_rejected',
        credits_reservation_status = 'refunded' WHERE id = ${rejected.taskId}
    `;
    const { workflow, restart } = binding();
    expect((await recoverErroredGenerationWorkflows(admin, workflow, now)).failures).toEqual([]);
    expect(restart).not.toHaveBeenCalled();
    const [task] = await admin`
      SELECT status, credits_reservation_status FROM generation_tasks WHERE id = ${cancellation.taskId}
    `;
    expect(task).toEqual({ status: "cancelled", credits_reservation_status: "refunded" });
  });

  it("preserves microsecond fences across overlapping cron scans and stale terminal status", async () => {
    const now = new Date();
    const entry = await fixture(now);
    await admin`
      UPDATE generation_attempts SET callback_request_id = 'recover-once', recovery_pending = TRUE
      WHERE id = ${entry.attemptId}
    `;
    // The binding deliberately keeps returning terminal status to model propagation lag.
    const { workflow, restart } = binding();
    const results = await Promise.all([
      recoverErroredGenerationWorkflows(admin, workflow, now),
      recoverErroredGenerationWorkflows(concurrent, workflow, now),
    ]);
    expect(results.flatMap((summary) => summary.failures)).toEqual([]);
    expect((await recoverErroredGenerationWorkflows(admin, workflow, now)).failures).toEqual([]);
    expect(restart).toHaveBeenCalledExactlyOnceWith(entry.taskId);
  });

  it("drains every overdue task across deadline pages in one cron pass", async () => {
    const now = new Date();
    for (let index = 0; index < 101; index += 1) await fixture(now, 6);
    const { workflow } = binding();
    const summary = await recoverErroredGenerationWorkflows(admin, workflow, now);
    expect(summary.failures).toEqual([]);
    expect(summary.reconciled).toBe(101);
    const [{ refunded }] = await admin`
      SELECT COUNT(*)::int AS refunded FROM generation_tasks
      WHERE user_id LIKE ${`${userPrefix}%`} AND credits_reservation_status = 'refunded'
    `;
    expect(refunded).toBe(101);
    const [{ records }] = await admin`
      SELECT COUNT(*)::int AS records FROM credit_records WHERE user_id LIKE ${`${userPrefix}%`}
    `;
    expect(records).toBe(101);
  });

  it("checks past 25 live instances to resume a later callback and backs off checked live rows", async () => {
    const now = new Date();
    const entries = [];
    for (let index = 0; index < 28; index += 1) entries.push(await fixture(now));
    entries.sort((a, b) => a.taskId.localeCompare(b.taskId));
    const ready = entries[27]!;
    for (const entry of entries) {
      await admin`
        UPDATE generation_attempts SET provider_request_id = ${`provider-${entry.attemptId}`}
        WHERE id = ${entry.attemptId}
      `;
    }
    await admin`
      UPDATE generation_attempts SET provider_request_id = NULL, callback_request_id = 'later-callback',
        recovery_pending = TRUE WHERE id = ${ready.attemptId}
    `;
    const restart = vi.fn(async () => {});
    const workflow: GenerationWorkflowBindingLike = {
      create: vi.fn(),
      get: vi.fn(async (id) => ({
        id,
        status: async () => ({ status: id === ready.taskId ? "complete" : "running" }),
        restart,
      })),
    };
    const summary = await recoverErroredGenerationWorkflows(admin, workflow, now);
    expect(summary).toMatchObject({ scanned: 28, active: 27, reconciled: 1, failures: [] });
    expect(workflow.get).toHaveBeenCalledWith(ready.taskId);
    expect(restart).toHaveBeenCalledOnce();
    const [{ checked }] = await admin`
      SELECT COUNT(*)::int AS checked FROM generation_tasks
      WHERE user_id LIKE ${`${userPrefix}%`} AND updated_at = ${now}
    `;
    expect(checked).toBe(28);
    await recoverErroredGenerationWorkflows(admin, workflow, now);
    expect(workflow.get).toHaveBeenCalledTimes(28);
  });
});
