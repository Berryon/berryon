/**
 * Stream Turn Executor
 * Executes a single LLM turn: streams response, parses messages + tool_use,
 * emits SSE events, executes server-side tool actions.
 */

import { createHash } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import type { TextBlockParam } from "@anthropic-ai/sdk/resources/messages/messages";
import { appLogger } from "../../lib/logger";
import type { TurnLog } from "./agent-logger";
import type {
  EmitActionContext,
  ToolConfirmationRequest,
  ToolExecutionStatus,
} from "./emit-action";
import { emitToolAction } from "./emit-action";
import { buildToolConfirmationRequest } from "./tool-confirmation";
import { getAgentToolDefinition, shouldDisableParallelToolUse } from "./tool-registry";
import type { ToolUseAction } from "./tool-result";
import { extractMessagePayload, parseMessages } from "./xml-parser";

const MAX_TOKENS = 8192;
const streamLogger = appLogger.child({ component: "agent-stream-turn" });
const TOOL_ONLY_FALLBACK_MESSAGES: Record<string, string> = {
  arrange_shapes: "I'll arrange the canvas elements.",
  create_character: "I'll create a character.",
  create_script: "I'll create a script.",
  delete_shape: "I'll delete the element.",
  generate_image: "I'll generate an image.",
  generate_video: "I'll generate a video.",
  move_shape: "I'll move the element.",
  select_shape: "I'll select the element.",
  update_script: "I'll update the script.",
};

export type SSEStream = {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
  /** True if client has disconnected */
  aborted: boolean;
};

export interface TurnResult {
  shouldContinue: boolean;
  messageTexts: string[];
  extraTexts: string[];
  /** Collected text from text blocks (contains XML) */
  rawText: string;
  /** Tool use blocks that need tool_result in next turn */
  toolUseBlocks: ToolUseAction[];
  /** Execution statuses returned by registry tool handlers */
  toolStatuses: ToolExecutionStatus[];
  /** Pending confirmations that intentionally blocked tool execution */
  confirmationRequests: ToolConfirmationRequest[];
  /** Complete assistant content from Anthropic MessageStream.finalMessage(), with stream fallback */
  assistantContent: Anthropic.ContentBlockParam[];
  /** Persistable copy of the final Anthropic message content */
  messageContent: unknown[];
  /** Provider usage from the final message when available */
  usage: Record<string, unknown> | null;
  /** Stable hash of the provider request context for this turn */
  requestHash: string;
  /** Thinking blocks to round-trip in assistant messages (required by some providers) */
  thinkingBlocks: string[];
  /** Logging data for this turn */
  turnLogData: Omit<TurnLog, "sessionId" | "turnIndex" | "timestamp" | "anomalies">;
}

/**
 * Execute a single LLM turn: stream response, parse messages + tool_use,
 * emit SSE events, execute server-side tool actions.
 *
 * @param abortSignal - Signal to abort LLM stream when client disconnects
 */
