import type {
  AgentGenerationOverrides,
  AgentMessageGenerationTaskSegment,
  BrandContext,
  MoodboardContext,
} from "@repo/shared";
import type { IAIService } from "../../services/types";
import type { ToolUseAction } from "./tool-result";

export type GenerationOverrides = AgentGenerationOverrides;

export interface EmitActionContext {
  aiService: IAIService;
  runId: string;
  userId: string;
  projectId: string;
  toolResultTexts: ToolResultText[];
  generationOverrides?: GenerationOverrides;
  referenceImages?: string[];
  brandContext?: BrandContext;
  moodboardContext?: MoodboardContext;
  updateScriptMode?: "append";
}

export interface ToolResultText {
  toolCallId: string;
  text: string;
}

export type SSEStream = {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
};

export interface ToolExecutionStatus {
  toolCallId: string;
  toolName: string;
  status: "pending" | "dispatched" | "success" | "error" | "retry";
  labelKey?: string;
  error?: string;
  errorCode?: string;
  errorDetails?: Record<string, unknown>;
  taskId?: string;
  mutatesCanvas?: boolean;
  costsCredits?: boolean;
  duplicate?: boolean;
  generationTask?: Omit<AgentMessageGenerationTaskSegment, "type">;
}

export type AgentToolHandler = (
  tool: ToolUseAction,
  stream: SSEStream,
  ctx: EmitActionContext,
) => Promise<Omit<ToolExecutionStatus, "toolCallId" | "toolName">>;
