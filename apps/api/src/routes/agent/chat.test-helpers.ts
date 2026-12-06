import "./output-review.test-support";

export function createMockStreamWithTools(
  xmlText: string,
  tools: Array<{ id: string; name: string; input: Record<string, unknown> }> = [],
  stopReason = "end_turn",
) {
  return {
    [Symbol.asyncIterator]: async function* () {
      if (xmlText) {
        const chunkSize = 10;
        for (let i = 0; i < xmlText.length; i += chunkSize) {
          yield {
            type: "content_block_delta" as const,
            index: 0,
            delta: { type: "text_delta" as const, text: xmlText.slice(i, i + chunkSize) },
          };
        }
      }
      for (let i = 0; i < tools.length; i++) {
        const tool = tools[i];
        yield {
          type: "content_block_start" as const,
          index: xmlText ? i + 1 : i,
          content_block: { type: "tool_use" as const, id: tool.id, name: tool.name },
        };
        yield {
          type: "content_block_delta" as const,
          index: xmlText ? i + 1 : i,
          delta: { type: "input_json_delta" as const, partial_json: JSON.stringify(tool.input) },
        };
        yield {
          type: "content_block_stop" as const,
          index: xmlText ? i + 1 : i,
        };
      }
      yield {
        type: "message_delta" as const,
        delta: { stop_reason: stopReason },
      };
    },
  };
}

export function createMockXMLStream(xmlText: string) {
  return createMockStreamWithTools(xmlText, [], "end_turn");
}

export const validRequestBody = {
  agentEngine: "legacy" as const,
  projectId: "",
  message: "What do you see on my canvas?",
  canvasContext: {
    shapes: [
      { id: "shape:1", type: "image", x: 100, y: 200, w: 300, h: 400 },
      {
        id: "shape:2",
        type: "character-card",
        x: 0,
        y: 0,
        w: 240,
        h: 320,
        props: { name: "Alice" },
      },
    ],
    selectedShapeIds: ["shape:1"],
    viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
  },
};
