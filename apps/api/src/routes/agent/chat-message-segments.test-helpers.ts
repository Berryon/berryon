export function createMockStreamWithImageTool(
  taskPrompt: string,
  aspectRatio = "1:1",
  model?: string,
) {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: {
          type: "text_delta" as const,
          text: "<message>我来生成一张防晒品牌图。</message>",
        },
      };
      yield {
        type: "content_block_start" as const,
        index: 1,
        content_block: { type: "tool_use" as const, id: "toolu_01", name: "generate_image" },
      };
      yield {
        type: "content_block_delta" as const,
        index: 1,
        delta: {
          type: "input_json_delta" as const,
          partial_json: JSON.stringify({
            prompt: taskPrompt,
            aspectRatio,
            ...(model ? { modelId: model } : {}),
          }),
        },
      };
      yield { type: "content_block_stop" as const, index: 1 };
      yield { type: "message_delta" as const, delta: { stop_reason: "end_turn" } };
    },
  };
}

export function createMockStreamWithImageToolOnly(taskPrompt: string) {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_start" as const,
        index: 0,
        content_block: { type: "tool_use" as const, id: "toolu_01", name: "generate_image" },
      };
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: {
          type: "input_json_delta" as const,
          partial_json: JSON.stringify({ prompt: taskPrompt, aspectRatio: "1:1" }),
        },
      };
      yield { type: "content_block_stop" as const, index: 0 };
      yield { type: "message_delta" as const, delta: { stop_reason: "tool_use" } };
    },
  };
}

export function createMockStreamWithText(text = "收到，我会参考这些内容。") {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "content_block_delta" as const,
        index: 0,
        delta: {
          type: "text_delta" as const,
          text: `<message>${text}</message>`,
        },
      };
      yield { type: "message_delta" as const, delta: { stop_reason: "end_turn" } };
    },
  };
}

export function parseSSE(
  streamText: string,
): Array<{ event: string; data: Record<string, unknown> }> {
  return streamText
    .split("\n\n")
    .map((chunk) => {
      const lines = chunk.split("\n");
      const event = lines.find((line) => line.startsWith("event: "))?.slice("event: ".length);
      const dataLine = lines.find((line) => line.startsWith("data: "))?.slice("data: ".length);
      if (!event || !dataLine) return null;
      return { event, data: JSON.parse(dataLine) as Record<string, unknown> };
    })
    .filter((event): event is { event: string; data: Record<string, unknown> } => Boolean(event));
}
