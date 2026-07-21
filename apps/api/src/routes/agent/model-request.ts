import type { AgentContextInput, BrandContext, MoodboardContext } from "@repo/shared";
import { buildAgentModelSessionRequest } from "../../lib/agent-model/request";
import type {
  AgentModelSessionRequest,
  AgentModelTool,
  AgentSystemBlock,
} from "../../lib/agent-model/types";
import type { ContextBudgetTelemetry } from "./context-budget";
import {
  type AgentModelPreferences,
  type AgentRecentStepSummary,
  buildBudgetedDynamicSystemBlock,
  buildStaticSystemBlock,
} from "./prompt";
import { type AgentChatHistoryMessage, buildMessages } from "./prompt-messages";

interface BuildAgentSessionRequestInput {
  chatHistory: AgentChatHistoryMessage[];
  currentMessage: string;
  canvasContext: AgentContextInput;
  tools: AgentModelTool[];
  brandContext?: BrandContext;
  modelPreferences?: AgentModelPreferences;
  recentSteps?: AgentRecentStepSummary[];
  moodboardContext?: MoodboardContext;
  referenceImages?: string[];
  additionalSystemBlocks?: AgentSystemBlock[];
}

export function buildAgentSessionRequest(input: BuildAgentSessionRequestInput): {
  request: AgentModelSessionRequest;
  contextBudget: ContextBudgetTelemetry;
} {
  const dynamicContext = buildBudgetedDynamicSystemBlock(
    input.canvasContext,
    input.brandContext,
    input.modelPreferences,
    {
      recentSteps: input.recentSteps,
      moodboardContext: input.moodboardContext,
      referenceImages: input.referenceImages,
    },
  );
  return {
    request: buildAgentModelSessionRequest({
      system: [
        buildStaticSystemBlock(),
        dynamicContext.block,
        ...(input.additionalSystemBlocks ?? []),
      ],
      initialMessages: buildMessages(input.chatHistory, input.currentMessage, input.canvasContext),
      tools: input.tools,
    }),
    contextBudget: dynamicContext.budget.telemetry,
  };
}
