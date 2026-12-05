import { expect, it, vi } from "vitest";
import type {
  GenerationWorkflowPorts,
  PreparedAttempt,
  WorkflowFailure,
  WorkflowTaskRecord,
} from "./contracts";
import { parseGenerationWorkflowParams } from "./payload";
import { runGenerationWorkflow } from "./run";

const taskId = "00000000-0000-4000-8000-000000000201";
const task: WorkflowTaskRecord = {
  taskId,
  status: "queued",
  provider: "apimart",
  providerModel: "seedream-5-pro",
  requestPayload: { operation: "decompose", payload: {} },
  stateVersion: 0,
  cancellationRequestedAt: null,
};

const attempt: PreparedAttempt = {
  attemptId: "00000000-0000-4000-8000-000000000202",
  attemptNumber: 1,
  submissionKey: "submission-key",
  providerEndpoint: "v1/images/generations",
  inputFingerprint: "a".repeat(64),
  providerRequestId: null,
  providerDeadlineAt: "2099-01-01T00:00:00.000Z",
  pollCount: 0,
};

it.each([
  ["prepare", "generation_attempt_preparation_failed"],
  ["lane", "generation_lane_admission_failed"],
  ["start", "generation_start_failed"],
] as const)(
  "routes an unhandled %s failure through the single recovery boundary",
  async (failureStage, expectedCode) => {
    const reconcileFailure = vi.fn(async ({ beforeSubmission }: WorkflowFailure) => ({
      taskId,
      status: "failed" as const,
      errorCode: beforeSubmission?.errorCode,
    }));
    const error = new Error("invalid_generation_input");
    error.name = "GenerationRuntimeStoreError";
    const ports = {
      store: {
        loadTask: async () => task,
        getLatestAttempt: async () => null,
        prepareAttempt: async () => {
          if (failureStage === "prepare") throw error;
          return attempt;
        },
        acquireLane: async () => {
          if (failureStage === "lane") throw error;
          return { kind: "acquired", lease: { leaseToken: "lease" } };
        },
        releaseLane: async () => undefined,
        markRunning: async () => {
          throw error;
        },
      },
      settlement: { reconcileFailure },
    } as unknown as GenerationWorkflowPorts;
    const step = {
      do: async <T>(_name: string, _options: object, callback: () => Promise<T>) => callback(),
      sleep: async () => undefined,
    };

    await expect(
      runGenerationWorkflow(
        { taskId, schemaVersion: 1 },
        taskId,
        step,
        ports,
        parseGenerationWorkflowParams,
      ),
    ).resolves.toMatchObject({
      status: "failed",
      errorCode: expectedCode,
    });
    expect(reconcileFailure).toHaveBeenCalledOnce();
  },
);

it.each(["failed", "cancelled", "succeeded"] as const)(
  "does not submit when %s settlement wins the race to markRunning",
  async (status) => {
    const submit = vi.fn();
    const releaseLane = vi.fn();
    const ports = {
      store: {
        loadTask: async () => task,
        getLatestAttempt: async () => null,
        prepareAttempt: async () => attempt,
        acquireLane: async () => ({ kind: "acquired", lease: { leaseToken: "lease" } }),
        markRunning: async () => ({ ...task, status }),
        releaseLane,
      },
      provider: { submit },
    } as unknown as GenerationWorkflowPorts;
    const step = {
      do: async <T>(_name: string, _options: object, callback: () => Promise<T>) => callback(),
      sleep: async () => undefined,
    };
    await expect(
      runGenerationWorkflow(
        { taskId, schemaVersion: 1 },
        taskId,
        step,
        ports,
        parseGenerationWorkflowParams,
      ),
    ).resolves.toEqual({ taskId, status });
    expect(submit).not.toHaveBeenCalled();
    expect(releaseLane).toHaveBeenCalledOnce();
  },
);
