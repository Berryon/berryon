import { describe, expect, it, vi } from "vitest";
import { discardMaterializedArtifacts } from "./discard.js";

describe("materialized artifact discard", () => {
  it("deletes only deterministic result keys for the requested task attempt", async () => {
    const deleteObjects = vi.fn().mockResolvedValue(undefined);
    const bucket = { delete: deleteObjects } as unknown as R2Bucket;

    await expect(
      discardMaterializedArtifacts(bucket, {
        taskId: "task-1",
        attemptId: "attempt-1",
        indexes: [0, 7],
      }),
    ).resolves.toEqual({ status: "discarded", deleted: 2 });
    expect(deleteObjects).toHaveBeenCalledWith([
      "generation-results/task-1/attempt-1/0",
      "generation-results/task-1/attempt-1/0_cover.webp",
      "generation-results/task-1/attempt-1-plate/0",
      "generation-prepared/task-1/attempt-1-plate/0",
      "generation-results/task-1/attempt-1-logo/0",
      "generation-prepared/task-1/attempt-1-logo/0",
      "generation-results/task-1/attempt-1/7",
      "generation-results/task-1/attempt-1/7_cover.webp",
      "generation-results/task-1/attempt-1-plate/7",
      "generation-prepared/task-1/attempt-1-plate/7",
      "generation-results/task-1/attempt-1-logo/7",
      "generation-prepared/task-1/attempt-1-logo/7",
    ]);

    await expect(
      discardMaterializedArtifacts(bucket, {
        taskId: "../another-task",
        attemptId: "attempt-1",
        indexes: [0],
      }),
    ).rejects.toThrow();
    expect(deleteObjects).toHaveBeenCalledTimes(1);
  });
});
