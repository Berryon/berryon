import { randomUUID } from "node:crypto";
import type { LayerMetadata } from "@repo/shared";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import { PostgresWorkflowSettlement } from "./settlement";

const databaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5434/berryon_test";
const admin = postgres(databaseUrl, { max: 1 });
const userPrefix = "runtime-layerize-settlement-";

type Fixture = {
  task: WorkflowTaskRecord;
  attempt: PreparedAttempt;
  userId: string;
};

type FixtureOptions = {
  bria?: boolean;
  complimentary?: boolean;
  cancellationRequested?: boolean;
};

async function createFixture(options: FixtureOptions = {}): Promise<Fixture> {
  const taskId = randomUUID();
  const attemptId = randomUUID();
  const userId = `${userPrefix}${randomUUID()}`;
  const complimentary = options.complimentary ?? false;
  const paidReservation = options.bria ? 40 : 32;
  const reserved = complimentary ? 0 : paidReservation;
  const balance = 88 - reserved;
  const provider = options.bria ? "fal" : "apimart";
  const providerModel = options.bria ? "bria-ad-delayer" : "seedream-5-pro";
  const providerEndpoint = options.bria ? "bria/ad-delayer" : "v1/images/generations";
  const stateVersion = options.cancellationRequested ? 2 : 1;
  const requestPayload = {
    operation: "decompose",
    ...(options.bria
      ? {}
      : {
          metadata: { layerizeBilling: { complimentary, userChargeCap: complimentary ? 0 : 32 } },
        }),
    payload: {
      imageUrl: `https://img.berryon.ai/source/${taskId}.png`,
      mode: "fast",
      model: providerModel,
    },
  };

  await admin`
    INSERT INTO "user" (
      id, name, email, email_verified, credits, daily_balance,
      subscription_balance, permanent_balance, timezone
    )
    VALUES (
      ${userId}, 'Runtime Layerize', ${`${userId}@example.com`}, TRUE,
      ${balance}, 0, 0, ${balance}, 'UTC'
    )
  `;
  await admin`
    INSERT INTO generation_tasks (
      id, project_id, user_id, type, source, status, priority, request_payload,
      provider, provider_model, credits_reserved, credits_from_daily,
      credits_from_subscription, credits_from_permanent,
      credits_reservation_status, idempotency_key, execution_engine,
      workflow_instance_id, execution_phase, cancellation_requested_at,
      state_version, started_at
    )
    VALUES (
      ${taskId}, NULL, ${userId}, 'image_generate', 'ui', 'running', 0,
      ${admin.json(requestPayload)}, ${provider}, ${providerModel},
      ${reserved}, 0, 0, ${reserved}, 'reserved', ${`test:${taskId}`},
      'cloudflare_workflow', ${taskId}, 'waiting_provider',
      ${options.cancellationRequested ? new Date() : null}, ${stateVersion}, NOW()
    )
  `;
  if (!complimentary) {
    await admin`
      INSERT INTO credit_records (
        user_id, type, amount, balance_before, balance_after, metadata
      )
      VALUES (
        ${userId}, 'decompose', ${-reserved}, 88, ${balance},
        ${admin.json({ taskId, creditsReservationStatus: "reserved" })}
      )
    `;
  }
  await admin`
    INSERT INTO generation_attempts (
      id, task_id, number, submission_key, provider, provider_model,
      provider_endpoint, input_fingerprint, status, provider_request_id,
      provider_deadline_at, poll_count, started_at
    )
    VALUES (
      ${attemptId}, ${taskId}, 1, ${`submission:${attemptId}`}, ${provider},
      ${providerModel}, ${providerEndpoint},
      ${"a".repeat(64)},
      'waiting_provider', ${`apimart:${attemptId}`}, NOW() + INTERVAL '10 minutes', 1, NOW()
    )
  `;

  return {
    userId,
    task: {
      taskId,
      status: "running",
      provider,
      providerModel,
      requestPayload,
      stateVersion: options.cancellationRequested ? 1 : stateVersion,
      cancellationRequestedAt: null,
    },
    attempt: {
      attemptId,
      attemptNumber: 1,
      submissionKey: `submission:${attemptId}`,
      providerEndpoint,
      inputFingerprint: "a".repeat(64),
      providerRequestId: `apimart:${attemptId}`,
      providerDeadlineAt: new Date(Date.now() + 600_000).toISOString(),
      pollCount: 1,
    },
  };
}

