import type {
  ActionStatus,
  AgentContextInput,
  AgentGenerationOverrides,
  AgentMessageGenerationTaskSegment,
  AgentQuestionCandidate,
  AgentQuestionPrompt,
  AgentSkillDefinition,
  AgentTaskSummary,
  BrandContext,
  MoodboardContext,
} from "@repo/shared";
import type { IAIService } from "../../services/types";
import type { BriaChoice, DecompositionMode } from "./decompose-intent";
import type { VerifyCopy } from "./generation-tool-guard";
import type { AgentImagePinContext } from "./image-pins";
import type { ImageReferenceRecovery } from "./image-reference-recovery";
import type { VerifiedImageDimensions } from "./image-reference-sizing";
import type { AgentReferenceCandidate } from "./prompt-messages";
import type { AgentResponseLanguage } from "./response-language";
import type { ToolUseAction } from "./tool-result";

export type GenerationOverrides = AgentGenerationOverrides;

export interface EmitActionContext {
  aiService: IAIService;
  runId: string;
  userId: string;
  projectId: string;
  userMessage?: string;
  responseLanguage?: AgentResponseLanguage;
  selectedSkill?: AgentSkillDefinition;
  toolResultTexts: ToolResultText[];
  webSearchBudget?: { attempts: number };
  webFetchBudget?: { attempts: number; urls: Set<string> };
  abortSignal?: AbortSignal;
  generationOverrides?: GenerationOverrides;
  referenceCatalog?: AgentReferenceCandidate[];
  /** Verified designer pins active for this turn (current or carried from an earlier turn). */
  imagePins?: AgentImagePinContext;
  referenceRecovery?: ImageReferenceRecovery;
  currentEditRequest?: string;
  confirmedDecompositionMode?: DecompositionMode;
  confirmedBriaChoice?: BriaChoice;
  confirmedBriaSourceTaskId?: string;
  confirmedImageTarget?: { toolCallId: string; candidate: AgentQuestionCandidate };
  imageEditBinding?: {
    toolCallId: string;
    candidates: AgentQuestionCandidate[];
    supportingOnly?: boolean;
  };
  pendingImageQuestion?: Extract<AgentQuestionPrompt, { kind: "image" }>;
  verifiedImageDimensions?: Map<string, VerifiedImageDimensions>;
  brandContext?: BrandContext;
  moodboardContext?: MoodboardContext;
  canvasShapeIds?: ReadonlySet<string>;
  canvasContext?: AgentContextInput;
  flowGraph?: import("./flow-graph-session").FlowGraphSession;
  flowMedia?: import("./flow-media-views").FlowMediaViews;
  taskSummaries?: AgentTaskSummary[];
  enableCanvasHarness?: boolean;
  trustedUserText?: string;
  copySources?: string[];
  verifyCopy?: VerifyCopy;
  curateImages?: import("./inspiration").CurateImages;
  reviewOutput?: import("./output-review").ReviewOutput;
  documentReceipts?: import("./definition-tool-guard").DocumentReviewReceipts;
  clearRequiredTool?: (toolName: string) => void;
  beforeGenerationReceipt?: () => Promise<void>;
  beforeCanvasActionDispatch?: (tool: ToolUseAction) => Promise<void>;
  clearanceWaitByToolCallId?: Map<string, number>;
  ensureGenerationClearance?: (
    notifyRequired: () => Promise<void>,
    onHeartbeat?: () => Promise<void>,
  ) => Promise<boolean>;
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
  generationTask?: Omit<AgentMessageGenerationTaskSegment, "type">;
}

export type AgentToolHandler = (
  tool: ToolUseAction,
  stream: SSEStream,
  ctx: EmitActionContext,
) => Promise<Omit<ToolExecutionStatus, "toolCallId" | "toolName">>;
