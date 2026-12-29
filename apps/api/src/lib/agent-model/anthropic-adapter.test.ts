import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { createAnthropicMessagesAdapter } from "./anthropic-adapter";
import { hashProviderRequest } from "./anthropic-adapter.test-helpers";
import type { AgentModelSessionRequest, AgentModelTurn } from "./types";

interface FakeStream extends AsyncIterable<Anthropic.MessageStreamEvent> {}

const BASE_REQUEST: AgentModelSessionRequest = {
  system: [
    { text: "Stable instructions", cacheHint: "ephemeral" },
    { text: "Per-request context" },
  ],
  initialMessages: [
    {
      role: "user",
      content: [
        { type: "image", url: "https://cdn.berryon.ai/product.webp" },
        { type: "text", text: "Arrange these shapes" },
      ],
    },
  ],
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
  it("keeps tool results, protocol correction, and multimodal steering together in order", async () => {
    const { client, requests } = createFakeClient([
      createFakeStream([messageDelta("end_turn", {}), messageStop()]),
    ]);
    await createAnthropicMessagesAdapter({ client, model: "test" })
      .createSession(BASE_REQUEST)
      .streamTurn({
        toolResults: [{ toolCallId: "call-1", content: "done", isError: false }],
        userMessage: "Correct the protocol.",
        userMessages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Use this reference instead." },
              { type: "image", url: "https://cdn.berryon.ai/new.png" },
            ],
          },
        ],
      })
      .final();
    expect(requests[0].messages.slice(-3)).toEqual([
      {
        role: "user",
        content: [{ type: "tool_result", tool_use_id: "call-1", content: "done", is_error: false }],
      },
      { role: "user", content: "Correct the protocol." },
      {
        role: "user",
        content: [
          { type: "text", text: "Use this reference instead." },
          { type: "image", source: { type: "url", url: "https://cdn.berryon.ai/new.png" } },
        ],
      },
    ]);
  });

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
      stream: true,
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
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "url", url: "https://cdn.berryon.ai/product.webp" },
            },
            { type: "text", text: "Arrange these shapes" },
          ],
        },
      ],
      tools: [
        {
          name: "move_shape",
          description: "Move one shape",
          strict: true,
          input_schema: {
            type: "object",
            properties: { shapeId: { type: "string" } },
            required: ["shapeId"],
            additionalProperties: false,
          },
        },
      ],
      tool_choice: { type: "auto", disable_parallel_tool_use: true },
    });
    expect(completion.requestHash).toBe(hashProviderRequest(requests[0]));
  });

  it("maps a provider-neutral required tool to Anthropic tool choice", async () => {
    const { client, requests } = createFakeClient([
      createFakeStream([messageDelta("tool_use", {}), messageStop()]),
    ]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "claude-test" });

    await adapter
      .createSession({ ...BASE_REQUEST, requiredToolName: "move_shape" })
      .streamTurn({})
      .final();

    expect(requests[0].tool_choice).toEqual({ type: "tool", name: "move_shape" });
  });

  it("appends a neutral correction message to the next provider turn", async () => {
    const first = createFakeStream([messageDelta("end_turn", {}), messageStop()]);
    const second = createFakeStream([messageDelta("end_turn", {}), messageStop()]);
    const { client, requests } = createFakeClient([first, second]);
    const session = createAnthropicMessagesAdapter({ client, model: "claude-test" }).createSession(
      BASE_REQUEST,
    );

    await session.streamTurn({}).final();
    await session.streamTurn({ userMessage: "Correct the previous protocol violation." }).final();

    expect(requests[1].messages.at(-1)).toEqual({
      role: "user",
      content: "Correct the previous protocol violation.",
    });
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
    const followupStream = createFakeStream([messageDelta("end_turn", {})]);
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
    const firstStream = createFakeStream([
      messageStart({
        input_tokens: 21,
        cache_read_input_tokens: 5,
        cache_creation_input_tokens: 3,
      }),
      ...nativeContent.map((block, index) => contentStart(index, block)),
      messageDelta("tool_use", { output_tokens: 13 }),
      messageStop(),
    ]);
    const secondStream = createFakeStream([messageDelta("end_turn", {})]);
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
      requests[0].messages[0],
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
  });

  it.each([
    ["end_turn", "stop"],
    ["stop_sequence", "stop"],
    ["tool_use", "tool_calls"],
    ["max_tokens", "max_tokens"],
    ["pause_turn", "other"],
    ["refusal", "other"],
  ] as const)("normalizes %s to %s", async (providerReason, finishReason) => {
    const stream = createFakeStream([messageDelta(providerReason, {})]);
    const { client } = createFakeClient([stream]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "claude-test" });

    const completion = await adapter.createSession(BASE_REQUEST).streamTurn({}).final();

    expect(completion.finishReason).toBe(finishReason);
    expect(completion.providerFinishReason).toBe(providerReason);
  });

  it("accepts Anthropic-compatible message deltas that omit usage", async () => {
    const stream = createFakeStream([
      {
        type: "message_delta",
        delta: { stop_reason: "end_turn", stop_sequence: null },
      } as Anthropic.MessageStreamEvent,
    ]);
    const { client } = createFakeClient([stream]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "compatible-model" });

    const completion = await adapter.createSession(BASE_REQUEST).streamTurn({}).final();

    expect(completion.finishReason).toBe("stop");
    expect(completion.usage).toBeNull();
  });

  it("reconstructs assistant content directly from raw stream events", async () => {
    const stream = createFakeStream([
      contentStart(0, toolUse("call_streamed", "move_shape")),
      contentDelta(0, {
        type: "input_json_delta",
        partial_json: '{"shapeId":"shape:1"}',
      }),
      contentStop(0),
      messageDelta("tool_use", {}),
    ]);
    const { client } = createFakeClient([stream]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "compatible-model" });

    const completion = await adapter.createSession(BASE_REQUEST).streamTurn({}).final();

    expect(completion.toolCalls).toEqual([
      { toolCallId: "call_streamed", name: "move_shape", input: { shapeId: "shape:1" } },
    ]);
  });

  it("infers tool_calls when a compatible endpoint omits its stop reason", async () => {
    const stream = createFakeStream([
      contentStart(0, toolUse("call_no_reason", "delete_shape")),
      contentDelta(0, {
        type: "input_json_delta",
        partial_json: '{"shapeId":"shape:2"}',
      }),
      contentStop(0),
    ]);
    const { client } = createFakeClient([stream]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "compatible-model" });

    const completion = await adapter.createSession(BASE_REQUEST).streamTurn({}).final();

    expect(completion.finishReason).toBe("tool_calls");
    expect(completion.providerFinishReason).toBeUndefined();
  });

  it("unlocks the session after a provider failure", async () => {
    const recoveredStream = createFakeStream([messageDelta("end_turn", {})]);
    const { client } = createFakeClient([new Error("provider failed"), recoveredStream]);
    const session = createAnthropicMessagesAdapter({ client, model: "claude-test" }).createSession(
      BASE_REQUEST,
    );

    await expect(session.streamTurn({}).final()).rejects.toThrow("provider failed");
    await expect(session.streamTurn({}).final()).resolves.toMatchObject({ finishReason: "stop" });
  });

  it("drops partial tool calls and assistant history when the caller aborts", async () => {
    let markToolBlockProcessed: (() => void) | undefined;
    const toolBlockProcessed = new Promise<void>((resolve) => {
      markToolBlockProcessed = resolve;
    });
    let releaseStream: (() => void) | undefined;
    const released = new Promise<void>((resolve) => {
      releaseStream = resolve;
    });
    const stream: FakeStream = {
      async *[Symbol.asyncIterator]() {
        yield contentStart(0, toolUse("call_partial", "delete_shape"));
        yield contentDelta(0, {
          type: "input_json_delta",
          partial_json: '{"shapeId":"shape:danger"}',
        });
        yield contentStop(0);
        markToolBlockProcessed?.();
        await released;
      },
    };
    const secondStream = createFakeStream([messageDelta("end_turn", {})]);
    const { client, requests, signals } = createFakeClient([stream, secondStream]);
    const adapter = createAnthropicMessagesAdapter({ client, model: "claude-test" });
    const controller = new AbortController();
    const session = adapter.createSession(BASE_REQUEST);

    const turn = session.streamTurn({ signal: controller.signal });
    expect(() => session.streamTurn({})).toThrow(/concurrent turns/);
    await toolBlockProcessed;
    controller.abort();
    releaseStream?.();

    expect(signals[0].aborted).toBe(true);
    await expect(turn.final()).rejects.toMatchObject({ name: "AbortError" });

    await session.streamTurn({}).final();
    expect(requests[1].messages).toEqual([requests[0].messages[0]]);
  });
});

