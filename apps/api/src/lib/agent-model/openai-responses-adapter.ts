import { createHash } from "node:crypto";
import type {
  EasyInputMessage,
  FunctionTool,
  Response,
  ResponseCreateParamsStreaming,
  ResponseInputItem,
  ResponseOutputItem,
  ResponseStreamEvent,
} from "openai/resources/responses/responses";
import { createAgentModelTurn } from "./stream-turn-queue";
import type {
  AgentModelAdapter,
  AgentModelCompletion,
  AgentModelFinishReason,
  AgentModelSession,
  AgentModelSessionRequest,
  AgentModelToolCall,
  AgentModelToolResult,
  AgentModelUsage,
  AgentTextMessage,
} from "./types";

interface OpenAIResponseStream extends AsyncIterable<ResponseStreamEvent> {}

export interface OpenAIResponsesClient {
  responses: {
    create: (
      request: ResponseCreateParamsStreaming,
      options?: { signal?: AbortSignal },
    ) => PromiseLike<OpenAIResponseStream>;
  };
}

interface CreateOpenAIResponsesAdapterInput {
  client: OpenAIResponsesClient;
  model: string;
  provider?: string;
}

interface SessionState {
  request: AgentModelSessionRequest;
  input: ResponseInputItem[];
  active: boolean;
}

export function createOpenAIResponsesAdapter({
  client,
  model,
  provider = "openai",
}: CreateOpenAIResponsesAdapterInput): AgentModelAdapter {
  return {
    identity: { provider, protocol: "openai-responses", model },
    createSession(request) {
      return createSession(client, model, request);
    },
  };
}

function createSession(
  client: OpenAIResponsesClient,
  model: string,
  request: AgentModelSessionRequest,
): AgentModelSession {
  const state: SessionState = {
    request,
    input: request.initialMessages.map(toResponseMessage),
    active: false,
  };

  return {
    streamTurn(input) {
      if (state.active) {
        throw new Error("An agent model session cannot stream concurrent turns");
      }
      state.active = true;
      const turn = createAgentModelTurn((emitText) =>
        executeTurn(
          client,
          model,
          state,
          input.toolResults,
          input.userMessage,
          input.userMessages,
          input.signal,
          emitText,
        ),
      );
      void turn.final().then(
        () => {
          state.active = false;
        },
        () => {
          state.active = false;
        },
      );
      return turn;
    },
  };
}

function toResponseMessage(
  message: AgentModelSessionRequest["initialMessages"][number],
): EasyInputMessage {
  if (typeof message.content === "string") {
    return { role: message.role, content: message.content };
  }
  return {
    role: message.role,
    content: message.content.map((block) =>
      block.type === "text"
        ? { type: "input_text", text: block.text }
        : { type: "input_image", image_url: block.url, detail: "auto" },
    ),
  };
}

async function executeTurn(
  client: OpenAIResponsesClient,
  model: string,
  state: SessionState,
  toolResults: AgentModelToolResult[] | undefined,
  userMessage: string | undefined,
  userMessages: AgentTextMessage[] | undefined,
  signal: AbortSignal | undefined,
  emitText: (text: string) => void,
): Promise<AgentModelCompletion> {
  const turnInput = withTurnInput(state.input, toolResults, userMessage, userMessages);
  const providerRequest = buildProviderRequest(
    model,
    state.request,
    turnInput,
    Boolean(toolResults?.length),
  );
  const requestHash = createHash("sha256").update(JSON.stringify(providerRequest)).digest("hex");
  const startedAt = performance.now();
  let firstChunkAt: number | null = null;
  let response: Response | undefined;
  const providerAbortController = new AbortController();
  const abortHandler = () => providerAbortController.abort();

  if (signal?.aborted) {
    providerAbortController.abort();
  } else {
    signal?.addEventListener("abort", abortHandler, { once: true });
  }

  try {
    try {
      const stream = await client.responses.create(providerRequest, {
        signal: providerAbortController.signal,
      });
      if (!providerAbortController.signal.aborted) {
        for await (const event of stream) {
          if (firstChunkAt === null) firstChunkAt = performance.now();
          if (providerAbortController.signal.aborted) break;
          if (event.type === "response.output_text.delta") {
            emitText(event.delta);
          } else if (event.type === "response.completed" || event.type === "response.incomplete") {
            response = event.response;
          } else if (event.type === "response.failed") {
            throw new Error(event.response.error?.message ?? "Responses API request failed");
          } else if (event.type === "error") {
            throw new Error(event.message);
          }
        }
      }
    } catch (error) {
      if (!providerAbortController.signal.aborted) throw error;
    }
  } finally {
    signal?.removeEventListener("abort", abortHandler);
  }

  if (providerAbortController.signal.aborted) throw createAbortError();
  if (!response) throw new Error("Responses API stream ended without a terminal response");

  state.input = [...turnInput, ...toContinuationItems(response.output)];
  const toolCalls = extractToolCalls(response);
  const finishedAt = performance.now();
  const providerFinishReason = getProviderFinishReason(response);

  return {
    finishReason: normalizeFinishReason(response, toolCalls.length > 0),
    providerFinishReason,
    toolCalls,
    usage: normalizeUsage(response.usage),
    requestHash,
    timing: {
      firstChunkMs: firstChunkAt === null ? null : firstChunkAt - startedAt,
      totalMs: finishedAt - startedAt,
    },
  };
}

