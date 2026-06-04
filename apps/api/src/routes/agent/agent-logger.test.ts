import { describe, expect, it } from "vitest";
import { createTurnLog } from "./agent-logger";

describe("agent logger", () => {
  it("flags tool-only provider turns that omit message text", () => {
    const log = createTurnLog("session-1", 0, {
      model: "MiniMax-M2.7",
      systemPromptChars: 1000,
      messageCount: 1,
      toolCount: 9,
      rawText: "",
      stopReason: "tool_use",
      ttfcMs: 800,
      totalMs: 1800,
      hasMessageTag: false,
      toolUseBlocks: [{ name: "generate_image", inputKeys: ["prompt"] }],
      shouldContinue: true,
    });

    expect(log.anomalies).toContain("TOOL_USE_WITHOUT_MESSAGE");
  });
});
