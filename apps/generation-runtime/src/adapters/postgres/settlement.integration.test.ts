import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import { PostgresWorkflowSettlement } from "./settlement";
import { settleDeliveryTimeoutTx } from "./settlement-preflight";

const databaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5434/berryon_test";
const admin = postgres(databaseUrl, { max: 1 });
const userPrefix = "runtime-settlement-test-";
type Fixture = {
  task: WorkflowTaskRecord;
  attempt: PreparedAttempt;
  userId: string;
  projectId: string | null;
  sourceVideoUrl: string | null;
};
type FixtureOptions = {
  cancellationRequested?: boolean;
  initialStatus?: "queued" | "running";
  operation?: "generate" | "upscale" | "bg_remove" | "expand" | "inpaint";
  type?: "image_generate" | "video_generate" | "video_edit";
  withAttempt?: boolean;
  projectless?: boolean;
};

async function createFixture(options: FixtureOptions = {}): Promise<Fixture> {
  const taskId = randomUUID();
  const attemptId = randomUUID();
  const userId = `${userPrefix}${randomUUID()}`;
  const type = options.type ?? "image_generate";
  const projectId = type === "image_generate" || options.projectless ? null : randomUUID();
  const sourceVideoUrl =
    type === "video_edit" ? `https://img.berryon.ai/source/${taskId}.mp4` : null;
  const providerModel =
    type === "video_edit"
      ? "happy-horse"
      : type === "video_generate"
        ? "veo-3.1-fast-generate-preview"
        : "nano-banana-2";
  const initialStatus = options.initialStatus ?? "running";
  const stateVersion = options.cancellationRequested ? 2 : initialStatus === "queued" ? 0 : 1;
  await admin`
    INSERT INTO "user" (
      id, name, email, email_verified, credits, daily_balance,
      subscription_balance, permanent_balance, timezone
    )
    VALUES (
      ${userId}, 'Runtime Settlement', ${`${userId}@example.com`}, TRUE,
      88, 0, 0, 88, 'UTC'
    )
  `;
  if (projectId) {
    await admin`
      INSERT INTO projects (id, user_id, name)
      VALUES (${projectId}, ${userId}, 'Runtime Settlement Project')
    `;
  }
  if (sourceVideoUrl && projectId) {
    await admin`
      INSERT INTO ai_images (
        project_id, user_id, source, media_type, prompt, r2_key, r2_url,
        width, height, file_size, mime_type, duration, credits_used, status
      )
      VALUES (
        ${projectId}, ${userId}, 'upload', 'video', 'source', ${`uploads/${taskId}.mp4`},
        ${sourceVideoUrl}, 1280, 720, 4321, 'video/mp4', 6, 0, 'completed'
      )
    `;
  }
  const operation = options.operation ?? "generate";
  const requestPayload =
    type === "video_generate"
      ? {
          operation: "video_generate",
          payload: {
            projectId,
            prompt: "a berry waving",
            model: providerModel,
            aspectRatio: "16:9",
            duration: 8,
            resolution: "720p",
          },
        }
      : type === "video_edit"
        ? {
            projectId,
            prompt: "make the berry wave",
            model: providerModel,
            videoUrl: sourceVideoUrl,
            inputDuration: 6,
            inputWidth: 1280,
            inputHeight: 720,
            resolution: "1080p",
          }
        : operation === "generate"
          ? {
              operation,
              payload: {
                projectId: randomUUID(),
                prompt: "runtime settlement",
                model: "nano-banana-2",
                aspectRatio: "1:1",
                imageSize: "1K",
                numberOfImages: 1,
              },
            }
          : operation === "upscale"
            ? {
                operation,
                payload: {
                  projectId: randomUUID(),
                  imageData: "https://img.berryon.ai/source.png",
                  upscaleFactor: "x2",
                },
              }
            : operation === "bg_remove"
              ? {
                  operation,
                  payload: {
                    projectId: randomUUID(),
                    imageData: "https://img.berryon.ai/source.png",
                  },
                }
              : {
                  operation,
                  payload: {
                    projectId: randomUUID(),
                    ...(operation === "inpaint"
                      ? { maskData: "https://img.berryon.ai/mask.png", prompt: "red hat" }
                      : {}),
                    imageData: "https://img.berryon.ai/source.png",
                    sourceWidth: 100,
                    sourceHeight: 100,
                    targetWidth: 200,
                    targetHeight: 200,
                    offsetX: 0,
                    offsetY: 0,
                  },
                };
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
      ${taskId}, ${projectId}, ${userId}, ${type}, 'ui', ${initialStatus}, 0,
      ${admin.json(requestPayload)},
      'fal', ${providerModel}, 12, 0, 0, 12, 'reserved',
      ${`test:${taskId}`}, 'cloudflare_workflow', ${taskId},
      ${initialStatus === "queued" ? "dispatching" : "waiting_provider"},
      ${options.cancellationRequested ? new Date() : null}, ${stateVersion},
      ${initialStatus === "running" ? new Date() : null}
    )
  `;
  if (options.withAttempt !== false) {
    await admin`
      INSERT INTO generation_attempts (
        id, task_id, number, submission_key, provider, provider_model,
        provider_endpoint, input_fingerprint, status, provider_request_id,
        provider_deadline_at, poll_count, started_at
      )
      VALUES (
        ${attemptId}, ${taskId}, 1, ${`submission:${attemptId}`}, 'fal',
        ${providerModel}, ${`fal-ai/${providerModel}`}, ${"a".repeat(64)},
        'waiting_provider', ${`fal:${attemptId}`}, NOW() + INTERVAL '10 minutes', 1, NOW()
      )
    `;
  }
  return {
    userId,
    projectId,
    sourceVideoUrl,
    task: {
      taskId,
      status: initialStatus,
      provider: "fal",
      providerModel,
      requestPayload: {},
      stateVersion: options.cancellationRequested ? 1 : stateVersion,
      cancellationRequestedAt: null,
    },
    attempt: {
      attemptId,
      attemptNumber: 1,
      submissionKey: `submission:${attemptId}`,
      providerEndpoint: `fal-ai/${providerModel}`,
      inputFingerprint: "a".repeat(64),
      providerRequestId: `fal:${attemptId}`,
      providerDeadlineAt: new Date(Date.now() + 600_000).toISOString(),
      pollCount: 1,
    },
  };
}

function imageArtifact(fixture: Fixture) {
  return {
    r2Key: `generation-results/${fixture.task.taskId}/${fixture.attempt.attemptId}/0`,
    mediaType: "image" as const,
    width: 1024,
    height: 1024,
    fileSize: 1234,
    mimeType: "image/png",
  };
}

async function createPreparedFixture(): Promise<Fixture> {
  const fixture = await createFixture({ initialStatus: "queued" });
  await admin`
    UPDATE generation_attempts
    SET status = 'prepared', provider_request_id = NULL, started_at = NULL
    WHERE id = ${fixture.attempt.attemptId}
  `;
  await admin`
    UPDATE generation_tasks SET execution_phase = 'waiting_lane'
    WHERE id = ${fixture.task.taskId}
  `;
  fixture.attempt.providerRequestId = null;
  return fixture;
}

function videoArtifact(fixture: Fixture) {
  return {
    r2Key: `generation-results/${fixture.task.taskId}/${fixture.attempt.attemptId}/0`,
    mediaType: "video" as const,
    width: 1280,
    height: 720,
    duration: fixture.sourceVideoUrl ? 4.6 : 4.064,
    fileSize: 9876,
    mimeType: "video/mp4",
  };
}

describe("Postgres Workflow settlement integration", () => {
  beforeEach(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
  });

  afterAll(async () => {
    await admin`DELETE FROM "user" WHERE id LIKE ${`${userPrefix}%`}`;
    await admin.end({ timeout: 1 });
  });

  it.each(["expired", "fresh", "task_provider_id", "attempt_provider_id"])(
    "refunds at the delivery deadline without declaring provider failure: %s",
    async (scenario) => {
      const fixture = await createFixture();
      const cutoff = new Date("2026-09-21T11:07:00Z");
      const createdAt = new Date(cutoff.getTime() + (scenario === "fresh" ? 1 : 0));
      await admin`
        UPDATE generation_tasks
        SET execution_phase = 'submission_unknown', created_at = ${createdAt}, started_at = NOW(),
            provider_request_id = ${scenario === "task_provider_id" ? "accepted" : null}
        WHERE id = ${fixture.task.taskId}
      `;
      await admin`
        UPDATE generation_attempts
        SET status = 'submission_unknown',
            provider_request_id = ${scenario === "attempt_provider_id" ? "accepted" : null}
        WHERE id = ${fixture.attempt.attemptId}
      `;
      const expire = () =>
        admin.begin((tx) =>
          settleDeliveryTimeoutTx(tx, fixture.task.taskId, new Date("2026-09-21T11:12:00Z")),
        );
      const expired = scenario !== "fresh";
      if (expired) {
        await expect(expire()).resolves.toMatchObject({
          status: "failed",
          errorCode: "generation_delivery_timeout",
        });
      } else {
        await expect(expire()).resolves.toBeNull();
      }
      await expect(expire()).resolves.toBeNull();
      const [task] = await admin`
        SELECT status, execution_phase, credits_reservation_status, state_version, error_code, finished_at
        FROM generation_tasks WHERE id = ${fixture.task.taskId}
      `;
      expect(task).toMatchObject({
        status: expired ? "failed" : "running",
        execution_phase: "submission_unknown",
        credits_reservation_status: expired ? "refunded" : "reserved",
        state_version: expired ? 2 : 1,
      });
      if (expired) {
        expect(task.error_code).toBe("generation_delivery_timeout");
        expect(task.finished_at).toBeInstanceOf(Date);
      }
      const [attempt] =
        await admin`SELECT status, recovery_pending FROM generation_attempts WHERE id = ${fixture.attempt.attemptId}`;
      expect(attempt).toMatchObject({ status: "submission_unknown", recovery_pending: expired });
      const [account] =
        await admin`SELECT credits, permanent_balance FROM "user" WHERE id = ${fixture.userId}`;
      expect(account).toMatchObject({
        credits: expired ? 100 : 88,
        permanent_balance: expired ? 100 : 88,
      });
      expect(
        await admin`SELECT id FROM credit_records WHERE user_id = ${fixture.userId}`,
      ).toHaveLength(expired ? 1 : 0);
      expect(
        await admin`SELECT id FROM ai_usage_history WHERE user_id = ${fixture.userId}`,
      ).toHaveLength(0);
    },
  );

  it("commits image, task result, usage, and reservation consumption atomically", async () => {
    const fixture = await createFixture();
    const settlement = new PostgresWorkflowSettlement(databaseUrl, {
      mediaCdnBaseUrl: "https://img.berryon.ai",
    });

    await expect(
      settlement.succeed({
        task: fixture.task,
        attempt: fixture.attempt,
        artifacts: [imageArtifact(fixture)],
      }),
    ).resolves.toMatchObject({ status: "succeeded" });
    await expect(
      settlement.succeed({
        task: fixture.task,
        attempt: fixture.attempt,
        artifacts: [imageArtifact(fixture)],
      }),
    ).resolves.toMatchObject({ status: "succeeded" });

    const [task] = await admin`
      SELECT status, credits_reservation_status, results, state_version,
             result_image_id, result_image_ids, result_urls
      FROM generation_tasks WHERE id = ${fixture.task.taskId}
    `;
    expect(task).toMatchObject({
      status: "succeeded",
      credits_reservation_status: "consumed",
      state_version: 2,
      result_image_id: null,
      result_image_ids: null,
      result_urls: null,
    });
    expect(task.results).toHaveLength(1);
    const images = await admin`
      SELECT r2_key, duration, credits_used FROM ai_images WHERE user_id = ${fixture.userId}
    `;
    expect(images).toEqual([
      expect.objectContaining({
        r2_key: imageArtifact(fixture).r2Key,
        duration: null,
        credits_used: 12,
      }),
    ]);
    expect(
      await admin`SELECT id FROM ai_usage_history WHERE user_id = ${fixture.userId}`,
    ).toHaveLength(1);
  });

  it("lets a committed cancellation request win the success race and refunds once", async () => {
    const fixture = await createFixture({ cancellationRequested: true });
    const settlement = new PostgresWorkflowSettlement(databaseUrl, {
      mediaCdnBaseUrl: "https://img.berryon.ai",
    });

    await expect(
      settlement.succeed({
        task: fixture.task,
        attempt: fixture.attempt,
        artifacts: [imageArtifact(fixture)],
      }),
    ).resolves.toMatchObject({ status: "cancelled" });

    const [task] = await admin`
      SELECT status, credits_reservation_status, state_version
      FROM generation_tasks WHERE id = ${fixture.task.taskId}
    `;
    expect(task).toMatchObject({
      status: "cancelled",
      credits_reservation_status: "refunded",
      state_version: 3,
    });
    const [account] = await admin`SELECT credits FROM "user" WHERE id = ${fixture.userId}`;
    expect(account.credits).toBe(100);
    expect(await admin`SELECT id FROM ai_images WHERE user_id = ${fixture.userId}`).toHaveLength(0);
    expect(
      await admin`SELECT id FROM credit_records WHERE user_id = ${fixture.userId}`,
    ).toHaveLength(1);
  });

  it.each(["generate", "inpaint"] as const)(
    "replays %s failure without a second refund or usage record",
    async (operation) => {
      const fixture = await createFixture({ operation });
      const settlement = new PostgresWorkflowSettlement(databaseUrl, {
        mediaCdnBaseUrl: "https://img.berryon.ai",
      });
      const fail = () =>
        settlement.fail({
          task: fixture.task,
          attempt: fixture.attempt,
          errorCode: "provider_failed",
          errorMessage: "provider failed safely",
        });

      await expect(fail()).resolves.toMatchObject({ status: "failed" });
      await expect(fail()).resolves.toMatchObject({ status: "failed" });
      const [account] = await admin`SELECT credits FROM "user" WHERE id = ${fixture.userId}`;
      expect(account.credits).toBe(100);
      expect(
        await admin`SELECT id FROM credit_records WHERE user_id = ${fixture.userId}`,
      ).toHaveLength(1);
      expect(
        await admin`SELECT id FROM ai_usage_history WHERE user_id = ${fixture.userId}`,
      ).toHaveLength(1);
    },
  );

  it("defers an interrupted queued task before an attempt exists without refunding", async () => {
    const fixture = await createFixture({ initialStatus: "queued", withAttempt: false });
    const settlement = new PostgresWorkflowSettlement(databaseUrl, {
      mediaCdnBaseUrl: "https://img.berryon.ai",
    });
    const fail = () =>
      settlement.reconcileFailure({
        taskId: fixture.task.taskId,
        errorCode: "workflow_store_unavailable",
        errorMessage: "The generation task could not start. Please retry.",
      });

    await expect(fail()).resolves.toMatchObject({
      status: "recovery_pending",
      errorCode: "workflow_store_unavailable",
    });
    await expect(fail()).resolves.toMatchObject({ status: "recovery_pending" });
    const [task] = await admin`
      SELECT status, execution_phase, credits_reservation_status, state_version, error_code
      FROM generation_tasks WHERE id = ${fixture.task.taskId}
    `;
    expect(task).toMatchObject({
      status: "queued",
      execution_phase: "dispatching",
      credits_reservation_status: "reserved",
      state_version: 0,
      error_code: "workflow_recovery_pending",
    });
    const [account] = await admin`SELECT credits FROM "user" WHERE id = ${fixture.userId}`;
    expect(account.credits).toBe(88);
    expect(
      await admin`SELECT id FROM credit_records WHERE user_id = ${fixture.userId}`,
    ).toHaveLength(0);
    expect(
      await admin`SELECT id FROM ai_usage_history WHERE user_id = ${fixture.userId}`,
    ).toHaveLength(0);
  });

  it.each([
    "prepared",
    "awaiting_submission",
    "no_attempt",
    "cancellation_requested",
    "deleted",
    "timeout_won",
    "started",
    "callback",
    "outputs",
    "different_attempt",
    "terminal_attempt",
  ] as const)(
    "reconciles a pre-submission failure against the locked rows: %s",
    async (scenario) => {
      const fixture = await createPreparedFixture();
      const { taskId } = fixture.task;
      const { attemptId } = fixture.attempt;
      const settlement = new PostgresWorkflowSettlement(databaseUrl, {
        mediaCdnBaseUrl: "https://img.berryon.ai",
      });
      switch (scenario) {
        case "no_attempt":
          await admin`DELETE FROM generation_attempts WHERE id = ${attemptId}`;
          break;
        case "terminal_attempt":
          await admin`UPDATE generation_attempts SET status = 'failed' WHERE id = ${attemptId}`;
          break;
        case "awaiting_submission":
          await admin`UPDATE generation_tasks SET status = 'awaiting_submission' WHERE id = ${taskId}`;
          break;
        case "cancellation_requested":
          await admin`UPDATE generation_tasks SET cancellation_requested_at = NOW() WHERE id = ${taskId}`;
          break;
        case "deleted":
          await admin`UPDATE generation_tasks SET deleted_at = NOW() WHERE id = ${taskId}`;
          break;
        case "timeout_won":
          await admin`UPDATE generation_tasks SET created_at = NOW() - INTERVAL '6 minutes' WHERE id = ${taskId}`;
          await settlement.timeout(taskId);
          break;
        case "started":
          await admin`UPDATE generation_attempts SET started_at = NOW() WHERE id = ${attemptId}`;
          break;
        case "callback":
          await admin`UPDATE generation_attempts SET callback_request_id = 'ack' WHERE id = ${attemptId}`;
          break;
        case "outputs":
          await admin`UPDATE generation_attempts SET provider_outputs = '[]'::jsonb WHERE id = ${attemptId}`;
          break;
      }
      let expectedAttempt: string | null = attemptId;
      if (scenario === "different_attempt") expectedAttempt = randomUUID();
      if (scenario === "no_attempt" || scenario === "terminal_attempt") expectedAttempt = null;
      const reconcile = () =>
        settlement.reconcileFailure({
          taskId,
          errorCode: "unexpected_workflow_error",
          errorMessage: "private details",
          beforeSubmission: {
            expectedStateVersion: fixture.task.stateVersion,
            attemptId: expectedAttempt,
            errorCode: "generation_input_preparation_failed",
          },
        });
      const outcome = await reconcile();
      expect(await reconcile()).toMatchObject({ status: outcome.status });
      const [task] =
        await admin`SELECT status, credits_reservation_status, error_code, error_message FROM generation_tasks WHERE id = ${taskId}`;
      const refunds = await admin`SELECT id FROM credit_records WHERE user_id = ${fixture.userId}`;
      if (["prepared", "awaiting_submission", "no_attempt"].includes(scenario)) {
        expect(outcome.status).toBe("failed");
        expect(task).toMatchObject({
          status: "failed",
          credits_reservation_status: "refunded",
          error_code: "generation_input_preparation_failed",
          error_message: "Image preparation failed. Your credits have been refunded.",
        });
        expect(refunds).toHaveLength(1);
      } else if (scenario === "cancellation_requested") {
        expect(outcome.status).toBe("cancelled");
        expect(task).toMatchObject({ status: "cancelled", credits_reservation_status: "refunded" });
        const [account] = await admin`
          SELECT credits, permanent_balance, daily_balance, subscription_balance
          FROM "user" WHERE id = ${fixture.userId}
        `;
        expect(account).toEqual({
          credits: 100,
          permanent_balance: 100,
          daily_balance: 0,
          subscription_balance: 0,
        });
        const records = await admin`
          SELECT amount, balance_before, balance_after, metadata->>'refundReason' AS reason
          FROM credit_records WHERE user_id = ${fixture.userId}
        `;
        expect(records).toEqual([
          { amount: 12, balance_before: 88, balance_after: 100, reason: "task_cancelled" },
        ]);
      } else if (scenario === "deleted" || scenario === "timeout_won") {
        expect(task.status).toBe(scenario === "deleted" ? "cancelled" : "failed");
        if (scenario === "timeout_won") expect(task.error_code).toBe("generation_delivery_timeout");
        expect(refunds).toHaveLength(1);
      } else {
        expect(outcome.status).toBe("recovery_pending");
        expect(task.credits_reservation_status).toBe("reserved");
        expect(refunds).toHaveLength(0);
      }
    },
  );

  it.each([false, true])(
    "settles queued preparation failure once with cancellation=%s",
    async (cancelled) => {
      const fixture = await createPreparedFixture();
      if (cancelled) {
        await admin`
          UPDATE generation_tasks SET cancellation_requested_at = NOW()
          WHERE id = ${fixture.task.taskId}
        `;
      }
      const settlement = new PostgresWorkflowSettlement(databaseUrl, {
        mediaCdnBaseUrl: "https://img.berryon.ai",
      });
      const fail = () =>
        settlement.fail({
          task: fixture.task,
          attempt: fixture.attempt,
          errorCode: "media_input_preparation_failed",
          errorMessage: "Input preparation failed before provider submission",
        });
      const status = cancelled ? "cancelled" : "failed";
      await expect(fail()).resolves.toMatchObject({ status });
      await expect(fail()).resolves.toMatchObject({ status });
      const [task] = await admin`
        SELECT status, credits_reservation_status, error_code, state_version
        FROM generation_tasks WHERE id = ${fixture.task.taskId}
      `;
      expect(task).toMatchObject({
        status,
        credits_reservation_status: "refunded",
        state_version: 1,
      });
      if (!cancelled) expect(task.error_code).toBe("media_input_preparation_failed");
      const [attempt] = await admin`
        SELECT status FROM generation_attempts WHERE id = ${fixture.attempt.attemptId}
      `;
      expect(attempt.status).toBe(status);
      const [account] = await admin`SELECT credits FROM "user" WHERE id = ${fixture.userId}`;
      expect(account.credits).toBe(100);
      expect(
        await admin`SELECT id FROM credit_records WHERE user_id = ${fixture.userId}`,
      ).toHaveLength(1);
      expect(
        await admin`SELECT id FROM ai_usage_history WHERE user_id = ${fixture.userId}`,
      ).toHaveLength(cancelled ? 0 : 1);
    },
  );

  it.each(["state_version", "attempt_identity", "running", "started", "provider_id", "ambiguous"])(
    "rejects queued preparation failure with %s fence without refunding",
    async (fence) => {
      const fixture = await createPreparedFixture();
      switch (fence) {
        case "state_version":
          fixture.task.stateVersion += 1;
          break;
        case "attempt_identity":
          fixture.attempt.attemptId = randomUUID();
          break;
        case "running":
          await admin`UPDATE generation_tasks SET status = 'running' WHERE id = ${fixture.task.taskId}`;
          break;
        case "started":
          await admin`UPDATE generation_attempts SET started_at = NOW() WHERE id = ${fixture.attempt.attemptId}`;
          break;
        case "provider_id":
          await admin`UPDATE generation_attempts SET provider_request_id = 'accepted' WHERE id = ${fixture.attempt.attemptId}`;
          break;
        case "ambiguous":
          await admin`UPDATE generation_tasks SET execution_phase = 'submission_unknown' WHERE id = ${fixture.task.taskId}`;
          break;
      }
      const settlement = new PostgresWorkflowSettlement(databaseUrl, {
        mediaCdnBaseUrl: "https://img.berryon.ai",
      });
      await expect(
        settlement.fail({
          task: fixture.task,
          attempt: fixture.attempt,
          errorCode: "media_input_preparation_failed",
          errorMessage: "Input preparation failed",
        }),
      ).rejects.toThrow("stale_or_started_attempt");
      const [task] = await admin`
        SELECT credits_reservation_status FROM generation_tasks WHERE id = ${fixture.task.taskId}
      `;
      expect(task.credits_reservation_status).toBe("reserved");
      const [account] = await admin`SELECT credits FROM "user" WHERE id = ${fixture.userId}`;
      expect(account.credits).toBe(88);
      expect(
        await admin`SELECT id FROM credit_records WHERE user_id = ${fixture.userId}`,
      ).toHaveLength(0);
      expect(
        await admin`SELECT id FROM ai_usage_history WHERE user_id = ${fixture.userId}`,
      ).toHaveLength(0);
    },
  );

  it.each(["upscale", "bg_remove", "expand", "inpaint"] as const)(
    "settles non-generate image operation %s with labels and usage",
    async (operation) => {
      const fixture = await createFixture({ operation });
      const settlement = new PostgresWorkflowSettlement(databaseUrl, {
        mediaCdnBaseUrl: "https://img.berryon.ai",
      });

      await expect(
        settlement.succeed({
          task: fixture.task,
          attempt: fixture.attempt,
          artifacts: [imageArtifact(fixture)],
        }),
      ).resolves.toMatchObject({ status: "succeeded" });

      const [image] = await admin`
        SELECT prompt, model, aspect_ratio, image_size, mime_type
        FROM ai_images WHERE user_id = ${fixture.userId}
      `;
      expect(image).toMatchObject({
        prompt: {
          upscale: "Upscale x2",
          bg_remove: "Remove background",
          expand: "Expand image",
          inpaint: "red hat",
        }[operation],
        model: "nano-banana-2",
        aspect_ratio: null,
        image_size: null,
        mime_type: "image/png",
      });
      const [usage] = await admin`
        SELECT operation FROM ai_usage_history WHERE user_id = ${fixture.userId}
      `;
      expect(usage.operation).toBe(
        {
          upscale: "upscale",
          bg_remove: "remove-background",
          expand: "expand",
          inpaint: "inpaint",
        }[operation],
      );
    },
  );

  it.each([false, true])("settles generated video with projectless=%s", async (projectless) => {
    const fixture = await createFixture({ type: "video_generate", projectless });
    const settlement = new PostgresWorkflowSettlement(databaseUrl, {
      mediaCdnBaseUrl: "https://img.berryon.ai",
    });

    await expect(
      settlement.succeed({
        task: fixture.task,
        attempt: fixture.attempt,
        artifacts: [videoArtifact(fixture)],
      }),
    ).resolves.toMatchObject({ status: "succeeded" });

    const [image] = await admin`
      SELECT id, media_type, prompt, model, aspect_ratio, resolution, duration, source_video_id
      FROM ai_images WHERE user_id = ${fixture.userId}
    `;
    expect(image).toMatchObject({
      media_type: "video",
      prompt: "a berry waving",
      model: "veo-3.1-fast-generate-preview",
      aspect_ratio: "16:9",
      resolution: "720p",
      duration: 4,
      source_video_id: null,
    });
    const [task] = await admin`
      SELECT result_video_id, results, credits_reservation_status
      FROM generation_tasks WHERE id = ${fixture.task.taskId}
    `;
    expect(task).toMatchObject({
      result_video_id: null,
      credits_reservation_status: "consumed",
    });
    expect(task.results).toEqual([
      expect.objectContaining({ mediaId: image.id, mediaType: "video", width: 1280, height: 720 }),
    ]);
  });

  it("settles edited video with source lookup, edit labels, and replay idempotency", async () => {
    const fixture = await createFixture({ type: "video_edit" });
    const settlement = new PostgresWorkflowSettlement(databaseUrl, {
      mediaCdnBaseUrl: "https://img.berryon.ai",
    });
    const [source] = await admin`
      SELECT id FROM ai_images WHERE user_id = ${fixture.userId} AND r2_url = ${fixture.sourceVideoUrl}
    `;

    const input = {
      task: fixture.task,
      attempt: fixture.attempt,
      artifacts: [videoArtifact(fixture)],
    };
    await expect(settlement.succeed(input)).resolves.toMatchObject({ status: "succeeded" });
    await expect(settlement.succeed(input)).resolves.toMatchObject({ status: "succeeded" });

    const [video] = await admin`
      SELECT id, media_type, prompt, model, aspect_ratio, resolution, duration, source_video_id
      FROM ai_images WHERE user_id = ${fixture.userId} AND media_type = 'video'
      ORDER BY created_at DESC
    `;
    expect(video).toMatchObject({
      media_type: "video",
      prompt: "make the berry wave",
      model: "happy-horse",
      aspect_ratio: null,
      resolution: "1080p",
      duration: 5,
      source_video_id: source.id,
    });
    expect(
      await admin`SELECT id FROM ai_images WHERE user_id = ${fixture.userId} AND source = 'ai'`,
    ).toHaveLength(1);
    expect(
      await admin`SELECT id FROM ai_usage_history WHERE user_id = ${fixture.userId}`,
    ).toHaveLength(1);
    const [usage] = await admin`
      SELECT operation FROM ai_usage_history WHERE user_id = ${fixture.userId}
    `;
    expect(usage.operation).toBe("video-edit");
  });
});
