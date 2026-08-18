import { describe, expect, it } from "vitest";
import { canTransition, transitionTask } from "./transition";
import type { GenerationTaskSnapshot } from "./types";

const queuedTask: GenerationTaskSnapshot = {
  status: "queued",
  stateVersion: 4,
  cancellationRequestedAt: null,
};

describe("generation task transitions", () => {
  it("allows only the documented forward transitions", () => {
    expect(canTransition("awaiting_submission", "queued")).toBe(true);
    expect(canTransition("queued", "running")).toBe(true);
    expect(canTransition("running", "succeeded")).toBe(true);
    expect(canTransition("running", "failed")).toBe(true);
    expect(canTransition("running", "cancelled")).toBe(true);
    expect(canTransition("succeeded", "running")).toBe(false);
    expect(canTransition("queued", "succeeded")).toBe(false);
  });

  it("increments the state version and does not mutate the input snapshot", () => {
    const decision = transitionTask(queuedTask, "running");

    expect(decision).toEqual({
      kind: "applied",
      task: {
        status: "running",
        stateVersion: 5,
        cancellationRequestedAt: null,
      },
    });
    expect(queuedTask.status).toBe("queued");
  });

  it("rejects stale writes before evaluating the requested transition", () => {
    expect(transitionTask(queuedTask, "running", 3)).toEqual({
      kind: "rejected",
      reason: "stale_state_version",
      task: queuedTask,
    });
  });

  it("makes terminal state immutable, including terminal-to-same-state writes", () => {
    const succeededTask: GenerationTaskSnapshot = {
      status: "succeeded",
      stateVersion: 6,
      cancellationRequestedAt: null,
    };

    expect(transitionTask(succeededTask, "failed")).toEqual({
      kind: "rejected",
      reason: "terminal_immutable",
      task: succeededTask,
    });
    expect(transitionTask(succeededTask, "succeeded")).toEqual({
      kind: "rejected",
      reason: "terminal_immutable",
      task: succeededTask,
    });
  });
});
