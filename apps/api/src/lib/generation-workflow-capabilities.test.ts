import { describe, expect, it } from "vitest";
import {
  WORKFLOW_CAPABILITY_KEYS,
  getWorkflowCapabilityProvider,
} from "./generation-workflow-capabilities";

const TASK_TYPE_BY_OPERATION: Record<string, string> = {
  generate: "image_generate",
  upscale: "image_upscale",
  bg_remove: "image_background_remove",
  expand: "image_expand",
  decompose: "image_decompose",
  video_generate: "video_generate",
  video_edit: "video_edit",
};

describe("Workflow capability registry", () => {
  it("contains one stable key for every reviewed operation/provider/model combination", () => {
    expect(WORKFLOW_CAPABILITY_KEYS).toHaveLength(24);
    expect(new Set(WORKFLOW_CAPABILITY_KEYS).size).toBe(WORKFLOW_CAPABILITY_KEYS.length);
  });

  it("is generated from the same provider decisions used by API routing", () => {
    for (const key of WORKFLOW_CAPABILITY_KEYS) {
      const [operation, expectedProvider, ...modelParts] = key.split(":");
      const providerModel = modelParts.join(":");
      const taskType = TASK_TYPE_BY_OPERATION[operation];
      expect(taskType, key).toBeDefined();

      const mediaInputCount =
        key === "generate:apimart:nano-banana-2" || operation !== "generate" ? 1 : 0;
      expect(
        getWorkflowCapabilityProvider({
          taskType,
          providerModel,
          mediaInputCount,
        }),
        key,
      ).toBe(expectedProvider);
    }
  });
});
