import type Anthropic from "@anthropic-ai/sdk";
import type { TextBlockParam } from "@anthropic-ai/sdk/resources/messages/messages";
import type {
  AgentEvent,
  AgentMessageBrandKitSegment,
  AgentMessageSegment,
  AgentRunStatus,
  AgentRunTerminalStatus,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRuns, agentSteps } from "../../db/schema";
import { appLogger } from "../../lib/logger";
import { type TurnLog, createTurnLog, writeSessionLog } from "./agent-logger";
import { buildCanvasChangePayload } from "./canvas-change-events";
import { type ContextBudgetTelemetry, buildStepUsage } from "./context-budget";
import type {
  EmitActionContext,
  GenerationOverrides,
  ToolConfirmationRequest,
  ToolExecutionStatus,
} from "./emit-action";
import { buildProtocolCorrectionContent } from "./protocol-guard";
import { type SSEStream, type TurnResult, streamAndEmitTurn } from "./stream-turn";
import { getAgentToolDefinition } from "./tool-registry";
import { type ToolUseAction, buildToolResult } from "./tool-result";
import { buildAssistantActionSegments } from "./turn-content";

const MAX_TURNS = 20;
const runtimeLogger = appLogger.child({ component: "agent-runtime" });

type AgentEventPayload<TType extends AgentEvent["type"]> = Extract<
  AgentEvent,
  { type: TType }
>["payload"];
type AgentRuntimeStream = SSEStream & { onAbort: (callback: () => void) => void };
interface RunAgentRuntimeParams {
  stream: AgentRuntimeStream;
  client: Anthropic;
  modelName: string;
  systemBlocks: TextBlockParam[];
  initialMessages: Array<{
    role: "user" | "assistant";
    content: string | Anthropic.ContentBlockParam[];
  }>;
  tools: Anthropic.Tool[];
  runId: string;
  userMessageId?: string;
  projectId: string;
  userId: string;
  userMessage: string;
  aiService: EmitActionContext["aiService"];
  generationOverrides?: GenerationOverrides;
  referenceImages?: string[];
  brandContext?: EmitActionContext["brandContext"];
  brandKitSnapshot?: AgentMessageBrandKitSegment;
  moodboardContext?: EmitActionContext["moodboardContext"];
  contextBudget?: ContextBudgetTelemetry;
}
export async function writeAgentEvent<TType extends AgentEvent["type"]>(
  runId: string,
  projectId: string,
  userId: string,
  type: TType,
  payload: AgentEventPayload<TType>,
) {
  await db.insert(agentEvents).values({ runId, projectId, userId, type, payload });
}
async function writeAgentTextEvents(
  runId: string,
  projectId: string,
  userId: string,
  role: "user" | "assistant",
  texts: string[],
) {
  if (texts.length === 0) return;

  await db.insert(agentEvents).values(
    texts.map((text) => ({
      runId,
      projectId,
      userId,
      type: "text_segment" as const,
      payload: { role, text },
    })),
  );
}
async function writeAgentToolCallEvents(
  runId: string,
  projectId: string,
  userId: string,
  tools: ToolUseAction[],
) {
  if (tools.length === 0) return;

  await db.insert(agentEvents).values(
    tools.map((tool) => {
      const definition = getAgentToolDefinition(tool.name);
      return {
        runId,
        projectId,
        userId,
        type: "tool_call" as const,
        payload: {
          toolCallId: tool.toolUseId,
          toolName: tool.name,
          labelKey: definition?.renderHint.labelKey,
          input: tool.input,
          mutatesCanvas: definition?.mutatesCanvas,
          costsCredits: definition?.costsCredits,
          requiresConfirmation: definition?.requiresConfirmation,
        },
      };
    }),
  );
}

async function writeAgentToolStatusEvents(
  runId: string,
  projectId: string,
  userId: string,
  statuses: ToolExecutionStatus[],
) {
  if (statuses.length === 0) return;

  await db.insert(agentEvents).values(
    statuses.map((status) => ({
      runId,
      projectId,
      userId,
      type: "tool_status" as const,
      payload: {
        toolCallId: status.toolCallId,
        toolName: status.toolName,
        status: status.status,
        labelKey: status.labelKey,
        error: status.error,
        taskId: status.taskId,
        mutatesCanvas: status.mutatesCanvas,
        costsCredits: status.costsCredits,
        requiresConfirmation: status.requiresConfirmation,
      },
    })),
  );
}

async function writeAgentCanvasChangeEvents(
  runId: string,
  projectId: string,
  userId: string,
  turnResult: TurnResult,
) {
  const statusByToolCallId = new Map(
    turnResult.toolStatuses.map((status) => [status.toolCallId, status] as const),
  );
  const payloads = turnResult.toolUseBlocks
    .map((tool) => buildCanvasChangePayload(tool, statusByToolCallId.get(tool.toolUseId)))
    .filter((payload): payload is AgentEventPayload<"canvas_change"> => Boolean(payload));

  if (payloads.length === 0) return;

  await db.insert(agentEvents).values(
    payloads.map((payload) => ({
      runId,
      projectId,
      userId,
      type: "canvas_change" as const,
      payload,
    })),
  );
}

