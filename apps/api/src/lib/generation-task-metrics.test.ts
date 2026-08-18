import { describe, expect, it } from "vitest";
import { buildGenerationTaskMetric } from "./generation-task-metrics";

describe("generation task metrics", () => {
  it("builds bounded structured fields without undefined values", () => {
    expect(
      buildGenerationTaskMetric("generation_task_submitted", {
        taskId: "task-1",
        provider: "fal",
        durationMs: undefined,
        creditsReserved: 50,
      }),
    ).toEqual({
      event: "generation_task_submitted",
      taskId: "task-1",
      provider: "fal",
      creditsReserved: 50,
    });
  });
});
