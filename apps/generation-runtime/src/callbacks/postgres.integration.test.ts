import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createPostgresApimartReceiptRecorder, createPostgresFalReceiptRecorder } from "./postgres";

const databaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5434/berryon_test";
const admin = postgres(databaseUrl, { max: 1 });
const userPrefix = "runtime-provider-callback-test-";

async function insertFixture(provider: "apimart" | "fal") {
  const taskId = randomUUID();
  const attemptId = randomUUID();
  const userId = `${userPrefix}${randomUUID()}`;
  await admin`
    INSERT INTO "user" (id, name, email, email_verified)
    VALUES (${userId}, 'Callback Test', ${`${userId}@example.com`}, TRUE)
  `;
  await admin`
    INSERT INTO generation_tasks (
      id, user_id, type, source, status, request_payload, provider, provider_model,
      credits_reservation_status, idempotency_key, execution_engine, workflow_instance_id
    ) VALUES (
      ${taskId}, ${userId}, 'image_generate', 'ui', 'running', '{}'::jsonb,
      ${provider}, 'callback-test-model', 'reserved', ${`callback:${taskId}`},
      'cloudflare_workflow', ${taskId}
    )
  `;
  await admin`
    INSERT INTO generation_attempts (
      id, task_id, number, submission_key, provider, provider_model, provider_endpoint,
      input_fingerprint, status, provider_deadline_at, started_at
    ) VALUES (
      ${attemptId}, ${taskId}, 1, ${`callback:${attemptId}`}, ${provider}, 'callback-test-model',
      'v1/images/generations', ${"0".repeat(64)}, 'submitting', NOW() + INTERVAL '10 minutes', NOW()
    )
  `;
  return { taskId, attemptId, providerRequestId: `${provider}-${randomUUID()}` };
}

afterAll(async () => {
  await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
  await admin.end({ timeout: 1 });
});

describe.each([
  { provider: "apimart" as const, createRecorder: createPostgresApimartReceiptRecorder },
  { provider: "fal" as const, createRecorder: createPostgresFalReceiptRecorder },
])("$provider callback receipt persistence integration", ({ provider, createRecorder }) => {
  const record = createRecorder(() => postgres(databaseUrl, { max: 1 }));
  const fixture = () => insertFixture(provider);
  beforeEach(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
  });

  it("durably stores an early hint, rejects a conflicting identity and keeps duplicates idempotent", async () => {
    const receipt = await fixture();
    expect(await record(receipt)).toBe("accepted");
    const [attempt] = await admin`
      SELECT callback_request_id, recovery_pending, provider_request_id, provider_outputs, status
      FROM generation_attempts WHERE id = ${receipt.attemptId}
    `;
    expect(attempt).toEqual({
      callback_request_id: receipt.providerRequestId,
      recovery_pending: true,
      provider_request_id: null,
      provider_outputs: null,
      status: "submitting",
    });
    await admin`UPDATE generation_attempts SET recovery_pending = FALSE WHERE id = ${receipt.attemptId}`;
    expect(await record(receipt)).toBe("accepted");
    expect(await record({ ...receipt, providerRequestId: "different-id" })).toBe("conflict");
    const [duplicate] = await admin`
      SELECT callback_request_id, recovery_pending FROM generation_attempts WHERE id = ${receipt.attemptId}
    `;
    expect(duplicate).toEqual({
      callback_request_id: receipt.providerRequestId,
      recovery_pending: false,
    });
    const [task] = await admin`
      SELECT provider_request_id, status, credits_reservation_status
      FROM generation_tasks WHERE id = ${receipt.taskId}
    `;
    expect(task).toEqual({
      provider_request_id: null,
      status: "running",
      credits_reservation_status: "reserved",
    });
  });

  it.each(["failed", "cancelled", "succeeded"])(
    "accepts a late %s receipt without resurrecting the task or changing its refund",
    async (status) => {
      const receipt = await fixture();
      await admin`
        UPDATE generation_tasks SET status = ${status}, credits_reservation_status = 'refunded'
        WHERE id = ${receipt.taskId}
      `;
      await admin`UPDATE generation_attempts SET status = ${status} WHERE id = ${receipt.attemptId}`;
      expect(await record(receipt)).toBe("accepted");
      const [task] = await admin`
        SELECT status, credits_reservation_status FROM generation_tasks WHERE id = ${receipt.taskId}
      `;
      expect(task).toEqual({ status, credits_reservation_status: "refunded" });
    },
  );

  it("rejects wrong task/attempt pairs, unstarted attempts, other providers and other engines", async () => {
    const receipt = await fixture();
    const other = await fixture();
    expect(await record({ ...receipt, attemptId: other.attemptId })).toBe("not_found");
    await admin`UPDATE generation_attempts SET started_at = NULL WHERE id = ${receipt.attemptId}`;
    expect(await record(receipt)).toBe("not_found");
    const otherProvider = provider === "fal" ? "apimart" : "fal";
    await admin`UPDATE generation_attempts SET provider = ${otherProvider} WHERE id = ${other.attemptId}`;
    expect(await record(other)).toBe("not_found");
    await admin`UPDATE generation_attempts SET provider = ${provider} WHERE id = ${other.attemptId}`;
    await admin`UPDATE generation_tasks SET provider = ${otherProvider} WHERE id = ${other.taskId}`;
    expect(await record(other)).toBe("not_found");
    await admin`UPDATE generation_tasks SET provider = ${provider}, execution_engine = 'legacy_worker' WHERE id = ${other.taskId}`;
    expect(await record(other)).toBe("not_found");
  });

  it("serializes simultaneous receipts and fences already accepted provider identity", async () => {
    const receipt = await fixture();
    const results = await Promise.all([
      record(receipt),
      record({ ...receipt, providerRequestId: "conflicting-id" }),
    ]);
    expect(results.sort()).toEqual(["accepted", "conflict"]);
    const other = await fixture();
    await admin`
      UPDATE generation_attempts SET provider_request_id = 'accepted-provider-id'
      WHERE id = ${other.attemptId}
    `;
    expect(await record(other)).toBe("conflict");
    const acceptedTask = await fixture();
    await admin`UPDATE generation_tasks SET provider_request_id = 'accepted-task-id' WHERE id = ${acceptedTask.taskId}`;
    expect(await record(acceptedTask)).toBe("conflict");
  });
});
