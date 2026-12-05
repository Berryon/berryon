import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApimartTransportError } from "../adapters/apimart/http";
import { createFalOrdinaryImagesProviderAdapter } from "../adapters/fal/ordinary-images";
import type {
  GenerationWorkflowPorts,
  PreparedAttempt,
  ProviderOutput,
  WorkflowOutcome,
  WorkflowTaskRecord,
} from "./contracts";
import { getGenerationDeliveryDeadline, isRecoverableDeliveryTimeout } from "./delivery-policy";
import { withWorkflowErrorReporting } from "./error-reporting";
import { parseGenerationWorkflowParams } from "./payload";
import { runGenerationWorkflow, type WorkflowStepRunner } from "./run";

const TASK_ID = "00000000-0000-4000-8000-000000000301";
const ATTEMPT_ID = "00000000-0000-4000-8000-000000000302";
const NOW = new Date("2026-09-21T12:00:00Z");
const OUTPUTS: readonly ProviderOutput[] = [
  { index: 0, mediaType: "image", sourceUrl: "https://example.invalid/verified.png" },
];

function fixture() {
  const task: WorkflowTaskRecord = {
    taskId: TASK_ID,
    status: "queued",
    provider: "apimart",
    providerModel: "gpt-image-2.5-flare",
    requestPayload: {},
    stateVersion: 0,
    cancellationRequestedAt: null,
    createdAt: NOW.toISOString(),
    type: "image_generate",
    creditsReservationStatus: "reserved",
  };
  const attempt: PreparedAttempt = {
    attemptId: ATTEMPT_ID,
    attemptNumber: 1,
    submissionKey: "one-attempt",
    providerEndpoint: "v1/images/generations",
    inputFingerprint: "a".repeat(64),
    providerRequestId: null,
    providerDeadlineAt: new Date(NOW.getTime() + 10 * 60_000).toISOString(),
    pollCount: 0,
    status: "prepared",
    startedAt: null,
  };
  let prepared = false;
  let refunds = 0;
  const lease = {
    laneKey: "apimart:image",
    attemptId: ATTEMPT_ID,
    leaseToken: "lease",
    expiresAtMs: Infinity,
  };
  const terminal = (): WorkflowOutcome => ({
    taskId: TASK_ID,
    status: task.status as "failed" | "cancelled" | "succeeded",
    errorCode: task.errorCode ?? undefined,
  });
  const ports: GenerationWorkflowPorts = {
    store: {
      loadTask: vi.fn(async () => ({ ...task })),
      getLatestAttempt: vi.fn(async () => (prepared ? { ...attempt } : null)),
      prepareAttempt: vi.fn(async () => {
        prepared = true;
        return { ...attempt };
      }),
      acquireLane: vi.fn(async () => ({ kind: "acquired" as const, lease })),
      markRunning: vi.fn(async () => {
        task.status = "running";
        task.stateVersion++;
        attempt.status = "submitting";
        attempt.startedAt = new Date().toISOString();
        return { ...task };
      }),
      recordSubmissionAccepted: vi.fn(async (_task, _attempt, id) => {
        attempt.providerRequestId = id;
        attempt.status = "waiting_provider";
        return { ...attempt };
      }),
      markSubmissionUnknown: vi.fn(async () => {
        attempt.status = "submission_unknown";
      }),
      preparePoll: vi.fn(async () => ({
        kind: "continue" as const,
        task: { ...task },
        attempt: { ...attempt },
        lease,
      })),
      releaseLane: vi.fn(async () => undefined),
      recordProviderOutputs: vi.fn(async (_task, _attempt, outputs) => {
        attempt.providerOutputs = outputs;
      }),
      markPhase: vi.fn(async (_taskId, _attemptId, phase) => {
        task.executionPhase = phase;
      }),
      deferRecovery: vi.fn(async () => {
        attempt.recoveryPending = true;
      }),
    },
    provider: {
      supportsIdempotencyKey: false,
      submit: vi.fn(async () => ({
        kind: "accepted" as const,
        providerRequestId: "task_provider_1",
      })),
      lookup: vi.fn(async () => ({ kind: "unsupported" as const })),
      status: vi.fn(async () => ({ kind: "succeeded" as const, outputs: OUTPUTS })),
      cancel: vi.fn(async () => "not_supported" as const),
    },
    materializer: {
      materialize: vi.fn(async () => [
        {
          r2Key: "immutable-result",
          mediaType: "image" as const,
          fileSize: 4,
          mimeType: "image/png",
        },
      ]),
      discard: vi.fn(async () => undefined),
    },
    outputModeration: { review: vi.fn(async () => ({ kind: "clear" as const })) },
    settlement: {
      timeout: vi.fn(async () => {
        if (task.status === "failed" || task.status === "cancelled" || task.status === "succeeded")
          return terminal();
        expect(Date.now()).toBeGreaterThanOrEqual(
          getGenerationDeliveryDeadline(new Date(task.createdAt!), task.type!).getTime(),
        );
        task.status = "failed";
        task.errorCode = "generation_delivery_timeout";
        task.creditsReservationStatus = "refunded";
        task.stateVersion++;
        refunds++;
        return terminal();
      }),
      reconcileFailure: vi.fn(async ({ errorCode }) => {
        if (task.cancellationRequestedAt) {
          task.status = "cancelled";
          return terminal();
        }
        if (task.status === "succeeded" || task.status === "cancelled") return terminal();
        attempt.recoveryPending = true;
        return { taskId: TASK_ID, status: "recovery_pending" as const, errorCode };
      }),
      fail: vi.fn(async ({ errorCode }) => {
        task.status = "failed";
        task.errorCode = errorCode;
        return terminal();
      }),
      cancel: vi.fn(async () => {
        task.status = "cancelled";
        return terminal();
      }),
      succeed: vi.fn(async () => {
        if (task.cancellationRequestedAt || task.deletedAt) {
          task.status = "cancelled";
          return terminal();
        }
        if (task.status === "failed" && !isRecoverableDeliveryTimeout(task)) return terminal();
        task.status = "succeeded";
        return terminal();
      }),
    },
  };
  const step: WorkflowStepRunner = {
    do: async <T>(_name: string, _options: object, callback: () => Promise<T>) => callback(),
    sleep: async (_name, duration) => {
      vi.setSystemTime(Date.now() + Number(duration));
    },
  };
  return {
    task,
    attempt,
    ports,
    step,
    refunds: () => refunds,
    run: (runner = step) =>
      runGenerationWorkflow(
        { taskId: TASK_ID, schemaVersion: 1 },
        TASK_ID,
        runner,
        ports,
        parseGenerationWorkflowParams,
      ),
  };
}

