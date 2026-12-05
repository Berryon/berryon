import type { ProviderLookupResult, ProviderSubmissionObservation } from "@repo/generation-core";
import { describe, expect, it, vi } from "vitest";
import {
  OUTPUT_BLOCKED_ERROR_CODE,
  type OutputModerationResult,
} from "../adapters/moderation/output-moderation";
import type {
  GenerationWorkflowPorts,
  LaneDecision,
  LaneLease,
  MaterializedArtifact,
  PreparedAttempt,
  ProviderOutput,
  ProviderStatusObservation,
  WorkflowOutcome,
  WorkflowTaskRecord,
} from "./contracts";
import { PRE_SUBMISSION_FAILURE_MESSAGES } from "./contracts";
import { WORKFLOW_STEP_NAMES } from "./decisions";
import { parseGenerationWorkflowParams } from "./payload";
import { runGenerationWorkflow, type WorkflowStepRunner } from "./run";

const TASK_ID = "00000000-0000-4000-8000-000000000101";
const ATTEMPT_ID = "00000000-0000-4000-8000-000000000102";
type StepCall =
  | { kind: "do"; name: string; cached: boolean }
  | { kind: "sleep"; name: string; duration: string | number };
class DeterministicStepHarness implements WorkflowStepRunner {
  readonly calls: StepCall[] = [];
  private readonly outputs = new Map<string, unknown>();
  async do<T>(name: string, _options: object, callback: () => Promise<T>): Promise<T> {
    if (this.outputs.has(name)) {
      this.calls.push({ kind: "do", name, cached: true });
      return this.outputs.get(name) as T;
    }
    const output = await callback();
    this.outputs.set(name, output);
    this.calls.push({ kind: "do", name, cached: false });
    return output;
  }
  async sleep(name: string, duration: string | number): Promise<void> {
    this.calls.push({ kind: "sleep", name, duration });
  }
  async replay<T>(run: () => Promise<T>): Promise<T> {
    return run();
  }
  doCalls(name: string): StepCall[] {
    return this.calls.filter((call) => call.kind === "do" && call.name === name);
  }
  sleepCalls(): Extract<StepCall, { kind: "sleep" }>[] {
    return this.calls.filter(
      (call): call is Extract<StepCall, { kind: "sleep" }> => call.kind === "sleep",
    );
  }
}
type PortOptions = {
  lane?: readonly ("acquired" | "wait" | "cancelled")[];
  providerSubmission?: ProviderSubmissionObservation;
  providerValidationThrows?: boolean;
  providerSubmitThrows?: boolean;
  providerLookup?: ProviderLookupResult;
  providerStatuses?: ProviderStatusObservation[];
  supportsIdempotencyKey?: boolean;
  cancelAtPoll?: number;
  deadlineExceededAtPoll?: number;
  laneLostAtPoll?: number;
  failSettlementAfterCommit?: boolean;
  cancelDuringSettlement?: boolean;
  materializationThrows?: boolean;
  outputModeration?: OutputModerationResult;
};
class InMemoryWorkflowPorts {
  readonly submitCalls: number[] = [];
  readonly lookupCalls: number[] = [];
  readonly statusCalls: number[] = [];
  readonly cancelCalls: number[] = [];
  readonly materializeCalls: number[] = [];
  readonly discardCalls: number[][] = [];
  readonly moderationCalls: number[] = [];
  readonly settlementCalls = { success: 0, failure: 0, cancel: 0 };
  readonly businessEffects = { success: 0, failure: 0, cancel: 0 };
  readonly laneCalls: LaneDecision[] = [];
  readonly task: WorkflowTaskRecord;
  readonly ports: GenerationWorkflowPorts;
  private readonly options: PortOptions;
  private attempt: PreparedAttempt;
  private lease: LaneLease | null = null;
  private laneIndex = 0;
  private statusIndex = 0;
  private settlementFailurePending: boolean;
  constructor(options: PortOptions = {}) {
    this.options = options;
    this.settlementFailurePending = options.failSettlementAfterCommit ?? false;
    this.task = {
      taskId: TASK_ID,
      status: "queued",
      provider: "fal",
      providerModel: "nano-banana-2",
      requestPayload: { prompt: "a deterministic test image" },
      stateVersion: 0,
      cancellationRequestedAt: null,
    };
    this.attempt = {
      attemptId: ATTEMPT_ID,
      attemptNumber: 1,
      submissionKey: `submission:${TASK_ID}:${ATTEMPT_ID}`,
      providerEndpoint: "fal-ai/nano-banana-2",
      inputFingerprint: "a".repeat(64),
      providerRequestId: null,
      providerDeadlineAt: "2099-01-01T00:00:00.000Z",
      pollCount: 0,
    };
    const store: GenerationWorkflowPorts["store"] = {
      loadTask: async () => ({ ...this.task }),
      getLatestAttempt: async () => ({ ...this.attempt }),
      prepareAttempt: async () => ({ ...this.attempt }),
      recordProviderOutputs: async (_task, _attempt, outputs) => {
        this.attempt.providerOutputs = outputs;
      },
      markPhase: async (_taskId, _attemptId, phase) => {
        this.task.executionPhase = phase;
      },
      deferRecovery: async () => undefined,
      acquireLane: async (_task, attempt) => {
        const choice = this.options.lane?.[this.laneIndex] ?? "acquired";
        this.laneIndex += 1;
        const decision: LaneDecision =
          choice === "wait"
            ? { kind: "wait", backoffMs: 250 }
            : choice === "cancelled"
              ? { kind: "cancelled" }
              : {
                  kind: this.lease ? "renewed" : "acquired",
                  lease: this.getLease(attempt),
                };
        this.laneCalls.push(decision);
        return decision;
      },
      markRunning: async (task) => {
        this.attempt.status = "submitting";
        this.attempt.startedAt = new Date().toISOString();
        if (this.task.status !== "running") {
          this.task.status = "running";
          this.task.stateVersion += 1;
        }
        return { ...task, status: "running", stateVersion: this.task.stateVersion };
      },
      recordSubmissionAccepted: async (_task, attempt, providerRequestId) => {
        this.attempt = {
          ...this.attempt,
          ...attempt,
          providerRequestId,
          status: "waiting_provider",
        };
        return { ...this.attempt };
      },
      markSubmissionUnknown: async () => {
        this.attempt.status = "submission_unknown";
      },
      preparePoll: async (task, attempt, lease, pollNumber) => {
        if (this.options.deadlineExceededAtPoll === pollNumber) {
          return { kind: "deadline_exceeded", task: { ...task }, attempt: { ...attempt } };
        }
        if (this.options.cancelAtPoll === pollNumber) {
          return { kind: "cancelled", task: { ...task }, attempt: { ...attempt } };
        }
        if (this.options.laneLostAtPoll === pollNumber) {
          throw new Error("lane_lease_lost");
        }
        this.attempt = { ...attempt, pollCount: pollNumber + 1 };
        return {
          kind: "continue",
          task: { ...task },
          attempt: { ...this.attempt },
          lease: { ...lease },
        };
      },
      releaseLane: async (lease) => {
        if (this.lease?.leaseToken === lease.leaseToken) this.lease = null;
      },
    };

    const provider: GenerationWorkflowPorts["provider"] = {
      supportsIdempotencyKey: options.supportsIdempotencyKey ?? true,
      validateSubmission: async () => {
        if (options.providerValidationThrows) throw new Error("FAL_KEY is required");
      },
      submit: async () => {
        this.submitCalls.push(this.submitCalls.length + 1);
        if (options.providerSubmitThrows) throw new Error("fal transport failed");
        return (
          options.providerSubmission ?? {
            kind: "accepted",
            providerRequestId: "provider-request-1",
          }
        );
      },
      lookup: async () => {
        this.lookupCalls.push(this.lookupCalls.length + 1);
        return options.providerLookup ?? { kind: "unsupported" };
      },
      status: async () => {
        this.statusCalls.push(this.statusCalls.length + 1);
        const statuses = options.providerStatuses ?? [
          { kind: "succeeded", outputs: this.outputs() },
        ];
        const status = statuses[Math.min(this.statusIndex, statuses.length - 1)];
        this.statusIndex += 1;
        return status;
      },
      cancel: async () => {
        this.cancelCalls.push(this.cancelCalls.length + 1);
        return "cancelled";
      },
    };

    const materializer: GenerationWorkflowPorts["materializer"] = {
      materialize: async () => {
        this.materializeCalls.push(this.materializeCalls.length + 1);
        if (this.options.materializationThrows) throw new Error("materialization failed");
        return this.artifacts();
      },
      discard: async ({ indexes }) => {
        this.discardCalls.push([...indexes]);
      },
    };

    const settlement: GenerationWorkflowPorts["settlement"] = {
      timeout: async () => {
        this.task.status = "failed";
        this.task.errorCode = "generation_delivery_timeout";
        this.task.creditsReservationStatus = "refunded";
        return { taskId: TASK_ID, status: "failed", errorCode: "generation_delivery_timeout" };
      },
      reconcileFailure: async (input) => {
        this.settlementCalls.failure += 1;
        this.lease = null;
        if (
          this.task.status === "succeeded" ||
          this.task.status === "failed" ||
          this.task.status === "cancelled"
        ) {
          return { taskId: TASK_ID, status: this.task.status };
        }
        if (input.beforeSubmission) {
          const context = { task: this.task, attempt: this.attempt };
          if (this.task.cancellationRequestedAt) return settlement.cancel(context);
          return settlement.fail({
            ...context,
            errorCode: input.beforeSubmission.errorCode,
            errorMessage: PRE_SUBMISSION_FAILURE_MESSAGES[input.beforeSubmission.errorCode],
          });
        }
        this.attempt.recoveryPending = true;
        return { taskId: TASK_ID, status: "recovery_pending", errorCode: input.errorCode };
      },
      succeed: async (input) => {
        this.settlementCalls.success += 1;
        if (this.options.cancelDuringSettlement) {
          if (this.task.status !== "cancelled") {
            this.task.status = "cancelled";
            this.task.stateVersion += 1;
            this.businessEffects.cancel += 1;
          }
          return this.outcome(input.attempt, "cancelled");
        }
        if (this.task.status !== "succeeded") {
          this.task.status = "succeeded";
          this.task.stateVersion += 1;
          this.businessEffects.success += 1;
        }
        if (this.settlementFailurePending) {
          this.settlementFailurePending = false;
          throw new Error("transient settlement acknowledgement failure");
        }
        return this.outcome(input.attempt, "succeeded");
      },
      fail: async (input) => {
        this.settlementCalls.failure += 1;
        // A committed success or cancellation is immutable.
        if (this.task.status === "succeeded" || this.task.status === "cancelled") {
          return this.outcome(input.attempt, this.task.status);
        }
        if (this.task.status !== "failed") {
          this.task.status = "failed";
          this.task.stateVersion += 1;
          this.businessEffects.failure += 1;
          this.task.creditsReservationStatus = "refunded";
        }
        return this.outcome(input.attempt, "failed", input.errorCode);
      },
      cancel: async (input) => {
        this.settlementCalls.cancel += 1;
        if (this.task.status !== "cancelled") {
          this.task.status = "cancelled";
          this.task.stateVersion += 1;
          this.businessEffects.cancel += 1;
        }
        return this.outcome(input.attempt, "cancelled");
      },
    };

    // Tests must never reach the moderation API: the port is required, so it is always injected.
    this.ports = {
      store,
      provider,
      materializer,
      outputModeration: {
        review: async () => {
          this.moderationCalls.push(this.moderationCalls.length + 1);
          return this.options.outputModeration ?? ({ kind: "clear" } as const);
        },
      },
      settlement,
    };
  }

