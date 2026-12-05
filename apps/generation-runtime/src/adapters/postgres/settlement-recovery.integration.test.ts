import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type {
  MaterializedArtifact,
  PreparedAttempt,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import { PostgresWorkflowSettlement } from "./settlement";
import { settleDeliveryTimeoutTx } from "./settlement-preflight";

const databaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5434/berryon_test";
const admin = postgres(databaseUrl, { max: 1 });
const userPrefix = "runtime-delivery-test-";
const settlement = new PostgresWorkflowSettlement(databaseUrl, {
  mediaCdnBaseUrl: "https://img.berryon.ai",
});

async function fixture(kind: "image" | "video" | "decompose" = "image") {
  const taskId = randomUUID();
  const attemptId = randomUUID();
  const userId = `${userPrefix}${randomUUID()}`;
  const type = kind === "video" ? "video_generate" : "image_generate";
  let model = "nano-banana-2";
  let requestPayload: postgres.JSONValue = {
    operation: "generate",
    payload: { prompt: "a berry", model, aspectRatio: "1:1", imageSize: "1K", numberOfImages: 1 },
  };
  if (kind === "video") {
    model = "veo-3.1-fast-generate-preview";
    requestPayload = {
      operation: "video_generate",
      payload: { prompt: "a berry", model, aspectRatio: "16:9", duration: 8, resolution: "720p" },
    };
  }
  if (kind === "decompose") {
    model = "seedream-5-pro";
    requestPayload = {
      operation: "decompose",
      payload: { imageUrl: "https://img.berryon.ai/source.png", mode: "fast" },
      metadata: { layerizeBilling: { complimentary: false, userChargeCap: 12 } },
    };
  }
  const now = new Date();
  const createdAt = new Date(now.getTime() - 10 * 60_000);
  await admin`
    INSERT INTO "user" (
      id, name, email, email_verified, credits, daily_balance,
      subscription_balance, permanent_balance, timezone
    ) VALUES (${userId}, 'Delivery recovery', ${`${userId}@example.com`}, TRUE, 88, 0, 0, 88, 'UTC')
  `;
  await admin`
    INSERT INTO generation_tasks (
      id, user_id, type, source, status, request_payload, provider, provider_model,
      credits_reserved, credits_from_daily, credits_from_subscription, credits_from_permanent,
      credits_reservation_status, idempotency_key, execution_engine, workflow_instance_id,
      execution_phase, state_version, created_at, started_at, provider_request_id
    ) VALUES (
      ${taskId}, ${userId}, ${type}, 'ui', 'running', ${admin.json(requestPayload)}, 'apimart', ${model},
      12, 0, 0, 12, 'reserved', ${`delivery:${taskId}`}, 'cloudflare_workflow', ${taskId},
      'waiting_provider', 1, ${createdAt}, NOW(), ${`provider:${attemptId}`}
    )
  `;
  await admin`
    INSERT INTO generation_attempts (
      id, task_id, number, submission_key, provider, provider_model, provider_endpoint,
      input_fingerprint, status, provider_request_id, provider_deadline_at, started_at
    ) VALUES (
      ${attemptId}, ${taskId}, 1, ${`submission:${attemptId}`}, 'apimart', ${model},
      'v1/images/generations', ${"a".repeat(64)}, 'waiting_provider', ${`provider:${attemptId}`},
      NOW() + INTERVAL '10 minutes', NOW()
    )
  `;
  const task: WorkflowTaskRecord = {
    taskId,
    status: "running",
    provider: "apimart",
    providerModel: model,
    requestPayload,
    stateVersion: 1,
    cancellationRequestedAt: null,
  };
  const attempt: PreparedAttempt = {
    attemptId,
    attemptNumber: 1,
    submissionKey: `submission:${attemptId}`,
    providerEndpoint: "v1/images/generations",
    inputFingerprint: "a".repeat(64),
    providerRequestId: `provider:${attemptId}`,
    providerDeadlineAt: new Date(now.getTime() + 600_000).toISOString(),
    pollCount: 0,
  };
  const artifact: MaterializedArtifact = {
    r2Key: `generation-results/${taskId}/${attemptId}/0`,
    mediaType: kind === "video" ? "video" : "image",
    width: 1024,
    height: 1024,
    fileSize: 1234,
    mimeType: kind === "video" ? "video/mp4" : "image/png",
    ...(kind === "video" ? { duration: 4.064 } : {}),
    ...(kind === "decompose"
      ? {
          layerMetadata: {
            layerType: "background" as const,
            layerIndex: 0,
            decompositionStrategy: "seedream-layerize" as const,
            processingMode: "fast" as const,
            bbox: { x: 0, y: 0, w: 1, h: 1 },
          },
        }
      : {}),
  };
  return { task, attempt, artifacts: [artifact], userId, now, createdAt };
}

async function accountState(userId: string) {
  const [account] = await admin`SELECT credits FROM "user" WHERE id = ${userId}`;
  const records = await admin`SELECT amount FROM credit_records WHERE user_id = ${userId}`;
  return { credits: account?.credits, records };
}

describe("delivery timeout and recovery settlement", () => {
  beforeEach(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
  });
  afterAll(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
    await admin.end({ timeout: 1 });
  });

  it.each(["image", "video", "decompose"] as const)(
    "refunds once and delivers late %s results once without charging again",
    async (kind) => {
      const f = await fixture(kind);
      await expect(settlement.timeout(f.task.taskId)).resolves.toMatchObject({
        status: "failed",
        errorCode: "generation_delivery_timeout",
      });
      await expect(settlement.timeout(f.task.taskId)).resolves.toMatchObject({ status: "failed" });
      const [attempt] = await admin`
        SELECT status, recovery_pending, provider_request_id FROM generation_attempts WHERE id = ${f.attempt.attemptId}
      `;
      expect(attempt).toMatchObject({
        status: "waiting_provider",
        recovery_pending: true,
        provider_request_id: f.attempt.providerRequestId,
      });
      f.task.stateVersion = 2;
      await expect(settlement.succeed(f)).resolves.toMatchObject({ status: "succeeded" });
      await expect(settlement.succeed(f)).resolves.toMatchObject({ status: "succeeded" });
      const [task] = await admin`
        SELECT status, state_version, results, credits_reservation_status FROM generation_tasks WHERE id = ${f.task.taskId}
      `;
      expect(task).toMatchObject({
        status: "succeeded",
        state_version: 3,
        credits_reservation_status: "refunded",
      });
      expect(task.results).toHaveLength(1);
      expect(await accountState(f.userId)).toEqual({ credits: 100, records: [{ amount: 12 }] });
      expect(
        await admin`SELECT duration, credits_used FROM ai_images WHERE user_id = ${f.userId}`,
      ).toEqual([{ duration: kind === "video" ? 4 : null, credits_used: 0 }]);
      expect(
        await admin`SELECT success, credits_charged FROM ai_usage_history WHERE user_id = ${f.userId}`,
      ).toEqual([{ success: true, credits_charged: 0 }]);
      const [finishedAttempt] =
        await admin`SELECT status, recovery_pending FROM generation_attempts WHERE id = ${f.attempt.attemptId}`;
      expect(finishedAttempt).toEqual({ status: "succeeded", recovery_pending: false });
    },
  );

  it.each(["image", "video"] as const)(
    "uses the immutable created-at deadline for %s",
    async (kind) => {
      const f = await fixture(kind);
      const budget = (kind === "image" ? 5 : 10) * 60_000;
      const deadline = new Date(f.createdAt.getTime() + budget);
      await expect(
        admin.begin((tx) =>
          settleDeliveryTimeoutTx(tx, f.task.taskId, new Date(deadline.getTime() - 1)),
        ),
      ).resolves.toBeNull();
      await expect(
        admin.begin((tx) => settleDeliveryTimeoutTx(tx, f.task.taskId, deadline)),
      ).resolves.toMatchObject({ status: "failed", errorCode: "generation_delivery_timeout" });
      expect(await accountState(f.userId)).toEqual({ credits: 100, records: [{ amount: 12 }] });
    },
  );

  it.each(["submitting", "submission_unknown", "waiting_provider", "materializing", "finalizing"])(
    "defers transient %s errors without refund or lost provider identity",
    async (phase) => {
      const f = await fixture();
      await admin`UPDATE generation_tasks SET execution_phase = ${phase} WHERE id = ${f.task.taskId}`;
      await expect(
        settlement.reconcileFailure({
          taskId: f.task.taskId,
          errorCode: "provider_read_unavailable",
          errorMessage: "https://secret.invalid/?token=private",
        }),
      ).resolves.toMatchObject({ status: "recovery_pending" });
      const [task] = await admin`
        SELECT status, execution_phase, error_message, credits_reservation_status FROM generation_tasks WHERE id = ${f.task.taskId}
      `;
      expect(task).toMatchObject({
        status: "running",
        execution_phase: phase,
        credits_reservation_status: "reserved",
      });
      expect(task.error_message).not.toContain("private");
      const [attempt] = await admin`
        SELECT status, recovery_pending, provider_request_id, error_message FROM generation_attempts WHERE id = ${f.attempt.attemptId}
      `;
      expect(attempt).toMatchObject({
        status: "waiting_provider",
        recovery_pending: true,
        provider_request_id: f.attempt.providerRequestId,
      });
      expect(attempt.error_message).not.toContain("private");
      expect(await accountState(f.userId)).toEqual({ credits: 88, records: [] });
    },
  );

  it("lets cancellation win timeout and late delivery", async () => {
    const f = await fixture();
    await admin`UPDATE generation_tasks SET cancellation_requested_at = NOW(), state_version = 2 WHERE id = ${f.task.taskId}`;
    await expect(settlement.timeout(f.task.taskId)).resolves.toMatchObject({ status: "cancelled" });
    f.task.stateVersion = 3;
    await expect(settlement.succeed(f)).resolves.toMatchObject({ status: "cancelled" });
    expect(await accountState(f.userId)).toEqual({ credits: 100, records: [{ amount: 12 }] });
    expect(await admin`SELECT id FROM ai_images WHERE user_id = ${f.userId}`).toHaveLength(0);
  });

  it.each(["cancelled", "deleted", "different_failure", "not_refunded", "failed_attempt"])(
    "does not reopen a timeout when fenced by %s",
    async (fence) => {
      const f = await fixture();
      await settlement.timeout(f.task.taskId);
      f.task.stateVersion = 2;
      switch (fence) {
        case "cancelled":
          await admin`UPDATE generation_tasks SET cancellation_requested_at = NOW() WHERE id = ${f.task.taskId}`;
          break;
        case "deleted":
          await admin`UPDATE generation_tasks SET deleted_at = NOW() WHERE id = ${f.task.taskId}`;
          break;
        case "different_failure":
          await admin`UPDATE generation_tasks SET error_code = 'provider_failed' WHERE id = ${f.task.taskId}`;
          break;
        case "not_refunded":
          await admin`UPDATE generation_tasks SET credits_reservation_status = 'reserved' WHERE id = ${f.task.taskId}`;
          break;
        case "failed_attempt":
          await admin`UPDATE generation_attempts SET status = 'failed' WHERE id = ${f.attempt.attemptId}`;
          break;
      }
      await expect(settlement.succeed(f)).resolves.toMatchObject({ status: "failed" });
      expect(await admin`SELECT id FROM ai_images WHERE user_id = ${f.userId}`).toHaveLength(0);
      expect(await accountState(f.userId)).toEqual({ credits: 100, records: [{ amount: 12 }] });
    },
  );

  it("requires a fresh state version after a timeout wins the success race", async () => {
    const f = await fixture();
    await settlement.timeout(f.task.taskId);
    await expect(settlement.succeed(f)).rejects.toThrow("stale_state_version");
    expect(await admin`SELECT id FROM ai_images WHERE user_id = ${f.userId}`).toHaveLength(0);
    f.task.stateVersion = 2;
    await expect(settlement.succeed(f)).resolves.toMatchObject({ status: "succeeded" });
    expect(await accountState(f.userId)).toEqual({ credits: 100, records: [{ amount: 12 }] });
  });

  it("does not refund when success wins the timeout race", async () => {
    const f = await fixture();
    await admin`UPDATE generation_tasks SET created_at = NOW() WHERE id = ${f.task.taskId}`;
    await settlement.succeed(f);
    await expect(settlement.timeout(f.task.taskId)).resolves.toMatchObject({ status: "succeeded" });
    expect(await accountState(f.userId)).toEqual({ credits: 88, records: [] });
  });

  it.each(["image", "video"] as const)(
    "refunds an overdue active %s at the locked success boundary without publishing",
    async (kind) => {
      const f = await fixture(kind);
      await expect(settlement.succeed(f)).resolves.toMatchObject({
        status: "failed",
        errorCode: "generation_delivery_timeout",
      });
      await expect(settlement.succeed(f)).rejects.toThrow("stale_state_version");
      const [task] = await admin`
        SELECT status, results, credits_reservation_status FROM generation_tasks WHERE id = ${f.task.taskId}
      `;
      expect(task).toMatchObject({
        status: "failed",
        results: null,
        credits_reservation_status: "refunded",
      });
      expect(await admin`SELECT id FROM ai_images WHERE user_id = ${f.userId}`).toHaveLength(0);
      const [attempt] = await admin`
        SELECT status, recovery_pending, provider_request_id FROM generation_attempts WHERE id = ${f.attempt.attemptId}
      `;
      expect(attempt).toMatchObject({
        status: "waiting_provider",
        recovery_pending: true,
        provider_request_id: f.attempt.providerRequestId,
      });
      expect(await accountState(f.userId)).toEqual({ credits: 100, records: [{ amount: 12 }] });
    },
  );

  it("honors cancellation when an overdue success reaches settlement", async () => {
    const f = await fixture();
    await admin`UPDATE generation_tasks SET cancellation_requested_at = NOW(), state_version = 2 WHERE id = ${f.task.taskId}`;
    await expect(settlement.succeed(f)).resolves.toMatchObject({ status: "cancelled" });
    expect(await admin`SELECT id FROM ai_images WHERE user_id = ${f.userId}`).toHaveLength(0);
    expect(await accountState(f.userId)).toEqual({ credits: 100, records: [{ amount: 12 }] });
  });

  it("does not publish late results after the 24-hour recovery window", async () => {
    const f = await fixture();
    await admin`UPDATE generation_tasks SET created_at = NOW() - INTERVAL '25 hours' WHERE id = ${f.task.taskId}`;
    await settlement.timeout(f.task.taskId);
    f.task.stateVersion = 2;
    await expect(settlement.succeed(f)).resolves.toMatchObject({
      status: "failed",
      errorCode: "generation_delivery_timeout",
    });
    expect(await admin`SELECT id FROM ai_images WHERE user_id = ${f.userId}`).toHaveLength(0);
    const [attempt] =
      await admin`SELECT recovery_pending FROM generation_attempts WHERE id = ${f.attempt.attemptId}`;
    expect(attempt.recovery_pending).toBe(false);
    expect(await accountState(f.userId)).toEqual({ credits: 100, records: [{ amount: 12 }] });
  });

  it("stops recovery after a confirmed provider failure following a refund", async () => {
    const f = await fixture();
    await settlement.timeout(f.task.taskId);
    f.task.stateVersion = 2;
    const input = {
      ...f,
      errorCode: "provider_failed",
      errorMessage: "Provider confirmed failure",
    };
    await expect(settlement.fail(input)).resolves.toMatchObject({ status: "failed" });
    await expect(settlement.fail(input)).resolves.toMatchObject({ status: "failed" });
    const [attempt] =
      await admin`SELECT status, recovery_pending FROM generation_attempts WHERE id = ${f.attempt.attemptId}`;
    expect(attempt).toEqual({ status: "failed", recovery_pending: false });
    expect(await accountState(f.userId)).toEqual({ credits: 100, records: [{ amount: 12 }] });
  });
});
