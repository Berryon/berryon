import type { MastraCompositeStore } from "@mastra/core/storage";
import type {
  AgentContextInput,
  AgentMessageBrandKitSegment,
  AgentMessageSegment,
  AgentQuestionAnswer,
  AgentQuestionCandidate,
  AgentQuestionPrompt,
  AgentTaskSummary,
} from "@repo/shared";
import type { AgentModelIdentity, AgentModelSessionRequest } from "../../lib/agent-model/types";
import type { AgentSteeringController } from "./agent-steering-controller";
import type { ContextBudgetTelemetry } from "./context-budget";
import type { EmitActionContext, GenerationOverrides } from "./emit-action";
import type { FlowGraphSession } from "./flow-graph-session";
import type { AgentImagePinContext } from "./image-pins";
import type { ImageReferenceRecovery } from "./image-reference-recovery";
import type { MastraAgentLanguageModel } from "./mastra-model";
import type { AgentReferenceCandidate } from "./prompt-messages";
import type { SSEStream } from "./stream-turn";

export interface SiblingRepairState {
  attempted: boolean;
  remainingSlots?: number;
  submittedSignatures: string[];
  submittedIntents: string[];
}

export type AgentQuestionRuntimeContext = Pick<
  RunMastraAgentRuntimeParams,
  | "request"
  | "userMessage"
  | "copySources"
  | "trustedUserText"
  | "generationOverrides"
  | "referenceCatalog"
  | "moodboardContext"
  | "canvasContext"
  | "canvasShapeIds"
  | "questionState"
>;

export interface RunMastraAgentRuntimeParams {
  stream: SSEStream & { onAbort: (callback: () => void) => void };
  model: MastraAgentLanguageModel;
  identity: AgentModelIdentity;
  request: AgentModelSessionRequest;
  runId: string;
  userMessageId?: string;
  projectId: string;
  userId: string;
  userMessage: string;
  trustedUserText?: string;
  copySources?: string[];
  aiService: EmitActionContext["aiService"];
  generationOverrides?: GenerationOverrides;
  referenceCatalog?: AgentReferenceCandidate[];
  imagePins?: AgentImagePinContext;
  brandContext?: EmitActionContext["brandContext"];
  brandKitSnapshot?: AgentMessageBrandKitSegment;
  moodboardContext?: EmitActionContext["moodboardContext"];
  canvasShapeIds?: string[];
  canvasContext?: AgentContextInput;
  flowGraph?: FlowGraphSession;
  flowMedia?: EmitActionContext["flowMedia"];
  taskSummaries?: AgentTaskSummary[];
  enableCanvasHarness?: boolean;
  contextBudget?: ContextBudgetTelemetry;
  waitForCanvasActionAcknowledgements?: boolean;
  ensureGenerationClearance?: EmitActionContext["ensureGenerationClearance"];
  timeoutMs?: number;
  steering?: AgentSteeringController;
  questionState?: {
    questionStep?: boolean;
    currentEditRequest?: string;
    confirmedBriaChoice?: EmitActionContext["confirmedBriaChoice"];
    confirmedBriaSourceTaskId?: string;
    confirmedDecompositionMode?: EmitActionContext["confirmedDecompositionMode"];
    pendingImageTarget?: AgentQuestionCandidate;
    pendingImageTargetUsed?: boolean;
    suppressedImageCallId?: string;
    siblingRepair?: SiblingRepairState;
    referenceRecovery?: Omit<ImageReferenceRecovery, "knownResources" | "supportingResources"> & {
      knownResources: string[];
      supportingResources?: string[];
    };
    searchAttempts?: number;
    fetchAttempts?: number;
    fetchedUrls?: string[];
    loadedTools?: string[];
  };
  questions?: {
    storage: MastraCompositeStore;
    beforeSuspend?: (
      toolCallId: string,
      question: AgentQuestionPrompt,
      updatedContext: AgentQuestionRuntimeContext,
      assistantSegments: AgentMessageSegment[],
    ) => Promise<void>;
    onSuspend: (input: {
      toolCallId: string;
      question: AgentQuestionPrompt;
      assistantSegments: AgentMessageSegment[];
      updatedContext: AgentQuestionRuntimeContext;
    }) => Promise<void>;
    resume?: {
      begin?: () => Promise<void>;
      toolCallId: string;
      question: AgentQuestionPrompt;
      answer: AgentQuestionAnswer;
      stepOffset: number;
      priorSegments: AgentMessageSegment[];
    };
  };
}
