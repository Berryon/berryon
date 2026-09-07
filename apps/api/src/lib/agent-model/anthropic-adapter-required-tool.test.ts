import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { createAnthropicMessagesAdapter } from "./anthropic-adapter";
import type { AgentModelSessionRequest } from "./types";

const REQUEST: AgentModelSessionRequest = {
  system: [],
  initialMessages: [{ role: "user", content: "Move the shape" }],
  tools: [
    {
      name: "move_shape",
      description: "Move a shape",
      inputSchema: { type: "object" },
    },
    {
      name: "select_shape",
      description: "Select a shape",
      inputSchema: { type: "object" },
    },
  ],
  maxOutputTokens: 4096,
  disableParallelToolCalls: true,
  requiredToolName: "move_shape",
};

describe("Anthropic required tool continuation", () => {
  it("releases the required tool after its result", async () => {
    const requests: Anthropic.MessageCreateParamsStreaming[] = [];
    const streams = [
      stream([
        {
          type: "content_block_start",
          index: 0,
          content_block: {
            type: "tool_use",
            id: "call_move",
            name: "move_shape",
            input: { shapeId: "shape:1" },
          },
        } as Anthropic.MessageStreamEvent,
        messageDelta("tool_use"),
      ]),
      stream([messageDelta("end_turn")]),
    ];
    const client = {
      messages: {
        async create(request: Anthropic.MessageCreateParamsStreaming) {
          requests.push(request);
          const next = streams.shift();
          if (!next) throw new Error("No fake stream queued");
          return next;
        },
      },
    };
    const session = createAnthropicMessagesAdapter({ client, model: "claude-test" }).createSession(
      REQUEST,
    );

    await session.streamTurn({}).final();
    await session
      .streamTurn({
        toolResults: [{ toolCallId: "call_move", content: "moved", isError: false }],
      })
      .final();

    expect(requests[0].tool_choice).toEqual({ type: "tool", name: "move_shape" });
    expect(requests[0].tools?.map((tool) => ("name" in tool ? tool.name : undefined))).toEqual([
      "move_shape",
    ]);
    expect(requests[1].tool_choice).toEqual({
      type: "auto",
      disable_parallel_tool_use: true,
    });
    expect(requests[1].tools?.map((tool) => ("name" in tool ? tool.name : undefined))).toEqual([
      "move_shape",
      "select_shape",
    ]);
  });
});

function stream(events: Anthropic.MessageStreamEvent[]) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const event of events) yield event;
    },
  };
}

function messageDelta(stopReason: Anthropic.StopReason): Anthropic.MessageStreamEvent {
  return {
    type: "message_delta",
    delta: { stop_reason: stopReason, stop_sequence: null, stop_details: null, container: null },
    usage: {
      input_tokens: null,
      output_tokens: 0,
      cache_read_input_tokens: null,
      cache_creation_input_tokens: null,
      server_tool_use: null,
      output_tokens_details: null,
    },
  };
}
