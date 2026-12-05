import { describe, expect, it } from "vitest";
import { evaluateScenarioOutcome } from "../../../scripts/agent-flow-evaluation";

describe("agent flow evaluation", () => {
  it("records tool-only output as an anomaly when production can render its fallback", () => {
    const result = evaluateScenarioOutcome({
      expectations: {
        toolNames: ["generate_image"],
        requireMessageWithTool: true,
      },
      hasMessageTag: false,
      fullText: "",
      stopReason: "tool_calls",
      toolUseBlocks: [{ name: "generate_image", input: { prompt: "Sunscreen hero" } }],
      ttfcMs: 500,
    });

    expect(result.failReasons).toEqual([]);
    expect(result.anomalies).toContain("TOOL_USE_WITHOUT_MESSAGE");
  });

  it("allows advisory no-tool conversations when they include a message and no tool use", () => {
    const result = evaluateScenarioOutcome({
      expectations: {
        hasMessageTag: true,
        forbidToolUse: true,
      },
      hasMessageTag: true,
      fullText: "<message>先梳理三个视觉方向。</message>",
      stopReason: "stop",
      toolUseBlocks: [],
      ttfcMs: 900,
    });

    expect(result.failReasons).toEqual([]);
    expect(result.anomalies).toEqual([]);
  });

  it("accepts native Responses plain text as a visible assistant message", () => {
    const result = evaluateScenarioOutcome({
      expectations: {
        hasMessageTag: true,
        forbidToolUse: true,
      },
      hasMessageTag: false,
      fullText: "I cannot delete canvas items. Please remove it directly on the canvas.",
      stopReason: "stop",
      toolUseBlocks: [],
      ttfcMs: 400,
    });

    expect(result.failReasons).toEqual([]);
    expect(result.anomalies).toEqual([]);
  });

  it("fails tool scenarios that add an unrelated side-effecting tool", () => {
    const result = evaluateScenarioOutcome({
      expectations: {
        toolNames: ["arrange_shapes"],
        requireMessageWithTool: true,
      },
      hasMessageTag: true,
      fullText: "<message>Arranging the images.</message>",
      stopReason: "tool_calls",
      toolUseBlocks: [
        { name: "arrange_shapes", input: { layout: "grid", positions: [] } },
        { name: "delete_shape", input: { shapeId: "shape:1" } },
      ],
      ttfcMs: 500,
    });

    expect(result.failReasons).toContain("UNEXPECTED_TOOL_USE:delete_shape");
  });

  it("checks required generation parameters without executing the paid tool", () => {
    const result = evaluateScenarioOutcome({
      expectations: {
        toolNames: ["generate_image"],
        toolInputIncludes: {
          generate_image: {
            aspectRatio: "1:1",
            referenceIds: ["eval:selected-image"],
          },
        },
      },
      hasMessageTag: true,
      fullText: "<message>Generating from the attached image.</message>",
      stopReason: "tool_calls",
      toolUseBlocks: [
        {
          name: "generate_image",
          input: { aspectRatio: "1:1", referenceIds: [], prompt: "Product hero" },
        },
      ],
      ttfcMs: 500,
    });

    expect(result.failReasons).toEqual([
      "EXPECTED_TOOL_INPUT_NOT_FOUND:generate_image.referenceIds",
    ]);
  });
});
