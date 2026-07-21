import { createHash } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { createAnthropicMessagesAdapter } from "./anthropic-adapter";
import type { AgentModelSessionRequest, AgentModelTurn } from "./types";

interface FakeStream extends AsyncIterable<Anthropic.MessageStreamEvent> {
  abort: () => void;
  finalMessage?: () => Promise<Anthropic.Message>;
}

const BASE_REQUEST: AgentModelSessionRequest = {
  system: [
    { text: "Stable instructions", cacheHint: "ephemeral" },
    { text: "Per-request context" },
  ],
  initialMessages: [{ role: "user", content: "Arrange these shapes" }],
  tools: [
    {
      name: "move_shape",
      description: "Move one shape",
      inputSchema: {
        type: "object",
        properties: { shapeId: { type: "string" } },
        required: ["shapeId"],
        additionalProperties: false,
      },
    },
  ],
  maxOutputTokens: 4096,
  disableParallelToolCalls: true,
};

describe("createAnthropicMessagesAdapter", () => {
  it("maps the neutral request to the exact Anthropic Messages payload", async () => {
    const stream = createFakeStream([
      messageStart({ input_tokens: 3 }),
      messageDelta("end_turn", { output_tokens: 1 }),
      messageStop(),
    ]);
    const { client, requests } = createFakeClient([stream]);
    const adapter = createAnthropicMessagesAdapter({
      client,
      model: "claude-test",
      provider: "anthropic-compatible",
    });

    const completion = await adapter.createSession(BASE_REQUEST).streamTurn({}).final();

    expect(adapter.identity).toEqual({
      provider: "anthropic-compatible",
      protocol: "anthropic-messages",
      model: "claude-test",
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toEqual({
      model: "claude-test",
      max_tokens: 4096,
      system: [
        {
          type: "text",
          text: "Stable instructions",
          cache_control: { type: "ephemeral" },
        },
        { type: "text", text: "Per-request context" },
      ],
      messages: [{ role: "user", content: "Arrange these shapes" }],
      tools: [
        {
          name: "move_shape",
          description: "Move one shape",
          strict: true,
          input_schema: BASE_REQUEST.tools[0].inputSchema,
        },
      ],
      tool_choice: { type: "auto", disable_parallel_tool_use: true },
    });
    expect(completion.requestHash).toBe(hashProviderRequest(requests[0]));
  });

  it("only yields text deltas and parses interleaved tool inputs by block index", async () => {
    const stream = createFakeStream([
      messageStart({
        input_tokens: 12,
        cache_read_input_tokens: 4,
        cache_creation_input_tokens: 2,
      }),
      contentStart(0, { type: "thinking", thinking: "", signature: "" }),
      contentDelta(0, { type: "thinking_delta", thinking: "private" }),
      contentDelta(0, { type: "signature_delta", signature: "signed" }),
      contentStop(0),
      contentStart(1, { type: "text", text: "", citations: null }),
      contentDelta(1, { type: "text_delta", text: "Visible " }),
      contentStart(2, toolUse("call_a", "move_shape")),
      contentStart(3, toolUse("call_b", "delete_shape")),
      contentDelta(2, { type: "input_json_delta", partial_json: '{"shapeId":"a"' }),
      contentDelta(3, { type: "input_json_delta", partial_json: '{"shapeId":"b"' }),
      contentDelta(2, { type: "input_json_delta", partial_json: "}" }),
      contentDelta(1, { type: "text_delta", text: "answer" }),
      contentDelta(3, { type: "input_json_delta", partial_json: "}" }),
      contentStop(3),
      contentStop(2),
      contentStop(1),
      messageDelta("tool_use", {
        output_tokens: 8,
        input_tokens: 12,
        cache_read_input_tokens: 4,
        cache_creation_input_tokens: 2,
      }),
      messageStop(),
    ]);
    const followupStream = createFakeStream([], finalMessage("end_turn", []));
    const { client, requests } = createFakeClient([stream, followupStream]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "claude-test" });
    const session = adapter.createSession(BASE_REQUEST);

    const { deltas, completion } = await consumeTurn(session.streamTurn({}));

    expect(deltas).toEqual([
      { type: "text_delta", text: "Visible " },
      { type: "text_delta", text: "answer" },
    ]);
    expect(completion).toMatchObject({
      finishReason: "tool_calls",
      providerFinishReason: "tool_use",
      toolCalls: [
        { toolCallId: "call_a", name: "move_shape", input: { shapeId: "a" } },
        { toolCallId: "call_b", name: "delete_shape", input: { shapeId: "b" } },
      ],
      usage: {
        inputTokens: 12,
        outputTokens: 8,
        cacheReadInputTokens: 4,
        cacheWriteInputTokens: 2,
      },
    });
    expect(completion.timing.firstChunkMs).toEqual(expect.any(Number));
    expect(completion.timing.totalMs).toEqual(expect.any(Number));
    expect(completion).not.toHaveProperty("thinking");
    expect(completion).not.toHaveProperty("providerResponse");

    await session
      .streamTurn({
        toolResults: [
          { toolCallId: "call_a", content: "moved", isError: false },
          { toolCallId: "call_b", content: "deleted", isError: false },
        ],
      })
      .final();
    expect(requests[1].messages[1]).toEqual({
      role: "assistant",
      content: [
        { type: "thinking", thinking: "private", signature: "signed" },
        { type: "text", text: "Visible answer", citations: null },
        { type: "tool_use", id: "call_a", name: "move_shape", input: { shapeId: "a" } },
        { type: "tool_use", id: "call_b", name: "delete_shape", input: { shapeId: "b" } },
      ],
    });
  });

  it("round-trips native assistant content and exact tool results inside the session", async () => {
    const nativeContent = [
      { type: "thinking", thinking: "private chain", signature: "signature-1" },
      { type: "text", text: "I will move it", citations: null },
      toolUse("call_move", "move_shape", { shapeId: "shape:1" }),
    ] as Anthropic.ContentBlock[];
    const firstStream = createFakeStream([], finalMessage("tool_use", nativeContent));
    const secondStream = createFakeStream([], finalMessage("end_turn", []));
    const { client, requests } = createFakeClient([firstStream, secondStream]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "claude-test" });
    const session = adapter.createSession(BASE_REQUEST);

    const firstCompletion = await session.streamTurn({}).final();
    await session
      .streamTurn({
        toolResults: [
          { toolCallId: "call_move", content: "permission denied", isError: true },
          { toolCallId: "call_other", content: "done", isError: false },
        ],
      })
      .final();

    expect(requests[1].messages).toEqual([
      { role: "user", content: "Arrange these shapes" },
      { role: "assistant", content: nativeContent },
      {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: "call_move",
            content: "permission denied",
            is_error: true,
          },
          {
            type: "tool_result",
            tool_use_id: "call_other",
            content: "done",
            is_error: false,
          },
        ],
      },
    ]);
    expect(firstCompletion.usage).toEqual({
      inputTokens: 21,
      outputTokens: 13,
      cacheReadInputTokens: 5,
      cacheWriteInputTokens: 3,
    });
    expect(requests[0].messages).toEqual([{ role: "user", content: "Arrange these shapes" }]);
  });

  it.each([
    ["end_turn", "stop"],
    ["stop_sequence", "stop"],
    ["tool_use", "tool_calls"],
    ["max_tokens", "max_tokens"],
    ["pause_turn", "other"],
    ["refusal", "other"],
  ] as const)("normalizes %s to %s", async (providerReason, finishReason) => {
    const stream = createFakeStream([], finalMessage(providerReason, []));
    const { client } = createFakeClient([stream]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "claude-test" });

    const completion = await adapter.createSession(BASE_REQUEST).streamTurn({}).final();

    expect(completion.finishReason).toBe(finishReason);
    expect(completion.providerFinishReason).toBe(providerReason);
  });

  it("aborts the native stream when the caller signal aborts", async () => {
    let releaseStream: (() => void) | undefined;
    const released = new Promise<void>((resolve) => {
      releaseStream = resolve;
    });
    const abort = vi.fn(() => releaseStream?.());
    const stream: FakeStream = {
      abort,
      [Symbol.asyncIterator]() {
        return {
          async next() {
            await released;
            return { done: true as const, value: undefined };
          },
        };
      },
    };
    const { client } = createFakeClient([stream]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "claude-test" });
    const controller = new AbortController();

    const turn = adapter.createSession(BASE_REQUEST).streamTurn({ signal: controller.signal });
    controller.abort();
    const completion = await turn.final();

    expect(abort).toHaveBeenCalledOnce();
    expect(completion.finishReason).toBe("other");
    expect(completion.toolCalls).toEqual([]);
  });
});