function observe(f: ReturnType<typeof fixture>) {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", send);
  const dsn = "https://0123456789abcdef0123456789abcdef@o1.ingest.us.sentry.io/1234";
  return {
    run: () => withWorkflowErrorReporting(f.step, dsn, TASK_ID, f.run),
    send,
    stage: () => {
      expect(send).toHaveBeenCalledOnce();
      const envelope = String(send.mock.calls[0][1]?.body);
      expect(envelope).not.toContain("customer-detail");
      return JSON.parse(envelope.split("\n")[2]).tags.stage;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("durable generation delivery recovery", () => {
  it.each(["transport", "http_503"])(
    "recovers a FAL %s submit from a callback identity without another POST",
    async (failure) => {
      const f = fixture();
      f.task.provider = "fal";
      f.task.providerModel = "nano-banana-2";
      f.task.requestPayload = {
        executionSpec: {
          version: 1,
          adapterKind: "fal-image",
          endpoint: "fal-ai/nano-banana-2",
          input: { prompt: "test" },
        },
      };
      f.attempt.providerEndpoint = "fal-ai/nano-banana-2";
      const fetchImpl = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") {
          if (failure === "transport") throw new Error("lost submit response");
          return new Response("gateway failure", { status: 503 });
        }
        if (String(url).includes("/status")) return Response.json({ status: "COMPLETED" });
        return Response.json({ images: [{ url: "https://fal.media/verified.png" }] });
      });
      f.ports.provider = createFalOrdinaryImagesProviderAdapter({ apiKey: "test", fetchImpl });
      expect((await f.run()).status).toBe("submission_unknown");
      expect((await f.run()).status).toBe("submission_unknown");
      expect(f.ports.settlement.fail).not.toHaveBeenCalled();
      f.attempt.callbackRequestId = "fal-recovered-id";
      expect((await f.run()).status).toBe("succeeded");
      expect(fetchImpl.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
      expect(f.attempt.providerRequestId).toBe("fal-recovered-id");
      expect(f.refunds()).toBe(0);
    },
  );

  it("settles an authoritative FAL completed failure without waiting for the delivery deadline", async () => {
    const f = fixture();
    f.task.provider = "fal";
    f.task.providerModel = "nano-banana-2";
    f.task.requestPayload = {
      executionSpec: {
        version: 1,
        adapterKind: "fal-image",
        endpoint: "fal-ai/nano-banana-2",
        input: { prompt: "test" },
      },
    };
    f.attempt.providerEndpoint = "fal-ai/nano-banana-2";
    f.ports.provider = createFalOrdinaryImagesProviderAdapter({
      apiKey: "test",
      fetchImpl: async (_url, init) =>
        Response.json(
          init?.method === "POST"
            ? { request_id: "fal-failed-id" }
            : { status: "COMPLETED", error: "runner failed", error_type: "runner_server_error" },
        ),
    });
    expect((await f.run()).status).toBe("failed");
    expect(f.ports.settlement.fail).toHaveBeenCalledOnce();
    expect(f.ports.settlement.timeout).not.toHaveBeenCalled();
    expect(f.ports.settlement.reconcileFailure).not.toHaveBeenCalled();
    expect(f.ports.materializer.materialize).not.toHaveBeenCalled();
    expect(Date.now()).toBe(NOW.getTime());
  });

  it.each(["throw", "observation"])(
    "recovers a lost submit response (%s) from a verified callback without a second POST",
    async (mode) => {
      const f = fixture();
      if (mode === "throw")
        vi.mocked(f.ports.provider.submit).mockRejectedValueOnce(
          new ApimartTransportError("submission", "timeout"),
        );
      else
        vi.mocked(f.ports.provider.submit).mockResolvedValueOnce({
          kind: "ambiguous",
          reason: "timeout",
        });
      expect((await f.run()).status).toBe("submission_unknown");
      expect((await f.run()).status).toBe("submission_unknown");
      f.attempt.callbackRequestId = "task_provider_callback";
      expect((await f.run()).status).toBe("succeeded");
      expect(f.ports.provider.submit).toHaveBeenCalledTimes(1);
      expect(f.ports.provider.status).toHaveBeenCalledWith(
        expect.objectContaining({
          attempt: expect.objectContaining({ providerRequestId: "task_provider_callback" }),
        }),
      );
      expect(f.attempt.providerRequestId).toBe("task_provider_callback");
      expect(f.attempt.providerOutputs).toEqual(OUTPUTS);
      expect(f.ports.settlement.fail).not.toHaveBeenCalled();
    },
  );

  it("defers a transient GET and resumes the same provider identity", async () => {
    const f = fixture();
    vi.mocked(f.ports.provider.status).mockRejectedValueOnce(new Error("temporary status outage"));
    expect((await f.run()).status).toBe("recovery_pending");
    expect(f.task.status).toBe("running");
    expect((await f.run()).status).toBe("succeeded");
    expect(f.ports.provider.submit).toHaveBeenCalledTimes(1);
    expect(f.ports.provider.status).toHaveBeenCalledTimes(2);
    expect(f.refunds()).toBe(0);
  });

  it("never submits after a crash left a started attempt without a provider identity", async () => {
    const f = fixture();
    const markRunning = f.ports.store.markRunning;
    f.ports.store.markRunning = async (...args) => {
      await markRunning(...args);
      throw new Error("lost database acknowledgement before POST");
    };
    expect((await f.run()).status).toBe("recovery_pending");
    expect((await f.run()).status).toBe("submission_unknown");
    expect(f.ports.provider.submit).not.toHaveBeenCalled();
  });

  it("does not revive a permanently failed attempt within a refunded delivery timeout", async () => {
    const f = fixture();
    vi.mocked(f.ports.provider.status).mockRejectedValueOnce(new Error("temporary outage"));
    await f.run();
    f.task.status = "failed";
    f.task.errorCode = "generation_delivery_timeout";
    f.task.creditsReservationStatus = "refunded";
    f.attempt.status = "failed";
    f.attempt.providerOutputs = OUTPUTS;
    expect((await f.run()).status).toBe("failed");
    expect(f.ports.materializer.materialize).not.toHaveBeenCalled();
  });

  it("retries materialization from the persisted output snapshot, not provider execution", async () => {
    const f = fixture();
    vi.mocked(f.ports.materializer.materialize).mockRejectedValueOnce(
      new Error("temporary download outage"),
    );
    expect((await f.run()).status).toBe("recovery_pending");
    expect(f.attempt.providerOutputs).toEqual(OUTPUTS);
    expect(f.ports.materializer.discard).not.toHaveBeenCalled();
    expect((await f.run()).status).toBe("succeeded");
    expect(f.ports.provider.submit).toHaveBeenCalledTimes(1);
    expect(f.ports.provider.status).toHaveBeenCalledTimes(1);
    expect(f.ports.materializer.materialize).toHaveBeenCalledTimes(2);
  });

  it.each(["image_generate", "video_generate"] as const)(
    "bounds %s waiting from task creation and may deliver a verified late result free",
    async (type) => {
      const f = fixture();
      f.task.type = type;
      vi.mocked(f.ports.provider.status).mockResolvedValue({ kind: "pending" });
      expect(await f.run()).toMatchObject({
        status: "failed",
        errorCode: "generation_delivery_timeout",
      });
      expect(Date.now() - NOW.getTime()).toBe(type === "image_generate" ? 300_000 : 600_000);
      expect(f.attempt.providerRequestId).toBe("task_provider_1");
      expect(f.attempt.status).toBe("waiting_provider");
      expect(f.refunds()).toBe(1);
      vi.mocked(f.ports.provider.status).mockResolvedValue({ kind: "succeeded", outputs: OUTPUTS });
      expect((await f.run()).status).toBe("succeeded");
      expect(f.task.creditsReservationStatus).toBe("refunded");
      expect(f.ports.provider.submit).toHaveBeenCalledTimes(1);
      expect(f.refunds()).toBe(1);
    },
  );

  it.each(["cancelled", "deleted", "too_old"])(
    "does not deliver late results for %s tasks",
    async (reason) => {
      const f = fixture();
      vi.mocked(f.ports.provider.status).mockRejectedValueOnce(new Error("temporary outage"));
      await f.run();
      f.task.status = "failed";
      f.task.errorCode = "generation_delivery_timeout";
      f.task.creditsReservationStatus = "refunded";
      if (reason === "cancelled") f.task.cancellationRequestedAt = NOW.toISOString();
      if (reason === "deleted") f.task.deletedAt = NOW.toISOString();
      if (reason === "too_old") vi.setSystemTime(NOW.getTime() + 24 * 60 * 60_000);
      expect((await f.run()).status).toBe("failed");
      expect(f.ports.materializer.materialize).not.toHaveBeenCalled();
      expect(f.ports.provider.status).toHaveBeenCalledTimes(1);
    },
  );

  it("does not begin submission when admission has already spent the delivery budget", async () => {
    const f = fixture();
    vi.setSystemTime(NOW.getTime() + 300_000);
    expect((await f.run()).status).toBe("failed");
    expect(f.ports.provider.submit).not.toHaveBeenCalled();
    expect(f.ports.store.prepareAttempt).not.toHaveBeenCalled();
  });

  it("never starts a first POST when timeout settlement wins the markRunning lock", async () => {
    const f = fixture();
    vi.setSystemTime(NOW.getTime() + 299_000);
    vi.mocked(f.ports.store.markRunning).mockImplementation(async () => {
      vi.setSystemTime(NOW.getTime() + 300_000);
      await f.ports.settlement.timeout(TASK_ID);
      return { ...f.task };
    });
    expect(await f.run()).toMatchObject({
      status: "failed",
      errorCode: "generation_delivery_timeout",
    });
    expect(f.attempt.status).toBe("prepared");
    expect(f.attempt.startedAt).toBeNull();
    expect(f.ports.provider.submit).not.toHaveBeenCalled();
    expect(f.ports.provider.status).not.toHaveBeenCalled();
    expect(f.ports.store.releaseLane).toHaveBeenCalledOnce();
  });

  it("does not start a prepared attempt after manually restarting a refunded timeout", async () => {
    const f = fixture();
    await f.ports.store.prepareAttempt(f.task);
    vi.setSystemTime(NOW.getTime() + 300_000);
    await f.ports.settlement.timeout(TASK_ID);
    expect(await f.run()).toMatchObject({
      status: "failed",
      errorCode: "generation_delivery_timeout",
    });
    expect(f.ports.store.markRunning).not.toHaveBeenCalled();
    expect(f.ports.provider.submit).not.toHaveBeenCalled();
    expect(f.ports.provider.status).not.toHaveBeenCalled();
  });

  it("rechecks the deadline after input preparation and never submits after it", async () => {
    const f = fixture();
    f.task.requestPayload = { inputPreparation: "media-v1" };
    f.ports.inputPreparer = {
      prepare: vi.fn(async (task) => {
        vi.setSystemTime(NOW.getTime() + 300_000);
        return task;
      }),
    };
    expect((await f.run()).status).toBe("failed");
    expect(f.ports.provider.submit).not.toHaveBeenCalled();
  });

  it("refunds immediately when materialization throws at the customer deadline and preserves late recovery", async () => {
    const f = fixture();
    vi.mocked(f.ports.materializer.materialize).mockImplementationOnce(async () => {
      vi.setSystemTime(NOW.getTime() + 300_000);
      throw new Error("media materialization timed out");
    });
    expect(await f.run()).toMatchObject({
      status: "failed",
      errorCode: "generation_delivery_timeout",
    });
    expect(f.refunds()).toBe(1);
    expect(f.task.creditsReservationStatus).toBe("refunded");
    expect(f.ports.settlement.timeout).toHaveBeenCalledOnce();
    expect(f.ports.settlement.reconcileFailure).not.toHaveBeenCalled();
    expect(f.ports.settlement.succeed).not.toHaveBeenCalled();
    expect(f.ports.materializer.discard).not.toHaveBeenCalled();
    expect(f.attempt.providerOutputs).toEqual(OUTPUTS);

    vi.mocked(f.ports.materializer.materialize).mockRejectedValueOnce(
      new Error("media materialization timed out"),
    );
    expect((await f.run()).status).toBe("recovery_pending");
    expect(f.ports.settlement.timeout).toHaveBeenCalledOnce();
    expect((await f.run()).status).toBe("succeeded");
    expect(f.refunds()).toBe(1);
    expect(f.task.creditsReservationStatus).toBe("refunded");
    expect(f.ports.provider.submit).toHaveBeenCalledOnce();
    expect(f.ports.provider.status).toHaveBeenCalledOnce();
    expect(f.ports.materializer.discard).not.toHaveBeenCalled();
  });

  it("recovers an ordinary 240-second media timeout before the customer deadline", async () => {
    const f = fixture();
    vi.mocked(f.ports.materializer.materialize).mockImplementationOnce(async () => {
      vi.setSystemTime(NOW.getTime() + 240_000);
      throw new Error("media materialization timed out");
    });
    expect((await f.run()).status).toBe("recovery_pending");
    expect(f.ports.settlement.reconcileFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: "unexpected_workflow_error",
      }),
    );
    expect(f.ports.settlement.timeout).not.toHaveBeenCalled();
    expect(f.refunds()).toBe(0);
    expect(f.task.creditsReservationStatus).toBe("reserved");
    expect(f.attempt.providerOutputs).toEqual(OUTPUTS);
    expect(f.ports.materializer.discard).not.toHaveBeenCalled();
    expect((await f.run()).status).toBe("succeeded");
    expect(f.ports.provider.submit).toHaveBeenCalledOnce();
  });

  it("retains already-materialized artifacts when the customer deadline wins", async () => {
    const f = fixture();
    const materialize = f.ports.materializer.materialize;
    f.ports.materializer.materialize = async (input) => {
      vi.setSystemTime(NOW.getTime() + 300_000);
      return materialize(input);
    };
    expect(await f.run()).toMatchObject({
      status: "failed",
      errorCode: "generation_delivery_timeout",
    });
    expect(f.ports.settlement.succeed).not.toHaveBeenCalled();
    expect(f.ports.materializer.discard).not.toHaveBeenCalled();
  });

  it.each(["provider_status_invalid", "provider_status_unknown", "provider_result_invalid"])(
    "reports %s once after the accepted attempt enters recovery",
    async (errorCode) => {
      const f = fixture();
      const observed = observe(f);
      vi.mocked(f.ports.provider.status).mockResolvedValue({
        kind: "failed",
        errorCode,
        errorMessage: "customer-detail",
      });
      expect(await observed.run()).toMatchObject({ status: "recovery_pending", errorCode });
      expect(observed.stage()).toBe("poll-provider");
      expect(f.ports.provider.submit).toHaveBeenCalledOnce();
      expect(f.ports.store.releaseLane).toHaveBeenCalledOnce();
    },
  );

  it.each([
    [{ kind: "blocked", verdict: "sexual" } as const, "failed", "GENERATION_OUTPUT_BLOCKED"],
    [
      { kind: "unavailable", reason: "http_503" } as const,
      "recovery_pending",
      "output_moderation_unavailable",
    ],
  ])("withholds flattened output on %j", async (verdict, status, errorCode) => {
    const f = fixture();
    f.task.requestPayload = {
      metadata: {
        exactLogo: {
          anchor: "center",
          widthFraction: 0.2,
          marginFraction: 0.04,
          logoUrl: "https://cdn.berryon.ai/assets/mark.png",
        },
      },
    };
    f.ports.materializer.reviewComposition = async () => ({ verdict, reviewedDigests: {} });
    expect(await f.run()).toMatchObject({ status, errorCode });
    expect(f.ports.outputModeration.review).toHaveBeenCalledOnce();
    expect(f.ports.materializer.materialize).not.toHaveBeenCalled();
    expect(f.ports.settlement.succeed).not.toHaveBeenCalled();
    if (status === "failed") {
      expect(f.ports.settlement.fail).toHaveBeenCalledWith(expect.objectContaining({ errorCode }));
      expect(f.ports.materializer.discard).toHaveBeenCalledWith({
        taskId: TASK_ID,
        attemptId: ATTEMPT_ID,
        indexes: [0],
      });
    } else {
      f.ports.materializer.reviewComposition = async () => ({
        verdict: { kind: "clear" },
        reviewedDigests: { 0: "f".repeat(64) },
      });
      expect(await f.run()).toMatchObject({ status: "succeeded" });
      expect(f.ports.provider.submit).toHaveBeenCalledOnce();
    }
  });

  it.each(["preview", "final"])(
    "settles a failed deliverable %s render through the normal refund path",
    async (stage) => {
      const f = fixture();
      f.task.requestPayload = {
        metadata: {
          deliverable: {
            id: TASK_ID,
            slotKey: "cover.1",
            render: {
              template: "carousel",
              revision: "1",
              width: 1080,
              height: 1350,
              text: ["approved"],
            },
          },
        },
      };
      f.ports.materializer.reviewComposition = async () => {
        if (stage === "preview") throw new Error("Approved text exceeds safe area");
        return { verdict: { kind: "clear" }, reviewedDigests: { 0: "c".repeat(64) } };
      };
      vi.mocked(f.ports.materializer.materialize).mockRejectedValue(
        new Error("Invalid export dimensions"),
      );
      expect(await f.run()).toMatchObject({
        status: "failed",
        errorCode: "deliverable_render_failed",
      });
      expect(f.ports.settlement.succeed).not.toHaveBeenCalled();
      expect(f.ports.materializer.discard).toHaveBeenCalledOnce();
    },
  );
  it("reports a fail-closed moderation outage before materialization", async () => {
    vi.stubEnv("GENERATION_OUTPUT_MODERATION_FAIL_CLOSED", "1");
    const f = fixture();
    const observed = observe(f);
    vi.mocked(f.ports.outputModeration.review).mockResolvedValue({
      kind: "unavailable",
      reason: "timeout",
    });
    expect(await observed.run()).toMatchObject({
      status: "recovery_pending",
      errorCode: "output_moderation_unavailable",
    });
    expect(observed.stage()).toBe("moderate-output");
    expect(f.ports.materializer.materialize).not.toHaveBeenCalled();
    expect(f.ports.store.releaseLane).toHaveBeenCalledOnce();
  });

  it("keeps a provider policy refusal quiet", async () => {
    const f = fixture();
    const observed = observe(f);
    vi.mocked(f.ports.provider.status).mockResolvedValue({
      kind: "failed",
      errorCode: "content_policy_violation",
      errorMessage: "customer-detail",
    });
    expect(await observed.run()).toMatchObject({
      status: "failed",
      errorCode: "content_policy_violation",
    });
    expect(observed.send).not.toHaveBeenCalled();
  });

  it("keeps concurrent terminal cancellation during attempt preparation quiet", async () => {
    const f = fixture();
    const observed = observe(f);
    vi.mocked(f.ports.store.prepareAttempt).mockImplementation(async () => {
      f.task.status = "cancelled";
      throw Object.assign(new Error("workflow_task_is_terminal"), {
        name: "GenerationRuntimeStoreError",
      });
    });
    expect(await observed.run()).toMatchObject({ status: "cancelled" });
    expect(f.ports.settlement.reconcileFailure).toHaveBeenCalledOnce();
    expect(f.ports.provider.submit).not.toHaveBeenCalled();
    expect(observed.send).not.toHaveBeenCalled();
  });

  it("does not trust malformed callback verification or misclassify it as supplier failure", async () => {
    const f = fixture();
    vi.mocked(f.ports.provider.submit).mockResolvedValueOnce({
      kind: "ambiguous",
      reason: "timeout",
    });
    await f.run();
    f.attempt.callbackRequestId = "task_unverified";
    vi.mocked(f.ports.provider.status).mockResolvedValue({
      kind: "failed",
      errorCode: "provider_status_invalid",
      errorMessage: "invalid response",
    });
    const observed = observe(f);
    expect((await observed.run()).status).toBe("recovery_pending");
    expect(observed.stage()).toBe("reconciliation");
    expect(f.attempt.providerRequestId).toBeNull();
    expect(f.ports.store.recordSubmissionAccepted).not.toHaveBeenCalled();
    expect(f.ports.settlement.fail).not.toHaveBeenCalled();
  });

  it("does not replace successful settlement if lane cleanup fails", async () => {
    const f = fixture();
    vi.mocked(f.ports.store.releaseLane).mockRejectedValue(new Error("database unavailable"));
    expect((await f.run()).status).toBe("succeeded");
    expect(f.ports.settlement.reconcileFailure).not.toHaveBeenCalled();
  });
});
