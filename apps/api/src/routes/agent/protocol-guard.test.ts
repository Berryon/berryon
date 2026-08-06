import { describe, expect, it } from "vitest";
import {
  buildProtocolCorrectionContent,
  detectAgentProtocolViolation,
  detectGenerationIntent,
  pickGenerationToolName,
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
        rawText: "<message>我来生成。</message>",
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

  it("rejects a generation promise without a tool call when the user explicitly asked for generation", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "好，直接出。",
        stopReason: "end_turn",
        toolNames: [],
        userMessage: "开始出图啊，不要再说话了，去出图，去做出图的事情",
      }),
    ).toBe("GENERATION_REQUESTED_WITHOUT_TOOL");
    expect(
      detectAgentProtocolViolation({
        rawText: "好的，马上生成一张海报。",
        stopReason: "end_turn",
        toolNames: [],
        userMessage: "帮我生成一张海报",
      }),
    ).toBe("GENERATION_REQUESTED_WITHOUT_TOOL");
  });

  it("allows clarifying questions and explicit no-generation requests", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "你想生成什么主题的图片？",
        stopReason: "end_turn",
        toolNames: [],
        userMessage: "帮我生成图片",
      }),
    ).toBeNull();
    expect(
      detectAgentProtocolViolation({
        rawText: "好的，先不出图。",
        stopReason: "end_turn",
        toolNames: [],
        userMessage: "先别出图，我们聊聊方案",
      }),
    ).toBeNull();
  });

  it("ignores chat-only advisory requests without generation intent", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "我会先分析你的需求。",
        stopReason: "end_turn",
        toolNames: [],
        userMessage: "帮我规划一个品牌视觉方案",
      }),
    ).toBeNull();
  });

  it("does not fire when a generation tool was actually called", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "我会生成一张主视觉。",
        stopReason: "tool_use",
        toolNames: ["generate_image"],
        userMessage: "直接出图",
      }),
    ).toBeNull();
  });

  it("detects explicit generation intent and picks the matching tool", () => {
    expect(detectGenerationIntent("开始出图啊，不要再说话了")).toBe(true);
    expect(pickGenerationToolName("开始出图啊，不要再说话了")).toBe("generate_image");
    expect(detectGenerationIntent("帮我生成视频")).toBe(true);
    expect(pickGenerationToolName("帮我生成视频")).toBe("generate_video");
    expect(pickGenerationToolName("生成图片和视频")).toBe("generate_image");
    expect(detectGenerationIntent("先别出图，我们聊聊方案")).toBe(false);
    expect(detectGenerationIntent("帮我规划一个品牌视觉方案")).toBe(false);
  });
});