function createFakeClient(streams: FakeStream[]) {
  const requests: Anthropic.MessageStreamParams[] = [];
  const client = {
    messages: {
      stream(request: Anthropic.MessageStreamParams) {
        requests.push(request);
        const stream = streams.shift();
        if (!stream) throw new Error("No fake stream queued");
        return stream;
      },
    },
  };
  return { client, requests };
}

function createFakeStream(
  events: Anthropic.MessageStreamEvent[],
  final?: Anthropic.Message,
): FakeStream {
  const stream: FakeStream = {
    abort: vi.fn(),
    async *[Symbol.asyncIterator]() {
      for (const event of events) yield event;
    },
  };
  if (final) stream.finalMessage = vi.fn(async () => final);
  return stream;
}

async function consumeTurn(turn: AgentModelTurn) {
  const deltas: Array<{ type: "text_delta"; text: string }> = [];
  for await (const delta of turn) deltas.push(delta);
  return { deltas, completion: await turn.final() };
}

function finalMessage(
  stopReason: Anthropic.StopReason,
  content: Anthropic.ContentBlock[],
): Anthropic.Message {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-test",
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    container: null,
    usage: {
      input_tokens: 21,
      output_tokens: 13,
      cache_read_input_tokens: 5,
      cache_creation_input_tokens: 3,
      cache_creation: null,
      inference_geo: null,
      server_tool_use: null,
      service_tier: null,
    },
  };
}