function buildProviderRequest(
  model: string,
  request: AgentModelSessionRequest,
  input: ResponseInputItem[],
  hasToolResults: boolean,
): ResponseCreateParamsStreaming {
  const requiredToolName = hasToolResults ? undefined : request.requiredToolName;
  const tools = requiredToolName
    ? request.tools.filter((tool) => tool.name === requiredToolName)
    : request.tools;

  return {
    stream: true,
    store: false,
    model,
    instructions: request.system.map((block) => block.text).join("\n\n"),
    input,
    max_output_tokens: request.maxOutputTokens,
    parallel_tool_calls: !request.disableParallelToolCalls,
    ...(requiredToolName ? { reasoning: { effort: "none" as const } } : {}),
    tools: tools.map(toResponseTool),
    tool_choice: requiredToolName ? { type: "function", name: requiredToolName } : "auto",
  };
}

function toResponseTool(tool: AgentModelSessionRequest["tools"][number]): FunctionTool {
  return {
    type: "function",
    name: tool.name,
    description: tool.description,
    parameters: tool.inputSchema,
    strict: false,
  };
}

function withTurnInput(
  input: ResponseInputItem[],
  toolResults: AgentModelToolResult[] | undefined,
  userMessage: string | undefined,
  userMessages: AgentTextMessage[] | undefined,
): ResponseInputItem[] {
  const next = input.slice();
  next.push(
    ...(toolResults ?? []).map((result) => ({
      type: "function_call_output" as const,
      call_id: result.toolCallId,
      output: result.content,
    })),
  );
  if (userMessage) next.push({ role: "user", content: userMessage });
  next.push(...(userMessages ?? []).map(toResponseMessage));
  return next;
}

function extractToolCalls(response: Response): AgentModelToolCall[] {
  return response.output
    .filter((item) => item.type === "function_call")
    .map((item) => ({
      toolCallId: item.call_id,
      name: item.name,
      input: parseToolInput(item.arguments),
    }));
}

function toContinuationItems(output: ResponseOutputItem[]): ResponseInputItem[] {
  return output.filter(
    (
      item,
    ): item is Extract<ResponseOutputItem, { type: "message" | "function_call" | "reasoning" }> =>
      item.type === "message" || item.type === "function_call" || item.type === "reasoning",
  );
}

function parseToolInput(argumentsJson: string): unknown {
  try {
    return JSON.parse(argumentsJson);
  } catch {
    return argumentsJson;
  }
}

function normalizeUsage(usage: Response["usage"]): AgentModelUsage | null {
  if (!usage) return null;
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadInputTokens: usage.input_tokens_details.cached_tokens,
    cacheWriteInputTokens: usage.input_tokens_details.cache_write_tokens,
  };
}

function normalizeFinishReason(response: Response, hasToolCalls: boolean): AgentModelFinishReason {
  if (hasToolCalls) return "tool_calls";
  if (response.incomplete_details?.reason === "max_output_tokens") return "max_tokens";
  if (response.status === "completed") return "stop";
  return "other";
}

function getProviderFinishReason(response: Response): string {
  return response.incomplete_details?.reason ?? response.status ?? "unknown";
}

function createAbortError(): Error {
  const error = new Error("Agent model turn aborted");
  error.name = "AbortError";
  return error;
}
