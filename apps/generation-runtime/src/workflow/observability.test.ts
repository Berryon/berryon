import { describe, expect, it, vi } from "vitest";
import { createObservedWorkflowStep, observeWorkflowRun } from "./observability";
import type { WorkflowStepRunner } from "./run";

function logger() {
  return {
    log: vi.fn(),
    error: vi.fn(),
  };
}

function parseLog(call: unknown[] | undefined) {
  return JSON.parse(String(call?.[0])) as Record<string, unknown>;
}

describe("Workflow observability", () => {
  it("records successful step duration without task payloads", async () => {
    const output = logger();
    const step: WorkflowStepRunner = {
      do: async (_name, _policy, callback) => callback(),
      sleep: vi.fn(),
    };
    const times = [100, 145];
    const observed = createObservedWorkflowStep(step, {
      taskId: "task-1",
      instanceId: "workflow-1",
      logger: output,
      clock: () => times.shift() ?? 145,
    });

    await expect(observed.do("10-materialize", {}, async () => "artifact")).resolves.toBe(
      "artifact",
    );
    expect(parseLog(output.log.mock.calls[0])).toEqual({
      event: "generation_workflow_step_completed",
      taskId: "task-1",
      workflowInstanceId: "workflow-1",
      stepName: "10-materialize",
      durationMs: 45,
    });
  });

  it("records only an error class when a step fails", async () => {
    const output = logger();
    const step: WorkflowStepRunner = {
      do: async (_name, _policy, callback) => callback(),
      sleep: vi.fn(),
    };
    const observed = createObservedWorkflowStep(step, {
      taskId: "task-1",
      instanceId: "workflow-1",
      logger: output,
      clock: () => 100,
    });

    await expect(
      observed.do("04-submit-provider", {}, async () => {
        throw new TypeError("secret provider response");
      }),
    ).rejects.toThrow("secret provider response");
    expect(parseLog(output.error.mock.calls[0])).toEqual({
      event: "generation_workflow_step_failed",
      taskId: "task-1",
      workflowInstanceId: "workflow-1",
      stepName: "04-submit-provider",
      durationMs: 0,
      errorName: "TypeError",
    });
    expect(output.error.mock.calls[0]?.[0]).not.toContain("secret provider response");
  });

  it("records durable sleep scheduling before delegating to Workflow", async () => {
    const output = logger();
    const sleep = vi.fn(async () => undefined);
    const observed = createObservedWorkflowStep(
      { do: async (_name, _policy, callback) => callback(), sleep },
      {
        taskId: "task-1",
        instanceId: "workflow-1",
        logger: output,
      },
    );

    await observed.sleep("07-wait-provider-0001", 5_000);
    expect(sleep).toHaveBeenCalledWith("07-wait-provider-0001", 5_000);
    expect(parseLog(output.log.mock.calls[0])).toMatchObject({
      event: "generation_workflow_sleep_scheduled",
      duration: "5000",
    });
  });

  it("records overall completion and sanitized failure", async () => {
    const successLogger = logger();
    const times = [10, 30];
    await expect(
      observeWorkflowRun(
        {
          taskId: "task-1",
          instanceId: "workflow-1",
          logger: successLogger,
          clock: () => times.shift() ?? 30,
        },
        async () => ({ status: "succeeded" }),
      ),
    ).resolves.toEqual({ status: "succeeded" });
    expect(parseLog(successLogger.log.mock.calls[1])).toMatchObject({
      event: "generation_workflow_completed",
      outcome: "succeeded",
      durationMs: 20,
    });

    const failureLogger = logger();
    await expect(
      observeWorkflowRun(
        {
          taskId: "task-2",
          instanceId: "workflow-2",
          logger: failureLogger,
          clock: () => 50,
        },
        async () => {
          throw new Error("private prompt");
        },
      ),
    ).rejects.toThrow("private prompt");
    expect(parseLog(failureLogger.error.mock.calls[0])).toMatchObject({
      event: "generation_workflow_failed",
      errorName: "Error",
    });
    expect(failureLogger.error.mock.calls[0]?.[0]).not.toContain("private prompt");
  });
});
