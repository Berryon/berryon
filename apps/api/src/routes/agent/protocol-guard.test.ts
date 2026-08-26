import { describe, expect, it } from "vitest";
import {
  buildAgentProtocolCorrectionText,
  buildProtocolCorrectionContent,
  containsInternalCanvasMetadata,
  detectAgentProtocolViolation,
  getAgentProtocolCorrectionLimit,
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
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>现在画面里需要人吗？确认后我再按选定方向生成图像。</message>",
        stopReason: "end_turn",
        toolNames: [],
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

  it("rejects textual tool calls and unverified completion claims", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: '<message>我来更新。</message><tool> call update_script shapeId="shape:1"',
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("TEXTUAL_TOOL_CALL");
    expect(
      detectAgentProtocolViolation({
        rawText: "产品图和包装图已重新排列。",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("COMPLETION_CLAIM_WITHOUT_TOOL");
    expect(
      detectAgentProtocolViolation({
        rawText: "脚本已经更新。",
        stopReason: "end_turn",
        toolNames: [],
        hasSuccessfulToolResult: true,
      }),
    ).toBeNull();
  });

  it("removes internal shape ids from assistant text", () => {
    expect(stripServerGenerationTaskClaims("清单已放在 shape:internal-123 右侧。")).toBe(
      "清单已放在 该元素 右侧。",
    );
  });

  it("removes tool-only canvas coordinates from assistant text", () => {
    expect(stripServerGenerationTaskClaims("创意说明已落到画布左侧（位置0,0），按六块组织。")).toBe(
      "创意说明已落到画布左侧，按六块组织。",
    );
    expect(stripServerGenerationTaskClaims("卡片已移动到 (-50, 410)。")).toBe("卡片已移动完成。");
    expect(containsInternalCanvasMetadata("位置 x=0, y=320")).toBe(true);
    expect(stripServerGenerationTaskClaims("参数格式错了，我修正一下重新创建。")).toBe("");
    expect(containsInternalCanvasMetadata("Invalid tool input, retrying.")).toBe(true);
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

  it("gives ignored required tools more bounded retries with schema-specific guidance", () => {
    expect(getAgentProtocolCorrectionLimit("REQUIRED_TOOL_MISSING")).toBe(5);
    expect(getAgentProtocolCorrectionLimit("TEXTUAL_TOOL_CALL")).toBe(2);
    expect(buildAgentProtocolCorrectionText("REQUIRED_TOOL_MISSING", "create_script")).toContain(
      "string values for title and content",
    );
    expect(buildAgentProtocolCorrectionText("REQUIRED_TOOL_MISSING", "arrange_shapes")).toContain(
      'layout "free"',
    );
    expect(
      detectAgentProtocolViolation({
        rawText: "我调用 arrange_shapes 工具来重新排布画布。",
        stopReason: "end_turn",
        toolNames: [],
        requiredToolName: "arrange_shapes",
      }),
    ).toBe("REQUIRED_TOOL_MISSING");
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
