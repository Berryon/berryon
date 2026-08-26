import { describe, expect, it } from "vitest";
import {
  buildProtocolCorrectionContent,
  detectAgentProtocolViolation,
  stripServerGenerationTaskClaims,
} from "./protocol-guard";

describe("agent protocol guard", () => {
  it("rejects server-owned task claims without a real generation tool", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "[Generation task old-id] image status=queued",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("SERVER_TASK_MARKER_WITHOUT_TOOL");
  });

  it("accepts normal text and real generation tool calls", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>建议先确定版式与色彩方向。</message>",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
    expect(
      detectAgentProtocolViolation({
        rawText: "[Generation task ignored] image status=queued",
        stopReason: "tool_use",
        toolNames: ["generate_image"],
      }),
    ).toBeNull();
  });

  it("rejects action promises that contain no tool call", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>好的，我来创建验收脚本卡片。</message>",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("ACTION_CLAIM_WITHOUT_TOOL");
    expect(
      detectAgentProtocolViolation({
        rawText: "I'll arrange the selected images.",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("ACTION_CLAIM_WITHOUT_TOOL");
  });

  it("rejects an unclosed message envelope", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>Incomplete response",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("MALFORMED_MESSAGE_ENVELOPE");
  });

  it("rejects tool_use stops without a parsed tool and strips task claim lines", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>Working.</message>",
        stopReason: "tool_use",
        toolNames: [],
      }),
    ).toBe("TOOL_USE_STOP_BUT_NO_TOOLS");
    expect(
      stripServerGenerationTaskClaims(
        'Keep this.\n[Generation task old-id] image status=queued prompt="old"\nKeep that.',
      ),
    ).toBe("Keep this.\nKeep that.");
  });

  it("returns matching error results when a rejected turn contained tools", () => {
    expect(
      buildProtocolCorrectionContent(
        "TOOL_USE_STOP_BUT_NO_TOOLS",
        [],
        [{ type: "tool_use", id: "toolu_canonical" }],
      ),
    ).toEqual([
      expect.objectContaining({
        type: "tool_result",
        tool_use_id: "toolu_canonical",
        is_error: true,
      }),
    ]);
  });

  it("does not infer paid generation intent from conversational text", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "生成图片一般会先排队，再由供应商处理。",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
  });
});