  private getLease(attempt: PreparedAttempt): LaneLease {
    this.lease ??= {
      laneKey: "fal:nano-banana-2",
      attemptId: attempt.attemptId,
      leaseToken: "lease-1",
      expiresAtMs: 9_999_999_999_999,
    };
    return { ...this.lease };
  }

  private outputs(): readonly ProviderOutput[] {
    return [{ sourceUrl: "https://example.invalid/image.png", mediaType: "image", index: 0 }];
  }

  private artifacts(): readonly MaterializedArtifact[] {
    return [
      {
        r2Key: `generation-results/${TASK_ID}/${ATTEMPT_ID}/0`,
        mediaType: "image",
        fileSize: 4,
        mimeType: "image/png",
        width: 1,
        height: 1,
      },
    ];
  }

  private outcome(
    attempt: PreparedAttempt,
    status: WorkflowOutcome["status"],
    errorCode?: string,
  ): WorkflowOutcome {
    return {
      taskId: TASK_ID,
      attemptId: attempt.attemptId,
      status,
      ...(errorCode ? { errorCode } : {}),
    };
  }
}
async function runWorkflow(
  harness: DeterministicStepHarness,
  ports: InMemoryWorkflowPorts,
): Promise<WorkflowOutcome> {
  return runGenerationWorkflow(
    { taskId: TASK_ID, schemaVersion: 1 },
    TASK_ID,
    harness,
    ports.ports,
    parseGenerationWorkflowParams,
  );
}

