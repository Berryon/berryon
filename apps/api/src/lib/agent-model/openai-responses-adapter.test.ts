import type {
  Response,
  ResponseCreateParamsStreaming,
  ResponseStreamEvent,
} from "openai/resources/responses/responses";
import { describe, expect, it } from "vitest";
import {
  createOpenAIResponsesAdapter,
  type OpenAIResponsesClient,
} from "./openai-responses-adapter";
import type { AgentModelSessionRequest, AgentModelTurn } from "./types";

const BASE_REQUEST: AgentModelSessionRequest = {
  system: [{ text: "Stable instructions" }, { text: "Per-request context" }],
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
    {
      name: "delete_shape",
      description: "Delete one shape",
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
  requiredToolName: "move_shape",
};

describe("createOpenAIResponsesAdapter", () => {
  it("maps vision, required tools, streamed text, calls, and usage to the neutral contract", async () => {
    const response = createResponse({
      output: [
        {
          type: "message",
          id: "message-1",
          role: "assistant",
          status: "completed",
          content: [],
        },
        {
          type: "function_call",
          id: "item-1",
          call_id: "call-1",
          name: "move_shape",
          arguments: '{"shapeId":"shape:1"}',
          status: "completed",
        },
      ],
      usage: {
        input_tokens: 12,
        output_tokens: 8,
        total_tokens: 20,
        input_tokens_details: { cached_tokens: 4, cache_write_tokens: 2 },
        output_tokens_details: { reasoning_tokens: 1 },
      },
    });
    const { client, requests } = createFakeClient([
      createFakeStream([textDelta("I will move it."), completed(response)]),
    ]);
    const adapter = createOpenAIResponsesAdapter({
      client,
      model: "deepseek-v4-flash-vision-exp",
      provider: "deepseek",
    });

    const { deltas, completion } = await consumeTurn(
      adapter.createSession(BASE_REQUEST).streamTurn({}),
    );

    expect(adapter.identity).toEqual({
      provider: "deepseek",
      protocol: "openai-responses",
      model: "deepseek-v4-flash-vision-exp",
    });
    expect(requests[0]).toEqual({
      stream: true,
      store: false,
      model: "deepseek-v4-flash-vision-exp",
      instructions: "Stable instructions\n\nPer-request context",
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_image",
              image_url: "https://cdn.berryon.ai/product.webp",
              detail: "auto",
            },
            { type: "input_text", text: "Arrange these shapes" },
          ],
        },
      ],
      max_output_tokens: 4096,
      parallel_tool_calls: false,
      reasoning: { effort: "none" },
      tools: [
        {
          type: "function",
          name: "move_shape",
          description: "Move one shape",
          parameters: BASE_REQUEST.tools[0].inputSchema,
          strict: false,
        },
      ],
      tool_choice: { type: "function", name: "move_shape" },
    });
    expect(deltas).toEqual([{ type: "text_delta", text: "I will move it." }]);
    expect(completion).toMatchObject({
      finishReason: "tool_calls",
      providerFinishReason: "completed",
      toolCalls: [{ toolCallId: "call-1", name: "move_shape", input: { shapeId: "shape:1" } }],
      usage: {
        inputTokens: 12,
        outputTokens: 8,
        cacheReadInputTokens: 4,
        cacheWriteInputTokens: 2,
      },
      requestHash: expect.any(String),
    });
  });

  it("keeps tool results, protocol correction, and multimodal steering together in order", async () => {
    const { client, requests } = createFakeClient([
      createFakeStream([completed(createResponse({}))]),
    ]);
    await createOpenAIResponsesAdapter({ client, model: "test" })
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
    expect((requests[0].input as unknown[]).slice(-3)).toEqual([
      { type: "function_call_output", call_id: "call-1", output: "done" },
      { role: "user", content: "Correct the protocol." },
      {
        role: "user",
        content: [
          { type: "input_text", text: "Use this reference instead." },
          { type: "input_image", image_url: "https://cdn.berryon.ai/new.png", detail: "auto" },
        ],
      },
    ]);
  });

  it("replays output and exact tool results for stateless continuation", async () => {
    const firstResponse = createResponse({
      output: [
        {
          type: "function_call",
          id: "item-1",
          call_id: "call-1",
          name: "move_shape",
          arguments: '{"shapeId":"shape:1"}',
          status: "completed",
        },
      ],
    });
    const secondResponse = createResponse({ output: [] });
    const { client, requests } = createFakeClient([
      createFakeStream([completed(firstResponse)]),
      createFakeStream([completed(secondResponse)]),
    ]);
    const session = createOpenAIResponsesAdapter({
      client,
      model: "deepseek-v4-flash-vision-exp",
      provider: "deepseek",
    }).createSession(BASE_REQUEST);

    await session.streamTurn({}).final();
    await session
      .streamTurn({
        toolResults: [{ toolCallId: "call-1", content: "[move_shape] succeeded", isError: false }],
      })
      .final();

    expect(requests[1].input).toEqual([
      requests[0].input?.[0],
      firstResponse.output[0],
      {
        type: "function_call_output",
        call_id: "call-1",
        output: "[move_shape] succeeded",
      },
    ]);
    expect(requests[1].tool_choice).toBe("auto");
    expect(requests[1].tools).toHaveLength(2);
  });
});

function createFakeClient(streams: AsyncIterable<ResponseStreamEvent>[]) {
  const requests: ResponseCreateParamsStreaming[] = [];
  const client: OpenAIResponsesClient = {
    responses: {
      async create(request) {
        requests.push(request);
        const next = streams.shift();
        if (!next) throw new Error("No fake stream queued");
        return next;
      },
    },
  };
  return { client, requests };
}

function createFakeStream(events: ResponseStreamEvent[]): AsyncIterable<ResponseStreamEvent> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const event of events) yield event;
    },
  };
}

function textDelta(delta: string): ResponseStreamEvent {
  return {
    type: "response.output_text.delta",
    delta,
    content_index: 0,
    item_id: "message-1",
    logprobs: [],
    output_index: 0,
    sequence_number: 0,
  };
}

function completed(response: Response): ResponseStreamEvent {
  return { type: "response.completed", response, sequence_number: 1 };
}

function createResponse(overrides: Partial<Response>): Response {
  return {
    id: "response-1",
    object: "response",
    created_at: 0,
    status: "completed",
    model: "deepseek-v4-flash-vision-exp",
    output_text: "",
    output: [],
    error: null,
    incomplete_details: null,
    instructions: null,
    parallel_tool_calls: true,
    temperature: null,
    tool_choice: "auto",
    tools: [],
    top_p: null,
    ...overrides,
  } as Response;
}

async function consumeTurn(turn: AgentModelTurn) {
  const deltas = [];
  for await (const delta of turn) deltas.push(delta);
  return { deltas, completion: await turn.final() };
}
