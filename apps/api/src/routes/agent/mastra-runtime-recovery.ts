import { Agent } from "@mastra/core/agent";
import type { FullOutput } from "@mastra/core/stream";
import type { AgentModelIdentity, AgentModelSessionRequest } from "../../lib/agent-model/types";
import { CANVAS_READ_TOOL_NAME } from "./canvas-harness";
import { deepSeekStep, type MastraAgentLanguageModel } from "./mastra-model";
import type { IterationSnapshot, ToolRecord } from "./mastra-runtime-result";
import {
  isContentStreamChunk,
  isNativeSkillTool,
  recordNativeSkillResults,
  recordStreamStepChunk,
  toMastraMessages,
} from "./mastra-runtime-result";
import type { buildMastraTools } from "./mastra-tools";
import {
  buildMastraProtocolProcessor,
  detectMastraProtocolViolation,
  MAX_AGENT_PROTOCOL_CORRECTIONS,
} from "./protocol-guard";
import { getNativeSkills } from "./skill-registry";

const MAX_EMPTY_RESPONSE_RECOVERY_TOKENS = 1024;
export const MAX_MASTRA_STEPS = 20;
const EMPTY_RESPONSE_RECOVERY_INSTRUCTION =
  "The previous model turn ended without a usable visible answer. Answer the current user request directly and concisely from the recent messages and existing read-only tool results. Do not call tools, describe future actions, or exceed six sentences.";

// Only pre-submission input errors are safe to retry under a fresh tool-call ID.
export function isRepairableGenerationFailure({ tool, status }: ToolRecord) {
  if (status.status !== "error" || status.generationTask || !status.errorCode) return false;
  if (tool.name !== "generate_image" && tool.name !== "generate_video") return false;
  const code = status.errorCode;
  return (
    (code.startsWith("MODEL_") && code !== "MODEL_PROVIDER_UNAVAILABLE") ||
    code.startsWith("KLING_LONG_IMAGE_") ||
    [
      "MIDJOURNEY_PROMPT_TOO_LONG",
      "INVALID_GENERATION_MODEL",
      "INVALID_IMAGE_PARAMETERS",
      "INVALID_VIDEO_PARAMETERS",
      "INVALID_EFFECT_SKILL_INPUT",
    ].includes(code)
  );
}

type MastraFullOutput = FullOutput<undefined>;

