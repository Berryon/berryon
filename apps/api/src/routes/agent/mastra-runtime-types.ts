import type {
  AgentContextInput,
  AgentMessageBrandKitSegment,
  AgentTaskSummary,
} from "@repo/shared";
import type { AgentModelIdentity, AgentModelSessionRequest } from "../../lib/agent-model/types";
import type { AgentSteeringController } from "./agent-steering-controller";
import type { ContextBudgetTelemetry } from "./context-budget";
import type { EmitActionContext, GenerationOverrides } from "./emit-action";
import type { MastraAgentLanguageModel } from "./mastra-model";
import type { AgentReferenceCandidate } from "./prompt-messages";
import type { SSEStream } from "./stream-turn";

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
  aiService: EmitActionContext["aiService"];
  generationOverrides?: GenerationOverrides;
  referenceCatalog?: AgentReferenceCandidate[];
  brandContext?: EmitActionContext["brandContext"];
  brandKitSnapshot?: AgentMessageBrandKitSegment;
  moodboardContext?: EmitActionContext["moodboardContext"];
  canvasShapeIds?: string[];
  canvasContext?: AgentContextInput;
  taskSummaries?: AgentTaskSummary[];
  enableCanvasHarness?: boolean;
  contextBudget?: ContextBudgetTelemetry;
  waitForCanvasActionAcknowledgements?: boolean;
  ensureGenerationClearance?: EmitActionContext["ensureGenerationClearance"];
  timeoutMs?: number;
  steering?: AgentSteeringController;
}
