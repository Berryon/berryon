import type {
  ActionStatus,
  AgentContextInput,
  AgentGenerationOverrides,
  AgentMessageGenerationTaskSegment,
  AgentQuestionCandidate,
  AgentQuestionPrompt,
  AgentSkillSnapshot,
  AgentTaskSummary,
  BrandContext,
  MoodboardContext,
} from "@repo/shared";
import type { IAIService } from "../../services/types";
import type { BriaChoice, DecompositionMode } from "./decompose-intent";
import type { ImageReferenceRecovery } from "./image-reference-recovery";
import type { VerifiedImageDimensions } from "./image-reference-sizing";
import type { AgentReferenceCandidate } from "./prompt-messages";
import type { ToolUseAction } from "./tool-result";

export type GenerationOverrides = AgentGenerationOverrides;

export interface EmitActionContext {
  aiService: IAIService;
  runId: string;
  userId: string;
  projectId: string;
  userMessage?: string;
  boardLogoChoice?: string;
  selectedSkill?: AgentSkillSnapshot;
  toolResultTexts: ToolResultText[];
  webSearchBudget?: { attempts: number };
  webFetchBudget?: { attempts: number; urls: Set<string> };
  abortSignal?: AbortSignal;
  generationOverrides?: GenerationOverrides;
  referenceCatalog?: AgentReferenceCandidate[];
  referenceRecovery?: ImageReferenceRecovery;
  currentEditRequest?: string;
  confirmedDecompositionMode?: DecompositionMode;
  confirmedBriaChoice?: BriaChoice;
  confirmedImageTarget?: { toolCallId: string; candidate: AgentQuestionCandidate };
  imageEditBinding?: { toolCallId: string; candidates: AgentQuestionCandidate[] };
  pendingImageQuestion?: Extract<AgentQuestionPrompt, { kind: "image" }>;
  verifiedImageDimensions?: Map<string, VerifiedImageDimensions>;
  brandContext?: BrandContext;
  moodboardContext?: MoodboardContext;
  canvasShapeIds?: ReadonlySet<string>;
  canvasContext?: AgentContextInput;
  taskSummaries?: AgentTaskSummary[];
  enableCanvasHarness?: boolean;
  trustedUserText?: string;
  clearRequiredTool?: (toolName: string) => void;
  beforeCanvasActionDispatch?: (tool: ToolUseAction) => Promise<void>;
  ensureGenerationClearance?: (notifyRequired: () => Promise<void>) => Promise<boolean>;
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
  durationMs?: number;
  toolName: string;
  status: "pending" | "dispatched" | "success" | "error" | "retry";
  labelKey?: string;
  error?: string;
  errorCode?: string;
  errorDetails?: Record<string, unknown>;
  resultSummary?: Record<string, unknown>;
  webSearch?: ActionStatus["webSearch"];
  webFetch?: ActionStatus["webFetch"];
  taskId?: string;
  mutatesCanvas?: boolean;
  costsCredits?: boolean;
  duplicate?: boolean;
  generationTasks?: Omit<AgentMessageGenerationTaskSegment, "type">[];
  generationTask?: Omit<AgentMessageGenerationTaskSegment, "type">;
}

export type AgentToolHandler = (
  tool: ToolUseAction,
  stream: SSEStream,
  ctx: EmitActionContext,
) => Promise<Omit<ToolExecutionStatus, "toolCallId" | "toolName">>;

export function generationSegments(
  status: ToolExecutionStatus,
): AgentMessageGenerationTaskSegment[] {
  const tasks = status.generationTasks ?? (status.generationTask ? [status.generationTask] : []);
  return tasks.map((task) => ({ type: "generation_task", ...task }));
}
