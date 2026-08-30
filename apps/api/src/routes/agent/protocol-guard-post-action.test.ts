import { describe, expect, it, vi } from "vitest";
import { buildMastraProtocolProcessor, detectAgentProtocolViolation } from "./protocol-guard";

describe("post-action protocol guard", () => {
  it("rejects only a real completion-and-authorization contradiction", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "我刚才已经把位置改了，但你并没有明确说要移。",
        stopReason: "end_turn",
        toolNames: [],
        hasSuccessfulToolResult: true,
      }),
    ).toBe("SUCCESSFUL_ACTION_AUTHORIZATION_CONTRADICTION");
    expect(
      detectAgentProtocolViolation({
        rawText: "你没有要求我修改，所以我没有动。",
        stopReason: "end_turn",
        toolNames: [],
        hasSuccessfulToolResult: true,
      }),
    ).toBeNull();
  });

  it("asks Mastra to retry contradictory post-action text", () => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => undefined,
      hasSuccessfulToolResult: () => true,
      violations,
    });

    processor.processOutputStep?.({
      text: "位置已经改好，但你并没有明确说要移，我先停手确认。",
      toolCalls: [],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);

    expect(violations).toEqual(["SUCCESSFUL_ACTION_AUTHORIZATION_CONTRADICTION"]);
    expect(abort).toHaveBeenCalledWith(expect.stringContaining("already succeeded"), {
      retry: true,
    });
  });
});