async function writeAgentConfirmationRequestEvents(
  runId: string,
  projectId: string,
  userId: string,
  requests: ToolConfirmationRequest[],
) {
  if (requests.length === 0) return;

  await db.insert(agentEvents).values(
    requests.map((request) => ({
      runId,
      projectId,
      userId,
      type: "confirmation_request" as const,
      payload: {
        confirmationId: request.confirmationId,
        status: "pending" as const,
        toolCallId: request.toolCallId,
        toolName: request.toolName,
        toolInput: request.toolInput,
        generationOverrides: request.generationOverrides,
        title: request.title,
        message: request.message,
        confirmLabel: request.confirmLabel,
        cancelLabel: request.cancelLabel,
        destructive: request.destructive,
        estimatedCredits: request.estimatedCredits,
        estimatedCreditsRange: request.estimatedCreditsRange,
        costEstimateKind: request.costEstimateKind,
      },
    })),
  );
}

export async function runAgentRuntime({
  stream,
  client,
  modelName,
  systemBlocks,
  initialMessages,
  tools,
  runId,
  userMessageId,
  projectId,
  userId,
  userMessage,
  aiService,
  generationOverrides,
  referenceImages,
  brandContext,
  brandKitSnapshot,
  moodboardContext,
  contextBudget,
}: RunAgentRuntimeParams): Promise<void> {
  const sessionId = projectId;
  const startedAt = new Date().toISOString();
  const sessionStart = performance.now();
  const logCtx = { sessionId, runId, projectId };
  const turnLogs: TurnLog[] = [];
  const allMessageTexts: string[] = [];
  const assistantSegments: AgentMessageSegment[] = [];
  let sessionError: string | undefined;
  let finalRunStatus: Extract<AgentRunStatus, "completed" | "waiting_for_confirmation"> =
    "completed";
  let protocolRetryUsed = false;
  const clientAbort = new AbortController();
  stream.onAbort(() => {
    runtimeLogger.info(logCtx, "sse stream aborted by client");
    clientAbort.abort();
  });

  try {
    if (brandKitSnapshot) {
      await stream.writeSSE({
        event: "brand_context",
        data: JSON.stringify(brandKitSnapshot),
      });
    }

    const emitCtx: EmitActionContext = {
      aiService,
      userId,
      projectId,
      extraMessageTexts: [],
      generationOverrides,
      referenceImages,
      brandContext,
      moodboardContext,
    };

    let currentMessages = initialMessages.map((message) => ({ ...message }));

    for (let turn = 0; turn < MAX_TURNS; turn++) {
      if (clientAbort.signal.aborted) {
        runtimeLogger.info({ ...logCtx, turn }, "client disconnected, stopping multi-turn loop");
        break;
      }

      runtimeLogger.debug({ ...logCtx, turn }, "agent turn started");
      const turnResult = await streamAndEmitTurn(
        client,
        modelName,
        systemBlocks,
        currentMessages,
        stream,
        emitCtx,
        tools,
        clientAbort.signal,
      );
      turnLogs.push(createTurnLog(sessionId, turn, turnResult.turnLogData));

      await db.insert(agentSteps).values({
        runId,
        turnIndex: turn,
        provider: "anthropic",
        model: modelName,
        responseContent: {
          rawText: turnResult.rawText,
          messageTexts: turnResult.messageTexts,
          toolUseBlocks: turnResult.toolUseBlocks,
          messageContent: turnResult.messageContent,
          protocolViolation: turnResult.protocolViolation,
          contextBudget,
        },
        requestHash: turnResult.requestHash,
        stopReason: turnResult.turnLogData.stopReason,
        usage: buildStepUsage(turnResult.usage, contextBudget),
      });

      if (turnResult.protocolViolation) {
        if (protocolRetryUsed) throw new Error("Agent returned an invalid action protocol twice");
        protocolRetryUsed = true;
        runtimeLogger.warn({ ...logCtx, turn }, turnResult.protocolViolation);
        currentMessages.push(
          { role: "assistant", content: turnResult.assistantContent },
          {
            role: "user",
            content: buildProtocolCorrectionContent(
              turnResult.protocolViolation,
              turnResult.toolUseBlocks,
              turnResult.assistantContent,
            ) as Anthropic.ContentBlockParam[] | string,
          },
        );
        continue;
      }

      allMessageTexts.push(...turnResult.messageTexts);
      assistantSegments.push(
        ...turnResult.messageTexts.map(
          (text): AgentMessageSegment => ({ type: "text", content: text }),
        ),
        ...turnResult.toolStatuses
          .filter((status) => status.generationTask)
          .map(
            (status): AgentMessageSegment => ({
              type: "generation_task",
              ...status.generationTask!,
            }),
          ),
        ...buildAssistantActionSegments(turnResult.toolStatuses),
      );
      await writeAgentTextEvents(runId, projectId, userId, "assistant", turnResult.messageTexts);
      await writeAgentToolCallEvents(runId, projectId, userId, turnResult.toolUseBlocks);
      await writeAgentToolStatusEvents(runId, projectId, userId, turnResult.toolStatuses);
      await writeAgentCanvasChangeEvents(runId, projectId, userId, turnResult);
      await writeAgentConfirmationRequestEvents(
        runId,
        projectId,
        userId,
        turnResult.confirmationRequests,
      );

      const isEmpty =
        turnResult.messageTexts.length === 0 &&
        turnResult.toolUseBlocks.length === 0 &&
        !turnResult.rawText.trim();
      if (isEmpty) {
        runtimeLogger.warn(
          { ...logCtx, turn },
          "agent turn returned empty response, emitting fallback",
        );
        const fallback = "Sorry, I didn't generate a response. Please try again.";
        await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
        await stream.writeSSE({
          event: "message_delta",
          data: JSON.stringify({ text: fallback }),
        });
        await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
        allMessageTexts.push(fallback);
        assistantSegments.push({ type: "text", content: fallback });
        await writeAgentEvent(runId, projectId, userId, "text_segment", {
          role: "assistant",
          text: fallback,
        });
        break;
      }

      runtimeLogger.debug(
        {
          ...logCtx,
          turn,
          shouldContinue: turnResult.shouldContinue,
          toolNames: turnResult.toolUseBlocks.map((tool) => tool.name),
          messageTextCount: turnResult.messageTexts.length,
        },
        "agent turn completed",
      );

      if (turnResult.confirmationRequests.length > 0) {
        finalRunStatus = "waiting_for_confirmation";
        break;
      }

      if (!turnResult.shouldContinue) break;

      currentMessages = [
        ...currentMessages,
        { role: "assistant" as const, content: turnResult.assistantContent },
      ];

      const toolResults: Anthropic.ToolResultBlockParam[] = turnResult.toolUseBlocks.map(
        (tool) => ({
          type: "tool_result" as const,
          tool_use_id: tool.toolUseId,
          content: buildToolResult(tool, turnResult.extraTexts),
        }),
      );
      currentMessages.push({
        role: "user" as const,
        content: toolResults as unknown as Anthropic.ContentBlockParam[],
      });
    }

    await db.transaction(async (tx) => {
      let assistantMessageId: string | null = null;
      if (assistantSegments.length > 0) {
        const [assistantMessage] = await tx
          .insert(agentMessages)
          .values({
            projectId,
            userId,
            role: "assistant",
            content: brandKitSnapshot ? [...assistantSegments, brandKitSnapshot] : assistantSegments,
          })
          .returning({ id: agentMessages.id });
        assistantMessageId = assistantMessage.id;
      }
      const [finalizedRun] = await tx
        .update(agentRuns)
        .set({
          status: clientAbort.signal.aborted ? "cancelled" : finalRunStatus,
          assistantMessageId,
          updatedAt: new Date(),
        })
        .where(eq(agentRuns.id, runId))
        .returning({ id: agentRuns.id });
      if (!finalizedRun) throw new Error(`Agent run ${runId} disappeared before finalization`);
    });

    try {
      await stream.writeSSE({ event: "done", data: JSON.stringify({}) });
    } catch (err) {
      runtimeLogger.warn({ err, ...logCtx }, "terminal SSE failed after run finalization");
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    sessionError = message;
    runtimeLogger.error({ err, ...logCtx }, "agent stream error");
    await writeAgentEvent(runId, projectId, userId, "error", {
      message,
      retryable: true,
    });
    await db
      .update(agentRuns)
      .set({ status: "failed", updatedAt: new Date() })
      .where(eq(agentRuns.id, runId));
    await stream.writeSSE({ event: "error", data: JSON.stringify({ message }) });
  } finally {
    const totalDurationMs = performance.now() - sessionStart;
    let status: AgentRunTerminalStatus;
    if (clientAbort.signal.aborted) {
      status = "cancelled";
    } else if (sessionError) {
      status = "failed";
    } else {
      status = finalRunStatus;
    }
    runtimeLogger.info(
      {
        ...logCtx,
        finalRunStatus: status,
        totalTurns: turnLogs.length,
        totalDurationMs: Math.round(totalDurationMs),
        error: sessionError,
      },
      "agent runtime session finished",
    );
    writeSessionLog({
      sessionId,
      runId,
      userMessageId,
      projectId,
      userId,
      startedAt,
      finishedAt: new Date().toISOString(),
      userMessage,
      model: modelName,
      status,
      totalTurns: turnLogs.length,
      totalDurationMs,
      finalMessageTexts: allMessageTexts,
      turns: turnLogs,
      error: sessionError,
    });
  }
}