describe("Layer C workflow golden scenarios", () => {
  it("completes a normal image successfully", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts();

    await expect(runWorkflow(harness, ports)).resolves.toMatchObject({
      taskId: TASK_ID,
      attemptId: ATTEMPT_ID,
      status: "succeeded",
    });
    expect(ports.submitCalls).toHaveLength(1);
    expect(ports.statusCalls).toHaveLength(1);
    expect(ports.materializeCalls).toHaveLength(1);
    expect(ports.businessEffects).toEqual({ success: 1, failure: 0, cancel: 0 });
    expect(harness.sleepCalls()).toEqual([]);
  });

  it("records transient pending polls and then succeeds without real sleep", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts({
      providerStatuses: [
        { kind: "pending" },
        { kind: "pending" },
        {
          kind: "succeeded",
          outputs: [
            { sourceUrl: "https://example.invalid/image.png", mediaType: "image", index: 0 },
          ],
        },
      ],
    });

    await expect(runWorkflow(harness, ports)).resolves.toMatchObject({ status: "succeeded" });
    expect(ports.statusCalls).toHaveLength(3);
    expect(harness.sleepCalls().map((call) => call.duration)).toEqual([5000, 5000]);
    expect(ports.businessEffects.success).toBe(1);
  });

  it.each([
    [
      "late provider failure",
      {
        providerStatuses: [
          { kind: "failed", errorCode: "provider_failed", errorMessage: "timed out" },
        ],
      },
      "provider_failed",
      1,
    ],
    [
      "explicit retryable rejection",
      {
        supportsIdempotencyKey: false,
        providerSubmission: { kind: "rejected", retryable: true },
      },
      "provider_rejected",
      0,
    ],
    [
      "content policy rejection",
      {
        providerSubmission: {
          kind: "rejected",
          retryable: false,
          errorCode: "PROVIDER_CONTENT_POLICY",
          errorMessage: "errors.provider.contentPolicy",
        },
      },
      "PROVIDER_CONTENT_POLICY",
      0,
    ],
  ] satisfies [string, PortOptions, string, number][])(
    "settles %s once without materializing output",
    async (_label, options, errorCode, statusCalls) => {
      const ports = new InMemoryWorkflowPorts(options);

      await expect(runWorkflow(new DeterministicStepHarness(), ports)).resolves.toMatchObject({
        status: "failed",
        errorCode,
      });
      expect(ports.submitCalls).toHaveLength(1);
      expect(ports.statusCalls).toHaveLength(statusCalls);
      expect(ports.materializeCalls).toHaveLength(0);
      expect(ports.businessEffects).toEqual({ success: 0, failure: 1, cancel: 0 });
    },
  );

  it.each([
    [400, false],
    [429, true],
  ])(
    "retains HTTP %i rejection details through single-attempt failure settlement",
    async (status, retryable) => {
      const errorMessage = `APIMart rejected submission (HTTP ${status})`;
      const ports = new InMemoryWorkflowPorts({
        supportsIdempotencyKey: false,
        providerSubmission: {
          kind: "rejected",
          retryable,
          errorCode: "provider_rejected",
          errorMessage,
        },
      });
      const fail = vi.spyOn(ports.ports.settlement, "fail");
      await expect(runWorkflow(new DeterministicStepHarness(), ports)).resolves.toMatchObject({
        status: "failed",
        errorCode: "provider_rejected",
      });
      expect(fail).toHaveBeenCalledWith(expect.objectContaining({ errorMessage }));
      expect(ports.submitCalls).toHaveLength(1);
      expect(ports.statusCalls).toHaveLength(0);
      expect(ports.businessEffects.failure).toBe(1);
    },
  );

  it("turns a non-idempotent ambiguous submit into submission_unknown and never resubmits", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts({
      supportsIdempotencyKey: false,
      providerSubmitThrows: true,
      providerLookup: { kind: "unsupported" },
    });

    await expect(runWorkflow(harness, ports)).resolves.toEqual({
      taskId: TASK_ID,
      attemptId: ATTEMPT_ID,
      status: "submission_unknown",
    });
    expect(ports.submitCalls).toHaveLength(1);
    expect(ports.lookupCalls).toHaveLength(1);
    expect(ports.statusCalls).toHaveLength(0);
    expect(ports.businessEffects).toEqual({ success: 0, failure: 0, cancel: 0 });
  });

  it("also reconciles an ambiguous idempotent submission without resubmitting or refunding", async () => {
    const ports = new InMemoryWorkflowPorts({
      supportsIdempotencyKey: true,
      providerSubmitThrows: true,
    });

    await expect(runWorkflow(new DeterministicStepHarness(), ports)).resolves.toMatchObject({
      status: "submission_unknown",
    });
    expect(ports.submitCalls).toHaveLength(1);
    expect(ports.settlementCalls.failure).toBe(0);
    expect(ports.businessEffects.failure).toBe(0);
  });

  it("settles local submission validation failures without calling the provider", async () => {
    const ports = new InMemoryWorkflowPorts({ providerValidationThrows: true });

    await expect(runWorkflow(new DeterministicStepHarness(), ports)).resolves.toMatchObject({
      status: "failed",
      errorCode: "provider_submission_invalid",
    });
    expect(ports.submitCalls).toHaveLength(0);
    expect(ports.settlementCalls.failure).toBe(1);
    expect(ports.businessEffects.failure).toBe(1);
  });

  it("defers recovery when the lease is lost during polling", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts({
      laneLostAtPoll: 0,
      providerStatuses: [{ kind: "pending" }],
    });

    await expect(runWorkflow(harness, ports)).resolves.toMatchObject({
      status: "recovery_pending",
      errorCode: "lane_lease_lost",
    });
    expect(ports.settlementCalls.failure).toBe(1);
    expect(ports.businessEffects).toEqual({ success: 0, failure: 0, cancel: 0 });
    expect(harness.doCalls(WORKFLOW_STEP_NAMES.reconcileFailure)).toHaveLength(1);
  });

  it.each([
    { label: "waiting for lane", options: { lane: ["wait", "cancelled"] as const }, submits: 0 },
    {
      label: "polling provider",
      options: { cancelAtPoll: 1, providerStatuses: [{ kind: "pending" as const }] },
      submits: 1,
    },
  ])("settles cancellation while $label", async ({ options, submits }) => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts(options);

    await expect(runWorkflow(harness, ports)).resolves.toMatchObject({ status: "cancelled" });
    expect(ports.submitCalls).toHaveLength(submits);
    expect(ports.cancelCalls).toHaveLength(submits > 0 ? 1 : 0);
    expect(ports.settlementCalls.cancel).toBe(1);
    expect(ports.businessEffects).toEqual({ success: 0, failure: 0, cancel: 1 });
  });

  it("replays a failed settlement acknowledgement while preserving one business effect", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts({ failSettlementAfterCommit: true });

    await expect(runWorkflow(harness, ports)).resolves.toMatchObject({ status: "succeeded" });
    expect(ports.materializeCalls).toHaveLength(1);
    expect(ports.settlementCalls.success).toBe(1);
    expect(ports.settlementCalls.failure).toBe(1);
    expect(ports.businessEffects).toEqual({ success: 1, failure: 0, cancel: 0 });
    expect(ports.discardCalls).toHaveLength(0);
    await expect(harness.replay(() => runWorkflow(harness, ports))).resolves.toMatchObject({
      status: "succeeded",
    });
    expect(ports.materializeCalls).toHaveLength(1);
    expect(ports.settlementCalls.success).toBe(2);
    expect(ports.businessEffects.success).toBe(1);
    expect(harness.doCalls("09-materialize-output")).toHaveLength(2);
    expect(harness.doCalls("09-materialize-output").every((call) => call.kind === "do")).toBe(true);
  });

  it("discards materialized artifacts when cancellation wins the success settlement", async () => {
    const ports = new InMemoryWorkflowPorts({ cancelDuringSettlement: true });

    await expect(runWorkflow(new DeterministicStepHarness(), ports)).resolves.toMatchObject({
      status: "cancelled",
    });
    expect(ports.materializeCalls).toHaveLength(1);
    expect(ports.discardCalls).toEqual([[0]]);
    expect(ports.businessEffects).toEqual({ success: 0, failure: 0, cancel: 1 });
  });

  it("retains deterministic outputs for recovery after a materialization failure", async () => {
    const ports = new InMemoryWorkflowPorts({ materializationThrows: true });

    await expect(runWorkflow(new DeterministicStepHarness(), ports)).resolves.toMatchObject({
      status: "recovery_pending",
    });
    expect(ports.settlementCalls.failure).toBe(1);
    expect(ports.discardCalls).toEqual([]);
  });

  it("replays every completed step without repeating provider, materializer, or settlement effects", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts({ lane: ["wait", "wait", "acquired"] });
    const acquireLane = vi.spyOn(ports.ports.store, "acquireLane");
    const first = await runWorkflow(harness, ports);
    const beforeReplay = {
      submit: ports.submitCalls.length,
      status: ports.statusCalls.length,
      materialize: ports.materializeCalls.length,
      settle: ports.settlementCalls.success,
      effects: ports.businessEffects.success,
    };
    const replayed = await harness.replay(() => runWorkflow(harness, ports));
    expect(replayed).toEqual(first);
    expect(
      acquireLane.mock.calls.map(([, attempt, waitNumber]) => [attempt.pollCount, waitNumber]),
    ).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
    ]);
    expect({
      submit: ports.submitCalls.length,
      status: ports.statusCalls.length,
      materialize: ports.materializeCalls.length,
      settle: ports.settlementCalls.success,
      effects: ports.businessEffects.success,
    }).toEqual(beforeReplay);
    expect(
      harness.calls.filter((call) => call.kind === "do" && call.cached).length,
    ).toBeGreaterThan(0);
  });
});

