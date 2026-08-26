import { createHash } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { toAnthropicTools } from "./anthropic-tools";
import type {
  AgentModelAdapter,
  AgentModelCompletion,
  AgentModelFinishReason,
  AgentModelSession,
  AgentModelSessionRequest,
  AgentModelToolCall,
  AgentModelToolResult,
  AgentModelTurn,
  AgentModelUsage,
} from "./types";

interface AnthropicMessageStream extends AsyncIterable<Anthropic.MessageStreamEvent> {}

export interface AnthropicMessagesClient {
  messages: {
    create: (
      request: Anthropic.MessageCreateParamsStreaming,
      options?: { signal?: AbortSignal },
    ) => PromiseLike<AnthropicMessageStream>;
  };
}

interface CreateAnthropicMessagesAdapterInput {
  client: AnthropicMessagesClient;
  model: string;
  provider?: string;
}

interface SessionState {
  request: AgentModelSessionRequest;
  messages: Anthropic.MessageParam[];
  active: boolean;
}

interface StreamUsageSnapshot {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

type StreamBlock =
  | { type: "text"; text: string }
  | { type: "thinking"; thinking: string; signature: string }
  | { type: "redacted_thinking"; data: string }
  | { type: "tool_use"; id: string; name: string; input: unknown; inputJson: string };

export function createAnthropicMessagesAdapter({
  client,
  model,
  provider = "anthropic",
}: CreateAnthropicMessagesAdapterInput): AgentModelAdapter {
  return {
    identity: { provider, protocol: "anthropic-messages", model },
    createSession(request) {
      return createSession(client, model, request);
    },
  };
}

function createSession(
  client: AnthropicMessagesClient,
  model: string,
  request: AgentModelSessionRequest,
): AgentModelSession {
  const state: SessionState = {
    request,
    messages: request.initialMessages.map(toAnthropicMessage),
    active: false,
  };

  return {
    streamTurn(input) {
      if (state.active) {
        throw new Error("An agent model session cannot stream concurrent turns");
      }
      state.active = true;
      const turn = createTurn((emitText) =>
        executeTurn(
          client,
          model,
          state,
          input.toolResults,
          input.userMessage,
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

function toAnthropicMessage(
  message: AgentModelSessionRequest["initialMessages"][number],
): Anthropic.MessageParam {
  if (typeof message.content === "string") {
    return { role: message.role, content: message.content };
  }
  return {
    role: message.role,
    content: message.content.map((block) => {
      if (block.type === "text") return { type: "text", text: block.text };
      const dataImage = parseDataImageUrl(block.url);
      if (dataImage) {
        return {
          type: "image",
          source: { type: "base64", media_type: dataImage.mediaType, data: dataImage.data },
        };
      }
      return { type: "image", source: { type: "url", url: block.url } };
    }),
  };
}

function parseDataImageUrl(url: string): {
  mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  data: string;
} | null {
  const match = /^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!match) return null;
  return {
    mediaType: match[1] as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
    data: match[2],
  };
}

function createTurn(
  execute: (emitText: (text: string) => void) => Promise<AgentModelCompletion>,
): AgentModelTurn {
  const queued: Array<{ type: "text_delta"; text: string }> = [];
  let wakeConsumer: (() => void) | undefined;
  let complete = false;
  let failed = false;
  let failure: unknown;
  let iteratorCreated = false;

  const completion = execute((text) => {
    queued.push({ type: "text_delta", text });
    wakeConsumer?.();
    wakeConsumer = undefined;
  }).then(
    (result) => {
      complete = true;
      wakeConsumer?.();
      wakeConsumer = undefined;
      return result;
    },
    (error: unknown) => {
      failed = true;
      failure = error;
      wakeConsumer?.();
      wakeConsumer = undefined;
      throw error;
    },
  );
  void completion.catch(() => undefined);

  return {
    final: () => completion,
    [Symbol.asyncIterator]() {
      if (iteratorCreated) throw new Error("An agent model turn can only be consumed once");
      iteratorCreated = true;
      return {
        async next() {
          while (queued.length === 0 && !complete && !failed) {
            await new Promise<void>((resolve) => {
              wakeConsumer = resolve;
            });
          }
          const delta = queued.shift();
          if (delta) return { done: false as const, value: delta };
          if (failed) throw failure;
          return { done: true as const, value: undefined };
        },
      };
    },
  };
}

async function executeTurn(
  client: AnthropicMessagesClient,
  model: string,
  state: SessionState,
  toolResults: AgentModelToolResult[] | undefined,
  userMessage: string | undefined,
  signal: AbortSignal | undefined,
  emitText: (text: string) => void,
): Promise<AgentModelCompletion> {
  const turnMessages = withTurnInput(state.messages, toolResults, userMessage);
  const providerRequest = buildProviderRequest(
    model,
    state.request,
    turnMessages,
    Boolean(toolResults?.length),
  );
  const requestHash = hashProviderRequest(providerRequest);
  const startedAt = performance.now();
  let firstChunkAt: number | null = null;
  const blocks = new Map<number, StreamBlock>();
  const streamUsage: StreamUsageSnapshot = {};
  let hasStreamUsage = false;
  let providerFinishReason: string | undefined;
  const providerAbortController = new AbortController();
  const abortHandler = () => providerAbortController.abort();

  if (signal?.aborted) {
    providerAbortController.abort();
  } else {
    signal?.addEventListener("abort", abortHandler, { once: true });
  }

  try {
    try {
      const messageStream = await client.messages.create(providerRequest, {
        signal: providerAbortController.signal,
      });
      if (!providerAbortController.signal.aborted) {
        for await (const event of messageStream) {
          if (firstChunkAt === null) firstChunkAt = performance.now();
          if (providerAbortController.signal.aborted) break;
          if (event.type === "message_start") {
            hasStreamUsage = mergeUsage(streamUsage, event.message.usage) || hasStreamUsage;
          } else if (event.type === "message_delta") {
            providerFinishReason = event.delta.stop_reason ?? providerFinishReason;
            hasStreamUsage = mergeUsage(streamUsage, event.usage) || hasStreamUsage;
          } else if (event.type === "content_block_start") {
            const block = createStreamBlock(event.content_block);
            if (block) blocks.set(event.index, block);
          } else if (event.type === "content_block_delta") {
            applyBlockDelta(blocks.get(event.index), event.delta);
            if (event.delta.type === "text_delta") emitText(event.delta.text);
          }
        }
      }
    } catch (error) {
      if (!providerAbortController.signal.aborted) throw error;
    }
  } finally {
    signal?.removeEventListener("abort", abortHandler);
  }

  const aborted = providerAbortController.signal.aborted;
  if (aborted) throw createAbortError();
  const assistantContent = buildFallbackContent(blocks);

  state.messages = turnMessages;
  if (assistantContent.length > 0) {
    state.messages = [
      ...state.messages,
      {
        role: "assistant",
        content: assistantContent as unknown as Anthropic.ContentBlockParam[],
      },
    ];
  }

  const usage = hasStreamUsage ? normalizeUsage(streamUsage) : null;
  const finishedAt = performance.now();
  const toolCalls = extractToolCalls(assistantContent);

  return {
    finishReason: normalizeFinishReason(providerFinishReason, toolCalls.length > 0),
    ...(providerFinishReason ? { providerFinishReason } : {}),
    toolCalls,
    usage,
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
  messages: Anthropic.MessageParam[],
  hasToolResults: boolean,
): Anthropic.MessageCreateParamsStreaming {
  return {
    stream: true,
    model,
    max_tokens: request.maxOutputTokens,
    system: request.system.map((block) => ({
      type: "text",
      text: block.text,
      ...(block.cacheHint === "ephemeral" ? { cache_control: { type: "ephemeral" as const } } : {}),
    })),
    messages: messages.slice(),
    tools: toAnthropicTools(
      request.requiredToolName && !hasToolResults
        ? request.tools.filter((tool) => tool.name === request.requiredToolName)
        : request.tools,
    ),
    tool_choice: buildToolChoice(request, hasToolResults),
  };
}

function buildToolChoice(
  request: AgentModelSessionRequest,
  hasToolResults: boolean,
): Anthropic.MessageCreateParamsStreaming["tool_choice"] {
  if (request.requiredToolName && !hasToolResults) {
    return { type: "tool", name: request.requiredToolName };
  }
  if (request.disableParallelToolCalls) {
    return { type: "auto", disable_parallel_tool_use: true };
  }
  return { type: "auto" };
}

function withTurnInput(
  messages: Anthropic.MessageParam[],
  toolResults: AgentModelToolResult[] | undefined,
  userMessage: string | undefined,
): Anthropic.MessageParam[] {
  if ((!toolResults || toolResults.length === 0) && !userMessage) return messages.slice();
  if (toolResults && toolResults.length > 0) {
    return [
      ...messages,
      {
        role: "user",
        content: toolResults.map((result) => ({
          type: "tool_result",
          tool_use_id: result.toolCallId,
          content: result.content,
          is_error: result.isError,
        })),
      },
    ];
  }
  return [
    ...messages,
    {
      role: "user",
      content: userMessage ?? "",
    },
  ];
}

function createStreamBlock(block: Anthropic.ContentBlock): StreamBlock | null {
  if (block.type === "text") return { type: "text", text: block.text };
  if (block.type === "thinking") {
    return { type: "thinking", thinking: block.thinking, signature: block.signature };
  }
  if (block.type === "redacted_thinking") {
    return { type: "redacted_thinking", data: block.data };
  }
  if (block.type === "tool_use") {
    return {
      type: "tool_use",
      id: block.id,
      name: block.name,
      input: block.input,
      inputJson: "",
    };
  }
  return null;
}

function applyBlockDelta(block: StreamBlock | undefined, delta: Anthropic.RawContentBlockDelta) {
  if (!block) return;
  if (block.type === "text" && delta.type === "text_delta") {
    block.text += delta.text;
  } else if (block.type === "thinking" && delta.type === "thinking_delta") {
    block.thinking += delta.thinking;
  } else if (block.type === "thinking" && delta.type === "signature_delta") {
    block.signature = delta.signature;
  } else if (block.type === "tool_use" && delta.type === "input_json_delta") {
    block.inputJson += delta.partial_json;
  }
}

function buildFallbackContent(blocks: Map<number, StreamBlock>): Anthropic.ContentBlock[] {
  return [...blocks.entries()]
    .sort(([leftIndex], [rightIndex]) => leftIndex - rightIndex)
    .map(([, block]) => {
      if (block.type === "text") {
        return { type: "text", text: block.text, citations: null } as Anthropic.TextBlock;
      }
      if (block.type === "thinking") {
        return {
          type: "thinking",
          thinking: block.thinking,
          signature: block.signature,
        } as Anthropic.ThinkingBlock;
      }
      if (block.type === "redacted_thinking") {
        return { type: "redacted_thinking", data: block.data };
      }
      return {
        type: "tool_use",
        id: block.id,
        name: block.name,
        input: parseToolInput(block),
      } as Anthropic.ToolUseBlock;
    });
}

function parseToolInput(block: Extract<StreamBlock, { type: "tool_use" }>): unknown {
  if (!block.inputJson) return block.input;
  try {
    return JSON.parse(block.inputJson);
  } catch {
    return block.inputJson;
  }
}

function extractToolCalls(content: Anthropic.ContentBlock[]): AgentModelToolCall[] {
  return content
    .filter((block): block is Anthropic.ToolUseBlock => block.type === "tool_use")
    .map((block) => ({ toolCallId: block.id, name: block.name, input: block.input }));
}

function mergeUsage(target: StreamUsageSnapshot, source: StreamUsageSnapshot | undefined): boolean {
  if (!source) return false;
  let changed = false;
  for (const key of [
    "input_tokens",
    "output_tokens",
    "cache_read_input_tokens",
    "cache_creation_input_tokens",
  ] as const) {
    const value = source[key];
    if (typeof value === "number") {
      target[key] = value;
      changed = true;
    }
  }
  return changed;
}

function normalizeUsage(source: StreamUsageSnapshot): AgentModelUsage {
  return {
    ...(typeof source.input_tokens === "number" ? { inputTokens: source.input_tokens } : {}),
    ...(typeof source.output_tokens === "number" ? { outputTokens: source.output_tokens } : {}),
    ...(typeof source.cache_read_input_tokens === "number"
      ? { cacheReadInputTokens: source.cache_read_input_tokens }
      : {}),
    ...(typeof source.cache_creation_input_tokens === "number"
      ? { cacheWriteInputTokens: source.cache_creation_input_tokens }
      : {}),
  };
}

function normalizeFinishReason(
  reason: string | undefined,
  hasToolCalls: boolean,
): AgentModelFinishReason {
  if (reason === "end_turn" || reason === "stop_sequence") return "stop";
  if (reason === "tool_use") return "tool_calls";
  if (reason === "max_tokens") return "max_tokens";
  if (!reason && hasToolCalls) return "tool_calls";
  return "other";
}

function createAbortError(): Error {
  const error = new Error("Agent model turn aborted");
  error.name = "AbortError";
  return error;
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