function messageStart(usage: Record<string, number>): Anthropic.MessageStreamEvent {
  return {
    type: "message_start",
    message: {
      id: "msg_stream",
      type: "message",
      role: "assistant",
      model: "claude-test",
      content: [],
      stop_reason: null,
      stop_sequence: null,
      container: null,
      usage: {
        input_tokens: usage.input_tokens ?? 0,
        output_tokens: usage.output_tokens ?? 0,
        cache_read_input_tokens: usage.cache_read_input_tokens ?? null,
        cache_creation_input_tokens: usage.cache_creation_input_tokens ?? null,
        cache_creation: null,
        inference_geo: null,
        server_tool_use: null,
        service_tier: null,
      },
    },
  };
}

function messageDelta(
  stopReason: Anthropic.StopReason,
  usage: Record<string, number>,
): Anthropic.MessageStreamEvent {
  return {
    type: "message_delta",
    delta: { stop_reason: stopReason, stop_sequence: null, container: null },
    usage: {
      input_tokens: usage.input_tokens ?? null,
      output_tokens: usage.output_tokens ?? 0,
      cache_read_input_tokens: usage.cache_read_input_tokens ?? null,
      cache_creation_input_tokens: usage.cache_creation_input_tokens ?? null,
      server_tool_use: null,
    },
  };
}

function messageStop(): Anthropic.MessageStreamEvent {
  return { type: "message_stop" };
}

function contentStart(
  index: number,
  contentBlock: Anthropic.ContentBlock,
): Anthropic.MessageStreamEvent {
  return { type: "content_block_start", index, content_block: contentBlock };
}

function contentDelta(
  index: number,
  delta: Anthropic.RawContentBlockDelta,
): Anthropic.MessageStreamEvent {
  return { type: "content_block_delta", index, delta };
}

function contentStop(index: number): Anthropic.MessageStreamEvent {
  return { type: "content_block_stop", index };
}

function toolUse(id: string, name: string, input: unknown = {}): Anthropic.ToolUseBlock {
  return { type: "tool_use", id, name, input } as Anthropic.ToolUseBlock;
}

function hashProviderRequest(request: unknown): string {
  return createHash("sha256").update(stableStringify(request)).digest("hex");
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entryValue]) => entryValue !== undefined)
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey));
  return `{${entries
    .map(([key, entryValue]) => `${JSON.stringify(key)}:${stableStringify(entryValue)}`)
    .join(",")}}`;
}
