import type {
  ActionStatus,
  AgentAction,
  AgentEvent,
  AgentGenerationOverrides,
  AgentMessageBrandKitSegment,
  AgentMessageErrorSegment,
  AgentMessageGenerationTaskSegment,
  AgentMessageSegment,
  AgentQuestionReceipt,
  AgentRunState,
  AspectRatio,
  ImageBackground,
  ImageModelConfig,
  ImageQuality,
  ImageSize,
  KlingLongImageLength,
  KlingLongImageRole,
  KlingLongImageSkill,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoModelConfig,
  VideoResolution,
} from "@repo/shared";
import type { Editor } from "tldraw";
import type { AgentPanelSide } from "./agent-panel-layout";
import type { MediaMode } from "./ai-store-constants";

export type MessageSegment = AgentMessageSegment;
export type GenerationTaskSegmentInput = Omit<AgentMessageGenerationTaskSegment, "type">;
export type ChatMessageMode = "agent" | "image" | "video";
export type MessageRunState = Omit<AgentRunState, "runId" | "status"> & {
  runId?: string;
  status: AgentRunState["status"] | "interrupted";
};

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  mode: ChatMessageMode;
  segments: MessageSegment[];
  timestamp: number;
  requestId?: string;
  serverId?: string;
  run?: MessageRunState;
}

export interface SelectedShapeItem {
  id: string;
  type: string;
  label: string;
  thumbnailUrl?: string;
}

export type SelectedShapeInfo = {
  count: number;
  items: SelectedShapeItem[];
};

export type GenerationOverrides = AgentGenerationOverrides;
export type ChatComposerMode = "agent" | "generate-image" | "generate-video";