export async function streamAndEmitTurn(
  client: Anthropic,
  modelName: string,
  systemBlocks: TextBlockParam[],
  turnMessages: Array<{
    role: "user" | "assistant";
    content: string | Anthropic.ContentBlockParam[];
  }>,
  stream: SSEStream,
  ctx: EmitActionContext,
  tools: Anthropic.Tool[],
  abortSignal?: AbortSignal,
): Promise<TurnResult> {
  const extraMessageTexts: string[] = [];
  const turnCtx: EmitActionContext = { ...ctx, extraMessageTexts };

  // Collect text, tool_use, and thinking blocks from the stream
  let fullText = "";
  const toolUseBlocks: ToolUseAction[] = [];
  let currentToolName = "";
  let currentToolId = "";
  let currentToolInput = "";
  let stopReason = "";

  // Track thinking blocks for providers that require full content round-trip (e.g. MiniMax)
  let currentThinkingText = "";
  let insideThinking = false;
  const thinkingBlocks: string[] = [];

  // Streaming XML filter: only emit text inside <message> tags
  let insideMessage = false;
  let everEnteredMessage = false;
  let tagBuffer = "";
  let streamingPlainText = false;

  const llmStart = performance.now();
  let llmFirstChunk: number | null = null;

  const toolChoice = shouldDisableParallelToolUse(tools)
    ? { type: "auto" as const, disable_parallel_tool_use: true }
    : { type: "auto" as const };
  const providerRequest = {
    model: modelName,
    max_tokens: MAX_TOKENS,
    system: systemBlocks,
    messages: turnMessages as Anthropic.MessageParam[],
    tools,
    tool_choice: toolChoice,
  };
  const requestHash = hashProviderRequest(providerRequest);
  const messageStream = client.messages.stream(providerRequest);

  // Wire up client disconnect to abort LLM stream
  let abortHandler: (() => void) | undefined;
  if (abortSignal) {
    abortHandler = () => {
      streamLogger.info(
        { requestHash, model: modelName },
        "client disconnected, aborting llm stream",
      );
      messageStream.abort();
    };
    if (abortSignal.aborted) {
      // Already aborted before we started
      messageStream.abort();
    } else {
      abortSignal.addEventListener("abort", abortHandler, { once: true });
    }
  }

  try {
    for await (const event of messageStream) {
      // Check if aborted mid-stream (defensive, stream should already be aborted)
      if (abortSignal?.aborted || stream.aborted) {
        streamLogger.info({ requestHash, model: modelName }, "detected abort during llm stream");
        break;
      }

      if (!llmFirstChunk) {
        llmFirstChunk = performance.now();
        streamLogger.debug(
          { requestHash, model: modelName, ttfcMs: Math.round(llmFirstChunk - llmStart) },
          "llm first chunk received",
        );
      }
      if (event.type === "content_block_start") {
        if (event.content_block.type === "tool_use") {
          currentToolName = event.content_block.name;
          currentToolId = event.content_block.id;
          currentToolInput = "";
        } else if (event.content_block.type === "thinking") {
          insideThinking = true;
          currentThinkingText = "";
        }
      } else if (event.type === "content_block_delta") {
        if (event.delta.type === "thinking_delta") {
          currentThinkingText += (event.delta as { thinking: string }).thinking;
        } else if (event.delta.type === "text_delta") {
          const chunk = event.delta.text;
          fullText += chunk;

          if (streamingPlainText) {
            await stream.writeSSE({
              event: "message_delta",
              data: JSON.stringify({ text: chunk }),
            });
            continue;
          }

          const plainText = fullText.trimStart();
          if (
            !insideMessage &&
            !everEnteredMessage &&
            !tagBuffer &&
            plainText &&
            !plainText.startsWith("<")
          ) {
            streamingPlainText = true;
            await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
            await stream.writeSSE({
              event: "message_delta",
              data: JSON.stringify({ text: plainText }),
            });
            continue;
          }

          // Stream only content inside <message>...</message> to the client.
          // Process char-by-char to handle tags split across chunks, batch output.
          let pendingText = "";
          for (const ch of chunk) {
            if (ch === "<") {
              // Flush pending text before entering a tag
              if (pendingText && insideMessage) {
                await stream.writeSSE({
                  event: "message_delta",
                  data: JSON.stringify({ text: pendingText }),
                });
                pendingText = "";
              }
              tagBuffer = "<";
            } else if (tagBuffer) {
              tagBuffer += ch;
              if (ch === ">") {
                if (tagBuffer === "<message>") {
                  insideMessage = true;
                  everEnteredMessage = true;
                  await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
                } else if (tagBuffer === "</message>") {
                  insideMessage = false;
                  await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
                }
                tagBuffer = "";
              }
            } else if (insideMessage) {
              pendingText += ch;
            }
          }
          // Flush remaining text from this chunk
          if (pendingText) {
            await stream.writeSSE({
              event: "message_delta",
              data: JSON.stringify({ text: pendingText }),
            });
          }
        } else if (event.delta.type === "input_json_delta") {
          currentToolInput += event.delta.partial_json;
        }
      } else if (event.type === "content_block_stop") {
        if (insideThinking) {
          if (currentThinkingText) {
            thinkingBlocks.push(currentThinkingText);
          }
          insideThinking = false;
          currentThinkingText = "";
        } else if (currentToolName && currentToolId) {
          try {
            const input = currentToolInput ? JSON.parse(currentToolInput) : {};
            toolUseBlocks.push({
              toolUseId: currentToolId,
              name: currentToolName,
              input,
            });
          } catch {
            streamLogger.warn(
              {
                requestHash,
                model: modelName,
                toolName: currentToolName,
                inputPreview: currentToolInput.slice(0, 200),
              },
              "failed to parse tool input",
            );
          }
          currentToolName = "";
          currentToolId = "";
          currentToolInput = "";
        }
      } else if (event.type === "message_delta") {
        stopReason = (event as { delta: { stop_reason?: string } }).delta.stop_reason || "";
      }
    }
  } finally {
    if (abortSignal && abortHandler) {
      abortSignal.removeEventListener("abort", abortHandler);
    }
  }

  const llmEnd = performance.now();
  const messageStreamWithFinal = messageStream as {
    finalMessage?: () => Promise<Anthropic.Message>;
  };
  const finalMessage =
    !abortSignal?.aborted && !stream.aborted && messageStreamWithFinal.finalMessage
      ? await messageStreamWithFinal.finalMessage()
      : null;
  const fallbackAssistantContent = buildFallbackAssistantContent(
    thinkingBlocks,
    fullText,
    toolUseBlocks,
  );
  const assistantContent =
    finalMessage?.content && finalMessage.content.length > 0
      ? (finalMessage.content as unknown as Anthropic.ContentBlockParam[])
      : fallbackAssistantContent;
  const messageContent =
    finalMessage?.content && finalMessage.content.length > 0
      ? (finalMessage.content as unknown[])
      : (assistantContent as unknown[]);
  const finalStopReason = finalMessage?.stop_reason ?? stopReason;
  const usage = finalMessage?.usage
    ? (finalMessage.usage as unknown as Record<string, unknown>)
    : null;

  // Parse messages from text (only <message> tags)
  const messages = parseMessages(fullText);
  const messageTexts = messages.map((m) => m.text);
  const outsideMessageText = extractMessagePayload(fullText).outsideText;

  if (streamingPlainText) {
    await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
  }

  // Fallback: if LLM didn't use <message> tags, emit raw text as message
  // Strip any residual XML-like tags to avoid leaking markup
  if (!everEnteredMessage && fullText.trim()) {
    const cleanText = fullText.replace(/<\/?[a-z_]+[^>]*>/gi, "").trim();
    if (cleanText) {
      if (!streamingPlainText) {
        await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
        await stream.writeSSE({
          event: "message_delta",
          data: JSON.stringify({ text: cleanText }),
        });
        await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
      }
      messageTexts.push(cleanText);
    }
  }

  // Provider responses are not always well-formed: some models put only the first sentence
  // inside <message> and continue the actual answer outside the tag. Do not silently drop it.
  if (everEnteredMessage && outsideMessageText) {
    await stream.writeSSE({
      event: "message_delta",
      data: JSON.stringify({ text: outsideMessageText }),
    });
    messageTexts.push(outsideMessageText);
  }

  if (messageTexts.length === 0 && toolUseBlocks.length > 0) {
    const fallback = buildToolOnlyFallbackMessage(toolUseBlocks);
    await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
    await stream.writeSSE({ event: "message_delta", data: JSON.stringify({ text: fallback }) });
    await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
    messageTexts.push(fallback);
  }

  // All tool_use blocks are real actions — emit each one
  const toolStatuses: ToolExecutionStatus[] = [];
  const confirmationRequests: ToolConfirmationRequest[] = [];
  for (const tool of toolUseBlocks) {
    const confirmationRequest = buildToolConfirmationRequest(tool, {
      generationOverrides: turnCtx.generationOverrides,
    });
    if (confirmationRequest) {
      const definition = getAgentToolDefinition(tool.name);
      confirmationRequests.push(confirmationRequest);
      toolStatuses.push({
        toolCallId: tool.toolUseId,
        toolName: tool.name,
        status: "pending",
        labelKey: definition?.renderHint.labelKey,
        mutatesCanvas: definition?.mutatesCanvas,
        costsCredits: definition?.costsCredits,
        requiresConfirmation: true,
      });
      turnCtx.extraMessageTexts.push(
        `[${tool.name}] Waiting for user confirmation (${confirmationRequest.confirmationId}).`,
      );
      continue;
    }
    toolStatuses.push(await emitToolAction(tool, stream, turnCtx));
  }

  const hasSubmittedAsyncGenerationTask = toolStatuses.some(
    (status) => status.status === "pending" && Boolean(status.generationTask),
  );

  // Flow control: continue only for synchronous tool results. Async generation tasks are
  // represented by generation_task segments and complete outside the current LLM turn.
  const shouldContinue =
    confirmationRequests.length === 0 &&
    !hasSubmittedAsyncGenerationTask &&
    finalStopReason === "tool_use" &&
    toolUseBlocks.length > 0;

  streamLogger.info(
    {
      requestHash,
      model: modelName,
      totalMs: Math.round(llmEnd - llmStart),
      ttfcMs: llmFirstChunk ? Math.round(llmFirstChunk - llmStart) : null,
      toolNames: toolUseBlocks.map((t) => t.name),
      stopReason: finalStopReason,
      shouldContinue,
      hasMessageTag: everEnteredMessage,
      rawTextChars: fullText.length,
      messageCount: turnMessages.length,
      toolCount: tools.length,
      asyncGenerationSubmitted: hasSubmittedAsyncGenerationTask,
    },
    "agent llm turn completed",
  );
  streamLogger.debug({ requestHash, model: modelName, rawText: fullText }, "agent llm raw text");

  const turnLogData: TurnResult["turnLogData"] = {
    model: modelName,
    systemPromptChars: systemBlocks.reduce((n, b) => n + b.text.length, 0),
    messageCount: turnMessages.length,
    toolCount: tools.length,
    rawText: fullText,
    stopReason: finalStopReason,
    ttfcMs: llmFirstChunk ? llmFirstChunk - llmStart : null,
    totalMs: llmEnd - llmStart,
    hasMessageTag: everEnteredMessage,
    toolUseBlocks: toolUseBlocks.map((t) => ({ name: t.name, inputKeys: Object.keys(t.input) })),
    toolStatuses: toolStatuses.map((status) => ({
      name: status.toolName,
      status: status.status,
      taskId: status.taskId,
      hasGenerationTask: Boolean(status.generationTask),
      error: status.error,
    })),
    shouldContinue,
  };

  return {
    shouldContinue,
    messageTexts,
    extraTexts: extraMessageTexts,
    rawText: fullText,
    toolUseBlocks,
    toolStatuses,
    confirmationRequests,
    assistantContent,
    messageContent,
    usage,
    requestHash,
    thinkingBlocks,
    turnLogData,
  };
}

function hashProviderRequest(request: unknown): string {
  return createHash("sha256").update(stableStringify(request)).digest("hex");
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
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

function buildFallbackAssistantContent(
  thinkingBlocks: string[],
  rawText: string,
  toolUseBlocks: ToolUseAction[],
): Anthropic.ContentBlockParam[] {
  const assistantContent: Anthropic.ContentBlockParam[] = [];
  for (const thinking of thinkingBlocks) {
    assistantContent.push({ type: "thinking", thinking } as Anthropic.ContentBlockParam);
  }
  if (rawText) {
    assistantContent.push({ type: "text", text: rawText });
  }
  for (const tool of toolUseBlocks) {
    assistantContent.push({
      type: "tool_use",
      id: tool.toolUseId,
      name: tool.name,
      input: tool.input,
    });
  }
  return assistantContent;
}

function buildToolOnlyFallbackMessage(toolUseBlocks: ToolUseAction[]): string {
  if (toolUseBlocks.length === 1) {
    return TOOL_ONLY_FALLBACK_MESSAGES[toolUseBlocks[0].name] ?? "I'll run this action.";
  }
  return "I'll run these canvas actions.";
}