it("submits original ordinary references without input conversion, including persisted media-v1", async () => {
  const fixture = new InMemoryWorkflowPorts();
  const references = ["https://img.berryon.ai/source.jpg", "https://img.berryon.ai/source.webp"];
  fixture.task.provider = "apimart";
  fixture.task.requestPayload = {
    operation: "generate",
    inputPreparation: "media-v1",
    payload: { referenceImages: references },
  };
  fixture.ports.inputPreparer = {
    prepare: async () => {
      throw new Error("Unexpected conversion");
    },
  };
  const submit = fixture.ports.provider.submit;
  fixture.ports.provider.submit = async (input) => {
    expect(input.task.requestPayload).toMatchObject({ payload: { referenceImages: references } });
    return submit(input);
  };
  const step = new DeterministicStepHarness();
  const result = await runWorkflow(step, fixture);
  expect(result.status).toBe("succeeded");
  expect(fixture.submitCalls).toHaveLength(1);
  expect(step.doCalls("02-prepare-media-inputs")).toHaveLength(0);
});

it("refunds exhausted input preparation before lane admission or provider submission", async () => {
  const fixture = new InMemoryWorkflowPorts();
  fixture.task.requestPayload = { inputPreparation: "media-v1" };
  fixture.ports.inputPreparer = {
    prepare: async () => {
      throw new Error("source host is not allowlisted: private.example");
    },
  };
  const step = new DeterministicStepHarness();
  const result = await runWorkflow(step, fixture);
  expect(result).toMatchObject({
    status: "failed",
    errorCode: "generation_input_preparation_failed",
  });
  expect(fixture.businessEffects.failure).toBe(1);
  expect(fixture.task.creditsReservationStatus).toBe("refunded");
  expect(fixture.laneCalls).toHaveLength(0);
  expect(fixture.submitCalls).toHaveLength(0);
});
it("prepares task media once across replay, before marking provider submission", async () => {
  const fixture = new InMemoryWorkflowPorts();
  fixture.task.requestPayload = { inputPreparation: "media-v1" };
  let conversions = 0;
  fixture.ports.inputPreparer = {
    prepare: async (task) => {
      conversions++;
      return { ...task, requestPayload: { imageUrl: "https://img.berryon.ai/prepared.png" } };
    },
  };
  const step = new DeterministicStepHarness();
  const run = () => runWorkflow(step, fixture);
  await run();
  await run();
  expect(conversions).toBe(1);
  const names = step.calls.map((call) => call.name);
  expect(names.indexOf("02-prepare-media-inputs")).toBeLessThan(
    names.indexOf(WORKFLOW_STEP_NAMES.markRunning),
  );
  expect(fixture.submitCalls).toHaveLength(1);
});