export interface AgentState {
  isOpen: boolean;
  isWorking: boolean;
  agentPanelWidth: number;
  agentPanelSide: AgentPanelSide;
  isMaximized: boolean;
  chatHistory: ChatMessage[];
  composerDraft: string;
  selectedSkillId: string | null;
  pendingComposerReferences: string[];
  pendingComposerSkill: { skillId: string; title: string } | null;
  chatScrollRequest: number;
  activeProjectId: string | null;
  activeUserId: string | null;
  historyHydratedProjectId: string | null;
  activeRequestId: string | null;
  activeRunId: string | null;
  agentEventsByRunId: Record<string, AgentEvent[]>;
  lastExecutedActions: AgentAction[];
  abortController: AbortController | null;
  editorRef: Editor | null;
  selectedShapeInfo: SelectedShapeInfo | null;
  chatMediaMode: MediaMode;
  chatImageModel: ImageModelConfig;
  chatVideoModel: VideoModelConfig;
  chatImageModels: ImageModelConfig[];
  chatVideoModels: VideoModelConfig[];
  chatAutoModel: boolean;
  chatComposerMode: ChatComposerMode;
  directImageModel: ImageModelConfig;
  directVideoModel: VideoModelConfig;
  directImageAspectRatio: AspectRatio;
  directImageSize: ImageSize;
  directImageCount: number;
  directImageQuality: ImageQuality | undefined;
  directImageBackground: ImageBackground | undefined;
  directImageWidth: number | undefined;
  directImageHeight: number | undefined;
  directMidjourneyOptions: MidjourneyOptions;
  directLongImageSkill: KlingLongImageSkill;
  directLongImageLength: KlingLongImageLength;
  directWebpageRole: KlingLongImageRole;
  directVideoAspectRatio: VideoAspectRatio;
  directVideoInputMode: import("@repo/shared").VideoInputMode | undefined;
  directVideoDuration: number;
  directVideoResolution: VideoResolution | undefined;
  setEditor: (editor: Editor | null) => void;
  setSelectedShapeInfo: (info: SelectedShapeInfo | null) => void;
  setChatMediaMode: (mode: MediaMode, projectId: string | null) => void;
  setChatImageModel: (model: ImageModelConfig, projectId: string | null) => void;
  setChatVideoModel: (model: VideoModelConfig, projectId: string | null) => void;
  setChatImageModelEnabled: (
    model: ImageModelConfig,
    enabled: boolean,
    projectId: string | null,
  ) => void;
  setChatVideoModelEnabled: (
    model: VideoModelConfig,
    enabled: boolean,
    projectId: string | null,
  ) => void;
  setChatAutoModel: (auto: boolean, projectId: string | null) => void;
  getChatGenerationOverrides: () => GenerationOverrides | undefined;
  setChatComposerMode: (mode: ChatComposerMode, projectId: string | null) => void;
  hydrateAgentModelPreferences: (projectId: string | null) => void;
  setDirectImageModel: (model: ImageModelConfig, projectId: string | null) => void;
  setDirectVideoModel: (model: VideoModelConfig, projectId: string | null) => void;
  setDirectImageAspectRatio: (ratio: AspectRatio, projectId: string | null) => void;
  setDirectImageSize: (size: ImageSize, projectId: string | null) => void;
  setDirectImageCount: (count: number, projectId: string | null) => void;
  setDirectImageQuality: (quality: ImageQuality | undefined, projectId: string | null) => void;
  setDirectImageBackground: (
    background: ImageBackground | undefined,
    projectId: string | null,
  ) => void;
  setDirectImageDimensions: (
    width: number | undefined,
    height: number | undefined,
    projectId: string | null,
  ) => void;
  setDirectMidjourneyOptions: (options: MidjourneyOptions, projectId: string | null) => void;
  setDirectLongImageSkill: (skill: KlingLongImageSkill, projectId: string | null) => void;
  setDirectLongImageLength: (length: KlingLongImageLength, projectId: string | null) => void;
  setDirectWebpageRole: (role: KlingLongImageRole, projectId: string | null) => void;
  setDirectVideoAspectRatio: (ratio: VideoAspectRatio, projectId: string | null) => void;
  setDirectVideoDuration: (duration: number, projectId: string | null) => void;
  setDirectVideoResolution: (resolution: VideoResolution, projectId: string | null) => void;
  hydrateDirectGenerationPreferences: (projectId: string | null) => void;
  togglePanel: () => void;
  openPanel: () => void;
  closePanel: () => void;
  setAgentPanelWidth: (width: number) => void;
  setAgentPanelSide: (side: AgentPanelSide) => void;
  toggleAgentPanelSide: () => void;
  setMaximized: (maximized: boolean) => void;
  toggleMaximized: () => void;
  setComposerDraft: (draft: string) => void;
  setSelectedSkillId: (skillId: string | null) => void;
  requestComposerReference: (shapeId: string) => void;
  takeComposerReferences: () => string[];
  requestComposerSkill: (skill: { skillId: string; title: string } | null) => void;
  requestChatScrollToBottom: () => void;
  addMessage: (role: "user" | "assistant", content: string, mode?: ChatMessageMode) => string;
  addMessageSegments: (
    role: "user" | "assistant",
    segments: MessageSegment[],
    mode?: ChatMessageMode,
  ) => string;
  removeMessage: (messageId: string) => void;
  confirmMessage: (messageId: string, serverId: string) => void;
  upsertSteeringMessage: (
    projectId: string,
    requestId: string,
    runId: string,
    message: PersistedAgentMessage,
  ) => void;
  appendToLastAssistant: (chunk: string) => void;
  startTextSegment: () => void;
  setWorking: (working: boolean) => void;
  setAbortController: (controller: AbortController | null) => void;
  setActiveProject: (projectId: string | null, userId?: string) => void;
  beginRequest: (projectId: string, requestId: string, controller: AbortController) => void;
  beginQuestionResume: (
    projectId: string,
    runId: string,
    questionId: string,
    requestId: string,
    controller: AbortController,
    questionStatus?: "pending" | "answered",
  ) => boolean;
  applyQuestion: (projectId: string, receipt: AgentQuestionReceipt, requestId?: string) => void;
  finishRequest: (requestId: string, keepRunning?: boolean) => void;
  updateRequestRun: (requestId: string, run: MessageRunState) => void;
  isActiveRequest: (projectId: string, requestId: string) => boolean;
  clearHistory: () => void;
  hydrateMessages: (projectId: string, messages: PersistedAgentMessage[], userId?: string) => void;
  prependOlderMessages: (
    projectId: string,
    messages: PersistedAgentMessage[],
    userId?: string,
  ) => void;
  appendNewerMessages: (
    projectId: string,
    messages: PersistedAgentMessage[],
    userId?: string,
  ) => void;
  hydrateAgentEvents: (projectId: string, events: AgentEvent[], userId?: string) => void;
  setActiveRunId: (runId: string) => void;
  interrupt: () => void;
  appendAgentEvent: (event: AgentEvent) => void;
  updateAgentEvent: (event: AgentEvent) => void;
  addExecutedAction: (action: AgentAction) => void;
  clearExecutedActions: () => void;
  addActionToLastAssistant: (action: ActionStatus) => void;
  addErrorToLastAssistant: (segment: AgentMessageErrorSegment) => void;
  setLastAssistantBrandKit: (segment: AgentMessageBrandKitSegment) => void;
  updateLastAssistantAction: (type: string, updates: Partial<ActionStatus>) => boolean;
  updateActionByTaskId: (taskId: string, updates: Partial<ActionStatus>) => void;
  addGenerationTaskToLastAssistant: (segment: GenerationTaskSegmentInput) => void;
  updateGenerationTaskByTaskId: (
    taskId: string,
    updates: Partial<GenerationTaskSegmentInput>,
  ) => boolean;
}

export interface PersistedAgentMessage {
  id: string;
  role: string;
  mode?: ChatMessageMode;
  content: AgentMessageSegment[];
  createdAt: string;
  run?: AgentRunState;
}
