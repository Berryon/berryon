import { describe, expect, it } from "vitest";
import { buildResultKey, buildSubmissionKey } from "./keys";

describe("deterministic generation keys", () => {
  it("derives the same provider submission key for the same task attempt", () => {
    const first = buildSubmissionKey("task-1", "attempt-1");
    expect(first).toBe(buildSubmissionKey("task-1", "attempt-1"));
    expect(first).toBe("berryon:generation:submission:task-1:attempt-1");
    expect(first).not.toBe(buildSubmissionKey("task-1", "attempt-2"));
  });

  it("derives stable R2 result keys by output index", () => {
    expect(buildResultKey("task-1", "attempt-1", 0)).toBe("generation-results/task-1/attempt-1/0");
    expect(buildResultKey("task-1", "attempt-1", 0)).toBe(buildResultKey("task-1", "attempt-1", 0));
  });

  it.each([
    ["", "attempt-1", 0],
    ["task/1", "attempt-1", 0],
    ["task-1", "attempt-1", -1],
    ["task-1", "attempt-1", 1.5],
  ])("rejects unsafe or invalid result identity %j", (taskId, attemptId, outputIndex) => {
    expect(() => buildResultKey(taskId, attemptId, outputIndex)).toThrow();
  });
});
