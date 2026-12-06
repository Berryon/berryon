import { describe, expect, it } from "vitest";
import { ProcessorRetryTracker } from "./processor-retry-tracker";

describe("ProcessorRetryTracker", () => {
  it("attributes retry codes to the active step index and preserves run totals", () => {
    let currentStep = 0;
    const tracker = new ProcessorRetryTracker(() => currentStep);

    expect(tracker.totalCount).toBe(0);
    expect(tracker.allCodes()).toEqual([]);
    expect(tracker.lastCode()).toBeUndefined();
    expect(tracker.codesForStep(0)).toEqual([]);

    tracker.record("question", "ASK_USER_BATCH_INVALID");
    tracker.record("protocol", "REQUIRED_TOOL_MISSING");
    currentStep = 1;
    tracker.record("image_output_count", "IMAGE_OUTPUT_COUNT_MISMATCH");

    expect(tracker.totalCount).toBe(3);
    expect(tracker.codesForStep(0)).toEqual(["ASK_USER_BATCH_INVALID", "REQUIRED_TOOL_MISSING"]);
    expect(tracker.codesForStep(1)).toEqual(["IMAGE_OUTPUT_COUNT_MISMATCH"]);
    expect(tracker.codesForStep(2)).toEqual([]);
    expect(tracker.allCodes()).toEqual([
      "ASK_USER_BATCH_INVALID",
      "REQUIRED_TOOL_MISSING",
      "IMAGE_OUTPUT_COUNT_MISMATCH",
    ]);
    expect(tracker.lastCode()).toBe("IMAGE_OUTPUT_COUNT_MISMATCH");
  });
});
