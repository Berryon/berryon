import type {
  AgentContextInput,
  AgentMessageSegment,
  AgentTaskSummary,
  BrandContext,
  MoodboardContext,
} from "@repo/shared";
import { buildAgentModelSessionRequest } from "../../lib/agent-model/request";
import type {
  AgentModelSessionRequest,
  AgentModelTool,
  AgentSystemBlock,
} from "../../lib/agent-model/types";
import type { ProjectAgentMemoryContent } from "../../lib/project-agent-memory-repository";
import type { ContextBudgetTelemetry } from "./context-budget";
import {
  type AgentModelPreferences,
  type AgentRecentStepSummary,
  buildBudgetedDynamicSystemBlock,
  buildStaticSystemBlock,
} from "./prompt";
import { type AgentChatHistoryMessage, buildMessages } from "./prompt-messages";
import { forbidsMediaGeneration, inferRequiredAgentToolName } from "./required-tool-intent";

const MEDIA_GENERATION_TOOLS = new Set(["create_character", "generate_image", "generate_video"]);

interface BuildAgentSessionRequestInput {
  chatHistory: AgentChatHistoryMessage[];
  currentMessage: string;
  persistedContent?: AgentMessageSegment[];
  canvasContext: AgentContextInput;
  tools: AgentModelTool[];
  brandContext?: BrandContext;
  modelPreferences?: AgentModelPreferences;
  recentSteps?: AgentRecentStepSummary[];
  taskSummaries?: AgentTaskSummary[];
  moodboardContext?: MoodboardContext;
  referenceImages?: string[];
  projectMemory?: ProjectAgentMemoryContent;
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
      taskSummaries: input.taskSummaries,
      moodboardContext: input.moodboardContext,
      referenceImages: input.referenceImages,
      projectMemory: input.projectMemory,
    },
  );
  const tools = forbidsMediaGeneration(input.currentMessage)
    ? input.tools.filter((tool) => !MEDIA_GENERATION_TOOLS.has(tool.name))
    : input.tools;
  const request = buildAgentModelSessionRequest({
    system: [buildStaticSystemBlock(), ...(input.additionalSystemBlocks ?? [])],
    initialMessages: buildMessages(input.chatHistory, input.currentMessage, input.canvasContext, {
      currentContent: input.persistedContent,
      dynamicContext: dynamicContext.block.text,
      referenceImages: input.referenceImages,
    }),
    tools,
  });
  const requiredToolName = inferRequiredAgentToolName(input.currentMessage, {
    hasImageReferences: Boolean(input.referenceImages?.length),
  });
  if (requiredToolName && tools.some((tool) => tool.name === requiredToolName)) {
    request.requiredToolName = requiredToolName;
  }
  return {
    request,
    contextBudget: dynamicContext.budget.telemetry,
  };
}
