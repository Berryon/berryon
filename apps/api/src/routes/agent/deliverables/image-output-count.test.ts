import { MessageList } from "@mastra/core/agent";
import { describe, expect, it, vi } from "vitest";
import { ProcessorRetryTracker } from "../processor-retry-tracker";
import { MAX_RUN_PROTOCOL_CORRECTIONS } from "../protocol-guard";
import { imageOutputCountProcessor } from "./image-output-count";

function createArgs(input: {
  toolCalls?: Array<{ toolName: string; args?: unknown }>;
  finishReason?: string;
  retryCount?: number;
}) {
  const abort = vi.fn();
  const messageList = new MessageList();
  return {
    abort,
    args: {
      messageList,
      messages: [],
      abort: abort as never,
      retryCount: input.retryCount ?? 0,
      toolCalls: input.toolCalls as never,
      finishReason: input.finishReason ?? "tool-calls",
    },
  };
}

describe("imageOutputCountProcessor", () => {
  it("records IMAGE_OUTPUT_COUNT_MISMATCH and retries until run correction budget is exhausted", async () => {
    let stepIndex = 0;
    const tracker = new ProcessorRetryTracker(() => stepIndex);
    const readCounts = vi.fn(async () => [1, 1]);
    const processor = imageOutputCountProcessor({
      context: { generationOverrides: undefined, selectedSkill: undefined },
      currentMessage: () => "Create two distinct posters",
      enabled: () => true,
      readCounts,
      tracker,
    });

    const first = createArgs({
      toolCalls: [{ toolName: "generate_image", args: { numberOfImages: 1 } }],
    });
    await processor.processOutputStep!(first.args as never);
    expect(first.abort).toHaveBeenCalledWith(expect.any(String), { retry: true });
    expect(tracker.codesForStep(0)).toEqual(["IMAGE_OUTPUT_COUNT_MISMATCH"]);
    expect(readCounts).toHaveBeenCalledTimes(1);

    stepIndex = 1;
    const matched = createArgs({
      toolCalls: [
        { toolName: "generate_image", args: { numberOfImages: 1 } },
        { toolName: "generate_image", args: { numberOfImages: 1 } },
      ],
    });
    await processor.processOutputStep!(matched.args as never);
    expect(matched.abort).not.toHaveBeenCalled();
    expect(readCounts).toHaveBeenCalledTimes(1);

    while (tracker.totalCount < MAX_RUN_PROTOCOL_CORRECTIONS) {
      tracker.record("protocol", "REQUIRED_TOOL_MISSING");
    }
    stepIndex = 2;
    const exhausted = createArgs({
      retryCount: 0,
      toolCalls: [{ toolName: "generate_image", args: { numberOfImages: 1 } }],
    });
    await processor.processOutputStep!(exhausted.args as never);
    expect(exhausted.abort).toHaveBeenCalledWith(expect.any(String), { retry: false });
    expect(tracker.codesForStep(2)).toEqual(["IMAGE_OUTPUT_COUNT_MISMATCH"]);
  });

  it("skips count enforcement when disabled or asking a clarifying question", async () => {
    const tracker = new ProcessorRetryTracker(() => 0);
    const readCounts = vi.fn(async () => [2]);
    let isEnabled = false;
    const processor = imageOutputCountProcessor({
      context: { generationOverrides: undefined, selectedSkill: undefined },
      currentMessage: () => "Generate two posters",
      enabled: () => isEnabled,
      readCounts,
      tracker,
    });

    const disabledCall = createArgs({ finishReason: "stop" });
    await processor.processOutputStep!(disabledCall.args as never);
    expect(disabledCall.abort).not.toHaveBeenCalled();

    isEnabled = true;
    const questionCall = createArgs({
      toolCalls: [{ toolName: "ask_user", args: { kind: "single", prompt: "Which?" } }],
    });
    await processor.processOutputStep!(questionCall.args as never);
    expect(questionCall.abort).not.toHaveBeenCalled();
    expect(readCounts).not.toHaveBeenCalled();
    expect(tracker.totalCount).toBe(0);
  });
});