function createFakeClient(streams: Array<FakeStream | Error>) {
  const requests: Anthropic.MessageCreateParamsStreaming[] = [];
  const signals: AbortSignal[] = [];
  const client = {
    messages: {
      async create(
        request: Anthropic.MessageCreateParamsStreaming,
        options?: { signal?: AbortSignal },
      ) {
        requests.push(request);
        if (options?.signal) signals.push(options.signal);
        const next = streams.shift();
        if (!next) throw new Error("No fake stream queued");
        if (next instanceof Error) throw next;
        return next;
      },
    },
  };
  return { client, requests, signals };
}

function createFakeStream(events: Anthropic.MessageStreamEvent[]): FakeStream {
  return {
    async *[Symbol.asyncIterator]() {
      for (const event of events) yield event;
    },
  };
}

async function consumeTurn(turn: AgentModelTurn) {
  const deltas: Array<{ type: "text_delta"; text: string }> = [];
  for await (const delta of turn) deltas.push(delta);
  return { deltas, completion: await turn.final() };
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
      stop_details: null,
      container: null,
      usage: {
        input_tokens: usage.input_tokens ?? 0,
        output_tokens: usage.output_tokens ?? 0,
        cache_read_input_tokens: usage.cache_read_input_tokens ?? null,
        cache_creation_input_tokens: usage.cache_creation_input_tokens ?? null,
        cache_creation: null,
        inference_geo: null,
        server_tool_use: null,
        output_tokens_details: null,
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
    delta: { stop_reason: stopReason, stop_sequence: null, stop_details: null, container: null },
    usage: {
      input_tokens: usage.input_tokens ?? null,
      output_tokens: usage.output_tokens ?? 0,
      cache_read_input_tokens: usage.cache_read_input_tokens ?? null,
      cache_creation_input_tokens: usage.cache_creation_input_tokens ?? null,
      server_tool_use: null,
      output_tokens_details: null,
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