export async function recoverMastraRuntimeOutput(input: {
  model: MastraAgentLanguageModel;
  identity: AgentModelIdentity;
  request: AgentModelSessionRequest;
  runId: string;
  signal: AbortSignal;
  questionAgent?: Agent;
  onQuestionSuspended?: (toolCallId: string) => void;
  tools: ReturnType<typeof buildMastraTools>;
  toolRecords: ToolRecord[];
  iterations: IterationSnapshot[];
  fullOutput: MastraFullOutput;
  stepResults: MastraFullOutput["steps"];
  finalText: string;
  finalViolation: ReturnType<typeof detectMastraProtocolViolation>;
  requiredToolName?: string;
  hasSuccessfulToolResult: () => boolean;
  protocolProcessorInput: Parameters<typeof buildMastraProtocolProcessor>[0];
  stopAfterIteration: () => boolean;
  firstChunkAt: number | null;
  previousIterationAt: number;
  streamStepFirstChunks?: Array<number | null>;
}) {
  let { fullOutput, stepResults, finalText, finalViolation, firstChunkAt, previousIterationAt } =
    input;

  if (finalViolation === "REQUIRED_TOOL_MISSING" && input.requiredToolName) {
    const recoveryAgent =
      input.questionAgent ??
      new Agent({
        id: "berryon-agent-v2-required-tool-recovery",
        name: "Berryon Agent V2 Required Tool Recovery",
        instructions: [
          ...input.request.system.map((block) => block.text),
          "Execute the current user request with the single provided native tool. Return no prose-only answer. Use the recent messages only as context for the tool arguments.",
        ].join("\n\n"),
        model: input.model,
        skills: getNativeSkills(input.request.selectedSkill),
        tools: input.tools,
        outputProcessors: [buildMastraProtocolProcessor(input.protocolProcessorInput)],
        maxProcessorRetries: MAX_AGENT_PROTOCOL_CORRECTIONS,
      });
    let recoveryStepIndex = input.iterations.length;
    const recoveryOutput = await recoveryAgent.stream(
      input.fullOutput.messages.length > 0
        ? input.fullOutput.messages
        : toMastraMessages(input.request.initialMessages),
      {
        runId: input.runId,
        maxSteps: MAX_AGENT_PROTOCOL_CORRECTIONS + 1,
        abortSignal: input.signal,
        toolCallConcurrency: 1,
        activeTools: [input.requiredToolName],
        toolChoice: { type: "tool", toolName: input.requiredToolName },
        modelSettings: {
          maxOutputTokens: input.request.maxOutputTokens,
          ...deepSeekStep(input.identity, input.request.requiredToolName),
        },
        onIterationComplete: (iteration) => {
          const now = performance.now();
          recordNativeSkillResults(iteration, input.toolRecords);
          input.iterations.push({
            ...iteration,
            startedAt: previousIterationAt,
            durationMs: now - previousIterationAt,
          });
          previousIterationAt = now;
          if (input.stopAfterIteration()) return { continue: false };
        },
      },
    );
    for await (const chunk of recoveryOutput.fullStream) {
      const now = performance.now();
      if (chunk.type === "tool-call-suspended")
        input.onQuestionSuspended?.(chunk.payload.toolCallId);
      if (firstChunkAt === null && isContentStreamChunk(chunk.type)) firstChunkAt = now;
      if (input.streamStepFirstChunks) {
        recoveryStepIndex = recordStreamStepChunk(
          chunk.type,
          recoveryStepIndex,
          input.streamStepFirstChunks,
          now,
        );
      }
    }
    fullOutput = await recoveryOutput.getFullOutput();
    stepResults = [...stepResults, ...fullOutput.steps];
    finalText = input.iterations.at(-1)?.text || fullOutput.text;
    finalViolation = detectMastraProtocolViolation({
      deliverableLedger: input.request.deliverableLedger,
      inventoryRequested: input.request.inventoryRequested,
      rawText: finalText,
      stopReason: fullOutput.finishReason ?? "other",
      toolNames: input.iterations.at(-1)?.toolCalls.map((tool) => tool.name) ?? [],
      requiredToolName: input.requiredToolName,
      hasSuccessfulToolResult: input.hasSuccessfulToolResult(),
    });
  }

  const lastIteration = input.iterations.at(-1);
  const shouldRecoverEmptyResponse =
    fullOutput.finishReason !== "suspended" &&
    finalViolation === null &&
    finalText.trim().length === 0 &&
    (lastIteration?.toolCalls.length ?? 0) === 0 &&
    !input.requiredToolName &&
    !input.signal.aborted &&
    input.toolRecords.every(
      (record) =>
        (record.tool.name === CANVAS_READ_TOOL_NAME || isNativeSkillTool(record.tool.name)) &&
        record.status.status === "success",
    );
  if (!shouldRecoverEmptyResponse) {
    return {
      fullOutput,
      stepResults,
      finalText,
      finalViolation,
      firstChunkAt,
      previousIterationAt,
      emptyResponseRetried: false,
    };
  }

  const recoveryAgent = new Agent({
    id: "berryon-agent-v2-empty-response-recovery",
    name: "Berryon Agent V2 Empty Response Recovery",
    ...(input.request.deliverableLedger
      ? {
          outputProcessors: [buildMastraProtocolProcessor(input.protocolProcessorInput)],
          maxProcessorRetries: MAX_AGENT_PROTOCOL_CORRECTIONS,
        }
      : {}),
    instructions: [
      ...input.request.system.map((block) => block.text),
      EMPTY_RESPONSE_RECOVERY_INSTRUCTION,
    ].join("\n\n"),
    model: input.model,
  });
  let emptyRecoveryStepIndex = input.iterations.length;
  const recoveryOutput = await recoveryAgent.stream(fullOutput.messages.slice(-6), {
    runId: input.runId,
    maxSteps: 1,
    abortSignal: input.signal,
    toolCallConcurrency: 1,
    modelSettings: {
      maxOutputTokens: Math.min(input.request.maxOutputTokens, MAX_EMPTY_RESPONSE_RECOVERY_TOKENS),
      ...deepSeekStep(input.identity),
    },
    onIterationComplete: (iteration) => {
      const now = performance.now();
      input.iterations.push({
        ...iteration,
        startedAt: previousIterationAt,
        durationMs: now - previousIterationAt,
      });
      previousIterationAt = now;
    },
  });
  for await (const chunk of recoveryOutput.fullStream) {
    const now = performance.now();
    if (firstChunkAt === null && isContentStreamChunk(chunk.type)) firstChunkAt = now;
    if (input.streamStepFirstChunks) {
      emptyRecoveryStepIndex = recordStreamStepChunk(
        chunk.type,
        emptyRecoveryStepIndex,
        input.streamStepFirstChunks,
        now,
      );
    }
  }
  fullOutput = await recoveryOutput.getFullOutput();
  stepResults = [...stepResults, ...fullOutput.steps];
  finalText = input.iterations.at(-1)?.text || fullOutput.text;
  finalViolation = detectMastraProtocolViolation({
    deliverableLedger: input.request.deliverableLedger,
    inventoryRequested: input.request.inventoryRequested,
    rawText: finalText,
    stopReason: fullOutput.finishReason ?? "other",
    toolNames: input.iterations.at(-1)?.toolCalls.map((tool) => tool.name) ?? [],
    requiredToolName: input.requiredToolName,
    hasSuccessfulToolResult: input.hasSuccessfulToolResult(),
  });
  return {
    fullOutput,
    stepResults,
    finalText,
    finalViolation,
    firstChunkAt,
    previousIterationAt,
    emptyResponseRetried: true,
  };
}