function layerMetadata(index: number): LayerMetadata {
  return {
    layerType: index === 0 ? "background" : "subject",
    layerIndex: index,
    decompositionStrategy: "seedream-layerize",
    processingMode: "fast",
    bbox: index === 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: 0.1, y: 0.1, w: 0.5, h: 0.5 },
    name: index === 0 ? "Background" : `Layer ${index}`,
  };
}

function artifacts(fixture: Fixture, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    r2Key: `generation-results/${fixture.task.taskId}/${fixture.attempt.attemptId}/${index}`,
    mediaType: "image" as const,
    width: 1024,
    height: 1024,
    fileSize: 100 + index,
    mimeType: "image/png",
    layerMetadata: layerMetadata(index),
  }));
}

function settlement() {
  return new PostgresWorkflowSettlement(databaseUrl, {
    mediaCdnBaseUrl: "https://img.berryon.ai",
  });
}

describe("Postgres Workflow layerize settlement integration", () => {
  beforeEach(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
  });

  afterAll(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
    await admin.end({ timeout: 1 });
  });

  it("settles Bria at its fixed reservation, preserves editing metadata, and refunds failures once", async () => {
    const fixture = await createFixture({ bria: true });
    const outputs = artifacts(fixture, 20).map((artifact) => ({
      ...artifact,
      layerMetadata: {
        ...artifact.layerMetadata,
        decompositionStrategy: "bria-ad-delayer" as const,
        editable: {
          kind: "vector" as const,
          color: "#00000000",
          borderWidth: 2,
          borderColor: "#ECD099",
          borderRadius: 0,
        },
        canvasSize: { width: 640, height: 800 },
        layoutBounds: { x: -10, y: 0, width: 100, height: 100 },
      },
    }));
    const input = { task: fixture.task, attempt: fixture.attempt, artifacts: outputs };
    await expect(settlement().succeed(input)).resolves.toMatchObject({ status: "succeeded" });
    await expect(settlement().succeed(input)).resolves.toMatchObject({ status: "succeeded" });
    const [stored] =
      await admin`SELECT credits_reserved, credits_reservation_status, results FROM generation_tasks WHERE id = ${fixture.task.taskId}`;
    expect(stored).toMatchObject({ credits_reserved: 40, credits_reservation_status: "consumed" });
    expect(stored.results[0].layerMetadata).toEqual(outputs[0]?.layerMetadata);
    expect(await admin`SELECT id FROM ai_images WHERE user_id = ${fixture.userId}`).toHaveLength(
      20,
    );
    expect(
      await admin`SELECT operation, credits_charged FROM ai_usage_history WHERE user_id = ${fixture.userId}`,
    ).toEqual([{ operation: "decompose", credits_charged: 40 }]);
    expect(await admin`SELECT type FROM credit_records WHERE user_id = ${fixture.userId}`).toEqual([
      { type: "decompose" },
    ]);
    const failed = await createFixture({ bria: true });
    const failure = {
      task: failed.task,
      attempt: failed.attempt,
      errorCode: "provider_failed",
      errorMessage: "provider failed",
    };
    await settlement().fail(failure);
    await settlement().fail(failure);
    expect(
      await admin`SELECT amount FROM credit_records WHERE user_id = ${failed.userId} AND type = 'decompose_refund'`,
    ).toEqual([{ amount: 40 }]);
    const [account] = await admin`SELECT credits FROM "user" WHERE id = ${failed.userId}`;
    expect(account.credits).toBe(88);
    const cancelled = await createFixture({ bria: true, cancellationRequested: true });
    await settlement().cancel({ task: cancelled.task, attempt: cancelled.attempt });
    await settlement().cancel({ task: cancelled.task, attempt: cancelled.attempt });
    expect(
      await admin`SELECT amount FROM credit_records WHERE user_id = ${cancelled.userId} AND type = 'decompose_refund'`,
    ).toEqual([{ amount: 40 }]);
  });

  it("settles a paid layerize by actual layer count and replays idempotently", async () => {
    const fixture = await createFixture();
    const input = {
      task: fixture.task,
      attempt: fixture.attempt,
      artifacts: artifacts(fixture, 2),
    };

    await expect(settlement().succeed(input)).resolves.toMatchObject({ status: "succeeded" });
    await expect(settlement().succeed(input)).resolves.toMatchObject({ status: "succeeded" });

    const [account] = await admin`SELECT credits FROM "user" WHERE id = ${fixture.userId}`;
    expect(account.credits).toBe(78);
    const [task] = await admin`
      SELECT status, credits_reserved, credits_reservation_status, results
      FROM generation_tasks WHERE id = ${fixture.task.taskId}
    `;
    expect(task).toMatchObject({
      status: "succeeded",
      credits_reserved: 10,
      credits_reservation_status: "consumed",
    });
    expect(task.results[0].layerMetadata).toEqual(layerMetadata(0));
    expect(await admin`SELECT id FROM ai_images WHERE user_id = ${fixture.userId}`).toHaveLength(2);
    const usage =
      await admin`SELECT operation, credits_charged FROM ai_usage_history WHERE user_id = ${fixture.userId}`;
    expect(usage).toEqual([{ operation: "decompose", credits_charged: 10 }]);
    const refunds = await admin`
      SELECT amount, metadata FROM credit_records
      WHERE user_id = ${fixture.userId} AND type = 'decompose_refund'
    `;
    expect(refunds).toHaveLength(1);
    expect(refunds[0]).toMatchObject({ amount: 22 });
    expect(refunds[0].metadata).toMatchObject({
      actualLayerCount: 2,
      actualAmount: 10,
      refundedAmount: 22,
    });
  });

  it("records the complimentary first success without charging and without duplicating on replay", async () => {
    const fixture = await createFixture({ complimentary: true });
    const input = {
      task: fixture.task,
      attempt: fixture.attempt,
      artifacts: artifacts(fixture, 2),
    };

    await expect(settlement().succeed(input)).resolves.toMatchObject({ status: "succeeded" });
    await expect(settlement().succeed(input)).resolves.toMatchObject({ status: "succeeded" });

    const [account] = await admin`SELECT credits FROM "user" WHERE id = ${fixture.userId}`;
    expect(account.credits).toBe(88);
    const [record] = await admin`
      SELECT type, amount, metadata FROM credit_records WHERE user_id = ${fixture.userId}
    `;
    expect(record).toMatchObject({ type: "decompose_free", amount: 0 });
    expect(record.metadata).toMatchObject({
      actualLayerCount: 2,
      providerCostCredits: 10,
      sponsoredCredits: 10,
    });
    expect(
      await admin`SELECT id FROM ai_usage_history WHERE user_id = ${fixture.userId}`,
    ).toHaveLength(1);
  });

  it("keeps the 32-credit cap and annotates the reservation when provider cost is higher", async () => {
    const fixture = await createFixture();

    await expect(
      settlement().succeed({
        task: fixture.task,
        attempt: fixture.attempt,
        artifacts: artifacts(fixture, 9),
      }),
    ).resolves.toMatchObject({ status: "succeeded" });

    const [account] = await admin`SELECT credits FROM "user" WHERE id = ${fixture.userId}`;
    expect(account.credits).toBe(56);
    const [record] = await admin`
      SELECT metadata FROM credit_records
      WHERE user_id = ${fixture.userId} AND type = 'decompose'
        AND metadata->>'taskId' = ${fixture.task.taskId}
    `;
    expect(record.metadata).toMatchObject({
      actualLayerCount: 9,
      actualAmount: 32,
      providerCostCredits: 42,
      sponsoredCredits: 10,
      settlementStatus: "settled",
    });
    expect(
      await admin`SELECT id FROM credit_records WHERE user_id = ${fixture.userId} AND type = 'decompose_refund'`,
    ).toHaveLength(0);
  });

  it("uses decompose_refund for cancellation and failure", async () => {
    const cancelled = await createFixture({ cancellationRequested: true });
    await expect(
      settlement().cancel({ task: cancelled.task, attempt: cancelled.attempt }),
    ).resolves.toMatchObject({ status: "cancelled" });
    const [cancelRefund] = await admin`
      SELECT type, amount FROM credit_records
      WHERE user_id = ${cancelled.userId} AND type = 'decompose_refund'
    `;
    expect(cancelRefund).toMatchObject({ type: "decompose_refund", amount: 32 });

    const failed = await createFixture();
    const failInput = {
      task: failed.task,
      attempt: failed.attempt,
      errorCode: "provider_failed",
      errorMessage: "provider failed",
    };
    await expect(settlement().fail(failInput)).resolves.toMatchObject({ status: "failed" });
    await expect(settlement().fail(failInput)).resolves.toMatchObject({ status: "failed" });
    const failureRefunds = await admin`
      SELECT id, type, amount FROM credit_records
      WHERE user_id = ${failed.userId} AND type = 'decompose_refund'
    `;
    expect(failureRefunds).toEqual([
      expect.objectContaining({ type: "decompose_refund", amount: 32 }),
    ]);
  });
});
