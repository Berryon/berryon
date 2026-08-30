import { Agent } from "@mastra/core/agent";
import type { FullOutput } from "@mastra/core/stream";
import type { AgentModelIdentity, AgentModelSessionRequest } from "../../lib/agent-model/types";
import { CANVAS_READ_TOOL_NAME } from "./canvas-harness";
import { type MastraAgentLanguageModel, deepSeekStep, hasImageInput } from "./mastra-model";
import type { IterationSnapshot, ToolRecord } from "./mastra-runtime-result";
import { normalizeFinishReason, toMastraMessages } from "./mastra-runtime-result";
import type { buildMastraTools } from "./mastra-tools";
import {
  MAX_AGENT_PROTOCOL_CORRECTIONS,
  buildMastraProtocolProcessor,
  detectMastraProtocolViolation,
} from "./protocol-guard";

const MAX_EMPTY_RESPONSE_RECOVERY_TOKENS = 1024;
export const MAX_MASTRA_STEPS = 20;
const EMPTY_RESPONSE_RECOVERY_INSTRUCTION =
  "The previous model turn ended at its output limit without a usable answer. Answer the current user request directly and concisely from the recent messages and existing read-only tool results. Do not call tools, describe future actions, or exceed six sentences.";

type MastraFullOutput = FullOutput<undefined>;

export async function recoverMastraRuntimeOutput(input: {
  model: MastraAgentLanguageModel;
  identity: AgentModelIdentity;
  request: AgentModelSessionRequest;
  runId: string;
  signal: AbortSignal;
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
}) {
  let { fullOutput, stepResults, finalText, finalViolation, firstChunkAt, previousIterationAt } =
    input;

  if (finalViolation === "REQUIRED_TOOL_MISSING" && input.requiredToolName) {
    input.iterations.length = 0;
    const recoveryAgent = new Agent({
      id: "berryon-agent-v2-required-tool-recovery",
      name: "Berryon Agent V2 Required Tool Recovery",
      instructions:
        "Execute the current user request with the single provided native tool. Return no prose-only answer. Use the recent messages only as context for the tool arguments.",
      model: input.model,
      tools: input.tools,
      outputProcessors: [buildMastraProtocolProcessor(input.protocolProcessorInput)],
      maxProcessorRetries: MAX_AGENT_PROTOCOL_CORRECTIONS,
    });
    const recoveryOutput = await recoveryAgent.stream(
      toMastraMessages(input.request.initialMessages.slice(-4)),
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
          input.iterations.push({ ...iteration, durationMs: now - previousIterationAt });
          previousIterationAt = now;
          if (input.stopAfterIteration()) return { continue: false };
        },
      },
    );
    for await (const _chunk of recoveryOutput.fullStream) {
      if (firstChunkAt === null) firstChunkAt = performance.now();
    }
    fullOutput = await recoveryOutput.getFullOutput();
    stepResults = fullOutput.steps;
    finalText = input.iterations.at(-1)?.text || fullOutput.text;
    finalViolation = detectMastraProtocolViolation({
      rawText: finalText,
      stopReason: fullOutput.finishReason ?? "other",
      toolNames: input.iterations.at(-1)?.toolCalls.map((tool) => tool.name) ?? [],
      requiredToolName: input.requiredToolName,
      hasSuccessfulToolResult: input.hasSuccessfulToolResult(),
    });
  }

  const lastIteration = input.iterations.at(-1);
  const shouldRecoverEmptyMaxTokens =
    finalViolation === null &&
    normalizeFinishReason(fullOutput.finishReason, (lastIteration?.toolCalls.length ?? 0) > 0) ===
      "max_tokens" &&
    finalText.trim().length === 0 &&
    (lastIteration?.toolCalls.length ?? 0) === 0 &&
    !input.requiredToolName &&
    !input.signal.aborted &&
    input.toolRecords.every(
      (record) => record.tool.name === CANVAS_READ_TOOL_NAME && record.status.status === "success",
    );
  if (!shouldRecoverEmptyMaxTokens) {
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
    instructions: [
      ...input.request.system.map((block) => block.text),
      EMPTY_RESPONSE_RECOVERY_INSTRUCTION,
    ].join("\n\n"),
    model: input.model,
  });
  const recoveryOutput = await recoveryAgent.stream(fullOutput.messages.slice(-6), {
    runId: input.runId,
    maxSteps: 1,
    abortSignal: input.signal,
    toolCallConcurrency: 1,
    modelSettings: {
      maxOutputTokens: Math.min(input.request.maxOutputTokens, MAX_EMPTY_RESPONSE_RECOVERY_TOKENS),
      ...deepSeekStep(input.identity, undefined, hasImageInput(input.request.initialMessages)),
    },
    onIterationComplete: (iteration) => {
      const now = performance.now();
      input.iterations.push({ ...iteration, durationMs: now - previousIterationAt });
      previousIterationAt = now;
    },
  });
  for await (const _chunk of recoveryOutput.fullStream) {
    if (firstChunkAt === null) firstChunkAt = performance.now();
  }
  fullOutput = await recoveryOutput.getFullOutput();
  stepResults = [...stepResults, ...fullOutput.steps];
  finalText = input.iterations.at(-1)?.text || fullOutput.text;
  finalViolation = detectMastraProtocolViolation({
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