it("cancellation during failed media preparation settles as cancelled without a supplier call", async () => {
  const fixture = new InMemoryWorkflowPorts();
  fixture.task.requestPayload = { inputPreparation: "media-v1" };
  fixture.ports.inputPreparer = {
    prepare: async () => {
      fixture.task.cancellationRequestedAt = new Date().toISOString();
      throw new Error("conversion interrupted");
    },
  };
  const result = await runWorkflow(new DeterministicStepHarness(), fixture);
  expect(result.status).toBe("cancelled");
  expect(fixture.submitCalls).toHaveLength(0);
  expect(fixture.businessEffects.cancel).toBe(1);
});

describe("output moderation gate", () => {
  it("fails the task and never materializes a blocked result", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts({
      outputModeration: { kind: "blocked", verdict: "sexual" },
    });

    const result = await runWorkflow(harness, ports);

    expect(result).toMatchObject({ status: "failed", errorCode: OUTPUT_BLOCKED_ERROR_CODE });
    // Nothing was downloaded or stored, so there is no asset to withhold or clean up later.
    expect(ports.materializeCalls).toHaveLength(0);
    expect(ports.settlementCalls.success).toBe(0);
    expect(ports.businessEffects).toEqual({ success: 0, failure: 1, cancel: 0 });
    expect(harness.doCalls(WORKFLOW_STEP_NAMES.moderateOutput)).toHaveLength(1);
  });

  it("keeps a blocked outcome single-effect when the workflow replays", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts({
      outputModeration: { kind: "blocked", verdict: "sexual" },
    });

    await runWorkflow(harness, ports);
    await expect(harness.replay(() => runWorkflow(harness, ports))).resolves.toMatchObject({
      status: "failed",
    });

    expect(ports.moderationCalls).toHaveLength(1);
    expect(ports.businessEffects.failure).toBe(1);
    expect(ports.materializeCalls).toHaveLength(0);
  });

  it("materializes normally when moderation reports clear", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts();

    await expect(runWorkflow(harness, ports)).resolves.toMatchObject({ status: "succeeded" });

    expect(ports.moderationCalls).toHaveLength(1);
    expect(ports.materializeCalls).toHaveLength(1);
  });

  it("continues when moderation is unavailable and fail-closed is off", async () => {
    const harness = new DeterministicStepHarness();
    const ports = new InMemoryWorkflowPorts({
      outputModeration: { kind: "unavailable", reason: "http_503" },
    });

    await expect(runWorkflow(harness, ports)).resolves.toMatchObject({ status: "succeeded" });
    expect(ports.materializeCalls).toHaveLength(1);
  });

  it("defers unchecked output when moderation is unavailable and fail-closed is on", async () => {
    process.env.GENERATION_OUTPUT_MODERATION_FAIL_CLOSED = "1";
    try {
      const harness = new DeterministicStepHarness();
      const ports = new InMemoryWorkflowPorts({
        outputModeration: { kind: "unavailable", reason: "http_503" },
      });

      const result = await runWorkflow(harness, ports);

      expect(result).toMatchObject({
        status: "recovery_pending",
        errorCode: "output_moderation_unavailable",
      });
      expect(ports.materializeCalls).toHaveLength(0);
      expect(ports.businessEffects.failure).toBe(0);
    } finally {
      delete process.env.GENERATION_OUTPUT_MODERATION_FAIL_CLOSED;
    }
  });
});
