/**
 * Agent Store
 * Manages AI agent chat state: panel visibility, messages, working state, executed actions
 * Also manages independent model/params state for Chat Panel composer (separate from useAIStore)
 */

import { clampImageParamsForModel, clampVideoParamsForModel } from "@/lib/generation-params";
import type {
  ActionStatus,
  AgentAction,
  AgentEvent,
  AgentGenerationOverrides,
  AgentMessageBrandKitSegment,
  AgentMessageGenerationTaskSegment,
  AgentMessageSegment,
} from "@repo/shared";
import type { ImageModelConfig, VideoModelConfig } from "@repo/shared";
import type {
  AIModel,
  AspectRatio,
  ImageQuality,
  ImageSize,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoModel,
  VideoResolution,
} from "@repo/shared";
import { getImageModelConfig, getVideoModelConfig } from "@repo/shared";
import type { Editor } from "tldraw";
import { create } from "zustand";
import {
  readDirectGenerationPreferences,
  writeDirectGenerationPreferences,
} from "./agent-direct-generation-preferences";
import {
  getDefaultAgentModelPreferences,
  readAgentModelPreferences,
  writeAgentModelPreferences,
} from "./agent-model-preferences";
import {
  clampAgentPanelWidth,
  persistAgentPanelWidth,
  readPersistedAgentPanelWidth,
} from "./agent-panel-layout";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL, type MediaMode } from "./ai-store-constants";

export {
  AGENT_PANEL_DEFAULT_WIDTH,
  AGENT_PANEL_MAX_WIDTH,
  AGENT_PANEL_MIN_WIDTH,
  AGENT_PANEL_TOP_BAR_GAP,
  clampAgentPanelWidth,
} from "./agent-panel-layout";

export type MessageSegment = AgentMessageSegment;
export type GenerationTaskSegmentInput = Omit<AgentMessageGenerationTaskSegment, "type">;

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  segments: MessageSegment[];
  timestamp: number;
}

/** Enriched selection item with optional thumbnail for visual preview in composer */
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

/** Generation override fields for agent requests */
export type GenerationOverrides = AgentGenerationOverrides;

/** Composer mode: Agent dialogue vs direct image/video generation */
export type ChatComposerMode = "agent" | "generate-image" | "generate-video";

const COMPOSER_MODE_STORAGE_KEY = "berryon-chat-composer-mode";

interface AgentState {
  // UI state
  isOpen: boolean;
  isWorking: boolean;
  agentPanelWidth: number;

  // Chat
  chatHistory: ChatMessage[];
  composerDraft: string;
  selectedSkillId: string | null;
  chatScrollRequest: number;

  // Agent Runtime v2 event surface
  activeRunId: string | null;
  agentEventsByRunId: Record<string, AgentEvent[]>;

  // Executed actions (for UI display)
  lastExecutedActions: AgentAction[];

  // Abort controller for current request
  abortController: AbortController | null;

  // Editor ref (set from tldraw onMount)
  editorRef: Editor | null;
  selectedShapeInfo: SelectedShapeInfo | null;

  // Chat model/params state (independent from useAIStore)
  chatMediaMode: MediaMode;
  chatImageModel: ImageModelConfig;
  chatVideoModel: VideoModelConfig;
  chatImageModels: ImageModelConfig[];
  chatVideoModels: VideoModelConfig[];
  chatAutoModel: boolean;

  // Composer mode: agent dialogue vs direct generation, remembered per project
  chatComposerMode: ChatComposerMode;

  // Direct generation (non-agent) model + params, remembered per project
  directImageModel: ImageModelConfig;
  directVideoModel: VideoModelConfig;
  directImageAspectRatio: AspectRatio;
  directImageSize: ImageSize;
  directImageCount: number;
  directImageQuality: ImageQuality | undefined;
  directImageWidth: number | undefined;
  directImageHeight: number | undefined;
  directMidjourneyOptions: MidjourneyOptions;
  directVideoAspectRatio: VideoAspectRatio;
  directVideoDuration: number;
  directVideoResolution: VideoResolution | undefined;

  // Actions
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
  setDirectImageDimensions: (
    width: number | undefined,
    height: number | undefined,
    projectId: string | null,
  ) => void;
  setDirectMidjourneyOptions: (options: MidjourneyOptions, projectId: string | null) => void;
  setDirectVideoAspectRatio: (ratio: VideoAspectRatio, projectId: string | null) => void;
  setDirectVideoDuration: (duration: number, projectId: string | null) => void;
  setDirectVideoResolution: (resolution: VideoResolution, projectId: string | null) => void;
  hydrateDirectGenerationPreferences: (projectId: string | null) => void;
  togglePanel: () => void;
  openPanel: () => void;
  closePanel: () => void;
  setAgentPanelWidth: (width: number) => void;
  setComposerDraft: (draft: string) => void;
  setSelectedSkillId: (skillId: string | null) => void;
  requestChatScrollToBottom: () => void;
  addMessage: (role: "user" | "assistant", content: string) => string;
  addMessageSegments: (role: "user" | "assistant", segments: MessageSegment[]) => string;
  appendToLastAssistant: (chunk: string) => void;
  startTextSegment: () => void;
  setWorking: (working: boolean) => void;
  setAbortController: (controller: AbortController | null) => void;
  clearHistory: () => void;
  hydrateMessages: (
    messages: Array<{
      id: string;
      role: string;
      content: AgentMessageSegment[];
      createdAt: string;
    }>,
  ) => void;
  prependOlderMessages: (
    messages: Array<{
      id: string;
      role: string;
      content: AgentMessageSegment[];
      createdAt: string;
    }>,
  ) => void;
  appendNewerMessages: (
    messages: Array<{
      id: string;
      role: string;
      content: AgentMessageSegment[];
      createdAt: string;
    }>,
  ) => void;
  hydrateAgentEvents: (events: AgentEvent[]) => void;
  setActiveRunId: (runId: string) => void;
  interrupt: () => void;
  appendAgentEvent: (event: AgentEvent) => void;
  updateAgentEvent: (event: AgentEvent) => void;
  addExecutedAction: (action: AgentAction) => void;
  clearExecutedActions: () => void;
  addActionToLastAssistant: (action: ActionStatus) => void;
  setLastAssistantBrandKit: (segment: AgentMessageBrandKitSegment) => void;
  updateLastAssistantAction: (type: string, updates: Partial<ActionStatus>) => boolean;
  updateActionByTaskId: (taskId: string, updates: Partial<ActionStatus>) => void;
  addGenerationTaskToLastAssistant: (segment: GenerationTaskSegmentInput) => void;
  updateGenerationTaskByTaskId: (
    taskId: string,
    updates: Partial<Omit<GenerationTaskSegmentInput, "taskId">>,
  ) => boolean;
}

function generateId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toChatMessage(message: {
  id: string;
  role: string;
  content: AgentMessageSegment[];
  createdAt: string;
}): ChatMessage {
  return {
    id: message.id,
    role: message.role as "user" | "assistant",
    segments: message.content,
    timestamp: Date.parse(message.createdAt) || Date.now(),
  };
}

function persistAgentModelPreferences(projectId: string | null, state: AgentState): void {
  if (!projectId) return;
  writeAgentModelPreferences(projectId, {
    mediaMode: state.chatMediaMode,
    autoModel: state.chatAutoModel,
    imageModelIds: state.chatImageModels.map((model) => model.id),
    videoModelIds: state.chatVideoModels.map((model) => model.id),
  });
}

function persistDirectGenerationPreferences(projectId: string | null, state: AgentState): void {
  if (!projectId) return;
  writeDirectGenerationPreferences(projectId, {
    image: {
      modelId: state.directImageModel.id,
      aspectRatio: state.directImageAspectRatio,
      imageSize: state.directImageSize,
      numberOfImages: state.directImageCount,
      quality: state.directImageQuality,
      width: state.directImageWidth,
      height: state.directImageHeight,
      midjourneyOptions: state.directMidjourneyOptions,
    },
    video: {
      modelId: state.directVideoModel.id,
      videoAspectRatio: state.directVideoAspectRatio,
      videoDuration: state.directVideoDuration,
      videoResolution: state.directVideoResolution,
    },
  });
}

function getDefaultDirectGenerationState() {
  const imageDefaults = clampImageParamsForModel(DEFAULT_MODEL, {});
  const videoDefaults = clampVideoParamsForModel(DEFAULT_VIDEO_MODEL, {});
  return {
    directImageModel: DEFAULT_MODEL,
    directVideoModel: DEFAULT_VIDEO_MODEL,
    directImageAspectRatio: imageDefaults.aspectRatio,
    directImageSize: imageDefaults.imageSize,
    directImageCount: imageDefaults.numberOfImages,
    directImageQuality: imageDefaults.quality,
    directImageWidth: imageDefaults.width,
    directImageHeight: imageDefaults.height,
    directMidjourneyOptions: imageDefaults.midjourneyOptions,
    directVideoAspectRatio: videoDefaults.videoAspectRatio,
    directVideoDuration: videoDefaults.videoDuration,
    directVideoResolution: videoDefaults.videoResolution,
  };
}

export const useAgentStore = create<AgentState>()((set, get) => ({
  isOpen: false,
  isWorking: false,
  agentPanelWidth: readPersistedAgentPanelWidth(),
  chatHistory: [],
  composerDraft: "",
  selectedSkillId: null,
  chatScrollRequest: 0,
  activeRunId: null,
  agentEventsByRunId: {},
  lastExecutedActions: [],
  abortController: null,
  editorRef: null,
  selectedShapeInfo: null,

  // Chat model/params defaults (independent from useAIStore)
  chatMediaMode: "image",
  chatImageModel: DEFAULT_MODEL,
  chatVideoModel: DEFAULT_VIDEO_MODEL,
  chatImageModels: [DEFAULT_MODEL],
  chatVideoModels: [DEFAULT_VIDEO_MODEL],
  chatAutoModel: true,
  chatComposerMode: "generate-image",

  // Direct generation (non-agent) state, hydrated from per-project prefs on first access.
  // Defaults mirror the shared default generation params; setDirect* actions persist
  // per-project through writeDirectGenerationPreferences.
  ...getDefaultDirectGenerationState(),

  setEditor: (editor) => set({ editorRef: editor }),
  setSelectedShapeInfo: (info) => set({ selectedShapeInfo: info }),

  setChatMediaMode: (mode, projectId) => {
    set({ chatMediaMode: mode });
    persistAgentModelPreferences(projectId, get());
  },
  setChatImageModel: (model, projectId) => {
    set({ chatImageModel: model });
    persistAgentModelPreferences(projectId, get());
  },
  setChatVideoModel: (model, projectId) => {
    set({ chatVideoModel: model });
    persistAgentModelPreferences(projectId, get());
  },
  setChatImageModelEnabled: (model, enabled, projectId) => {
    set((state) => {
      const current = state.chatAutoModel ? [] : state.chatImageModels;
      const next = enabled
        ? [...current.filter((item) => item.id !== model.id), model]
        : current.filter((item) => item.id !== model.id);
      return {
        chatImageModels: next,
        chatImageModel: next[0] ?? state.chatImageModel,
        chatAutoModel: next.length === 0,
      };
    });
    persistAgentModelPreferences(projectId, get());
  },
  setChatVideoModelEnabled: (model, enabled, projectId) => {
    set((state) => {
      const current = state.chatAutoModel ? [] : state.chatVideoModels;
      const next = enabled
        ? [...current.filter((item) => item.id !== model.id), model]
        : current.filter((item) => item.id !== model.id);
      return {
        chatVideoModels: next,
        chatVideoModel: next[0] ?? state.chatVideoModel,
        chatAutoModel: next.length === 0,
      };
    });
    persistAgentModelPreferences(projectId, get());
  },
  setChatAutoModel: (auto, projectId) => {
    set((state) => ({
      chatAutoModel: auto,
      chatImageModels:
        !auto && state.chatImageModels.length === 0
          ? [state.chatImageModel]
          : state.chatImageModels,
      chatVideoModels:
        !auto && state.chatVideoModels.length === 0
          ? [state.chatVideoModel]
          : state.chatVideoModels,
    }));
    persistAgentModelPreferences(projectId, get());
  },
  getChatGenerationOverrides: () => {
    const state = get();
    if (state.chatAutoModel) return undefined;
    return {
      imageModelId: state.chatImageModels[0]?.id ?? state.chatImageModel.id,
      videoModelId: state.chatVideoModels[0]?.id ?? state.chatVideoModel.id,
      imageModelIds: state.chatImageModels.map((model) => model.id),
      videoModelIds: state.chatVideoModels.map((model) => model.id),
    };
  },

  hydrateAgentModelPreferences: (projectId) => {
    if (!projectId) return;
    const preferences = readAgentModelPreferences().byProject[projectId];
    const defaults = getDefaultAgentModelPreferences();
    const resolved = preferences ?? defaults;

    let imageModel: ImageModelConfig | undefined;
    let videoModel: VideoModelConfig | undefined;
    try {
      imageModel = resolved.imageModelIds[0]
        ? getImageModelConfig(resolved.imageModelIds[0] as AIModel)
        : undefined;
      videoModel = resolved.videoModelIds[0]
        ? getVideoModelConfig(resolved.videoModelIds[0] as VideoModel)
        : undefined;
    } catch {
      // Unknown/corrupt model id in storage — fall back to defaults.
      return;
    }

    const imageModels: ImageModelConfig[] = [];
    for (const id of resolved.imageModelIds) {
      try {
        imageModels.push(getImageModelConfig(id as AIModel));
      } catch {
        // Skip ids that are no longer registered.
      }
    }
    const videoModels: VideoModelConfig[] = [];
    for (const id of resolved.videoModelIds) {
      try {
        videoModels.push(getVideoModelConfig(id as VideoModel));
      } catch {
        // Skip ids that are no longer registered.
      }
    }

    set({
      chatMediaMode: resolved.mediaMode,
      chatAutoModel: resolved.autoModel,
      chatImageModels: imageModels.length > 0 ? imageModels : [imageModel ?? DEFAULT_MODEL],
      chatVideoModels: videoModels.length > 0 ? videoModels : [videoModel ?? DEFAULT_VIDEO_MODEL],
      chatImageModel: imageModel ?? imageModels[0] ?? DEFAULT_MODEL,
      chatVideoModel: videoModel ?? videoModels[0] ?? DEFAULT_VIDEO_MODEL,
    });
  },

  setChatComposerMode: (mode, projectId) => {
    set({ chatComposerMode: mode });
    if (projectId) {
      try {
        const saved = JSON.parse(
          window.localStorage.getItem(COMPOSER_MODE_STORAGE_KEY) ?? "{}",
        ) as Record<string, string>;
        saved[projectId] = mode;
        window.localStorage.setItem(COMPOSER_MODE_STORAGE_KEY, JSON.stringify(saved));
      } catch {
        // Storage is best-effort; mode still applies for this session.
      }
    }
  },

  setDirectImageModel: (model, projectId) => {
    const state = get();
    const clamped = clampImageParamsForModel(model, {
      aspectRatio: state.directImageAspectRatio,
      imageSize: state.directImageSize,
      numberOfImages: state.directImageCount,
      quality: state.directImageQuality,
      width: state.directImageWidth,
      height: state.directImageHeight,
      midjourneyOptions: state.directMidjourneyOptions,
    });
    set({
      directImageModel: model,
      directImageAspectRatio: clamped.aspectRatio,
      directImageSize: clamped.imageSize,
      directImageCount: clamped.numberOfImages,
      directImageQuality: clamped.quality,
      directImageWidth: clamped.width,
      directImageHeight: clamped.height,
      directMidjourneyOptions: clamped.midjourneyOptions,
    });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectVideoModel: (model, projectId) => {
    const state = get();
    const clamped = clampVideoParamsForModel(model, {
      videoAspectRatio: state.directVideoAspectRatio,
      videoDuration: state.directVideoDuration,
      videoResolution: state.directVideoResolution,
    });
    set({
      directVideoModel: model,
      directVideoAspectRatio: clamped.videoAspectRatio,
      directVideoDuration: clamped.videoDuration,
      directVideoResolution: clamped.videoResolution,
    });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectImageAspectRatio: (ratio, projectId) => {
    const state = get();
    const clamped = clampImageParamsForModel(state.directImageModel, {
      aspectRatio: ratio,
      imageSize: state.directImageSize,
      numberOfImages: state.directImageCount,
      quality: state.directImageQuality,
      width: state.directImageWidth,
      height: state.directImageHeight,
      midjourneyOptions: state.directMidjourneyOptions,
    });
    set({
      directImageAspectRatio: clamped.aspectRatio,
      directImageWidth: clamped.width,
      directImageHeight: clamped.height,
    });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectImageSize: (size, projectId) => {
    set({ directImageSize: size });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectImageCount: (count, projectId) => {
    set({ directImageCount: count });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectImageQuality: (quality, projectId) => {
    set({ directImageQuality: quality });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectImageDimensions: (width, height, projectId) => {
    set({ directImageWidth: width, directImageHeight: height });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectMidjourneyOptions: (options, projectId) => {
    set({ directMidjourneyOptions: options });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectVideoAspectRatio: (ratio, projectId) => {
    set({ directVideoAspectRatio: ratio });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectVideoDuration: (duration, projectId) => {
    set({ directVideoDuration: duration });
    persistDirectGenerationPreferences(projectId, get());
  },
  setDirectVideoResolution: (resolution, projectId) => {
    set({ directVideoResolution: resolution });
    persistDirectGenerationPreferences(projectId, get());
  },
  hydrateDirectGenerationPreferences: (projectId) => {
    if (!projectId) return;
    const preferences = readDirectGenerationPreferences().byProject[projectId];
    if (!preferences) {
      set(getDefaultDirectGenerationState());
      return;
    }

    let imageModel: ImageModelConfig | undefined;
    let videoModel: VideoModelConfig | undefined;
    try {
      imageModel = getImageModelConfig(preferences.image.modelId as AIModel);
      videoModel = getVideoModelConfig(preferences.video.modelId as VideoModel);
    } catch {
      // Unknown/corrupt model id in storage — fall back to defaults.
      set(getDefaultDirectGenerationState());
      return;
    }
    if (!imageModel || !videoModel) {
      set(getDefaultDirectGenerationState());
      return;
    }

    const imageClamped = clampImageParamsForModel(imageModel, {
      aspectRatio: preferences.image.aspectRatio,
      imageSize: preferences.image.imageSize,
      numberOfImages: preferences.image.numberOfImages,
      quality: preferences.image.quality,
      width: preferences.image.width,
      height: preferences.image.height,
      midjourneyOptions: preferences.image.midjourneyOptions,
    });
    const videoClamped = clampVideoParamsForModel(videoModel, {
      videoAspectRatio: preferences.video.videoAspectRatio,
      videoDuration: preferences.video.videoDuration,
      videoResolution: preferences.video.videoResolution,
    });

    set({
      directImageModel: imageModel,
      directImageAspectRatio: imageClamped.aspectRatio,
      directImageSize: imageClamped.imageSize,
      directImageCount: imageClamped.numberOfImages,
      directImageQuality: imageClamped.quality,
      directImageWidth: imageClamped.width,
      directImageHeight: imageClamped.height,
      directMidjourneyOptions: imageClamped.midjourneyOptions,
      directVideoModel: videoModel,
      directVideoAspectRatio: videoClamped.videoAspectRatio,
      directVideoDuration: videoClamped.videoDuration,
      directVideoResolution: videoClamped.videoResolution,
    });
  },

  togglePanel: () => set((s) => ({ isOpen: !s.isOpen })),
  openPanel: () => set({ isOpen: true }),
  closePanel: () => set({ isOpen: false }),
  setAgentPanelWidth: (width) => {
    const nextWidth = clampAgentPanelWidth(width);
    persistAgentPanelWidth(nextWidth);
    set({ agentPanelWidth: nextWidth });
  },
  setComposerDraft: (draft) => set({ composerDraft: draft }),
  setSelectedSkillId: (skillId) => set({ selectedSkillId: skillId }),
  requestChatScrollToBottom: () => set((s) => ({ chatScrollRequest: s.chatScrollRequest + 1 })),

  addMessage: (role, content) => {
    const id = generateId();
    const message: ChatMessage = {
      id,
      role,
      segments: [{ type: "text", content }],
      timestamp: Date.now(),
    };
    set((s) => ({ chatHistory: [...s.chatHistory, message] }));
    return id;
  },
  addMessageSegments: (role, segments) => {
    const id = generateId();
    const message: ChatMessage = {
      id,
      role,
      segments,
      timestamp: Date.now(),
    };
    set((s) => ({ chatHistory: [...s.chatHistory, message] }));
    return id;
  },

  appendToLastAssistant: (chunk) => {
    set((s) => {
      const history = [...s.chatHistory];
      const last = history[history.length - 1];
      if (!last || last.role !== "assistant") return s;
      const segments = [...last.segments];
      const lastSeg = segments[segments.length - 1];
      if (lastSeg?.type === "text") {
        segments[segments.length - 1] = { ...lastSeg, content: lastSeg.content + chunk };
      } else {
        segments.push({ type: "text", content: chunk });
      }
      history[history.length - 1] = { ...last, segments };
      return { chatHistory: history };
    });
  },

  startTextSegment: () => {
    set((s) => {
      const history = [...s.chatHistory];
      const last = history[history.length - 1];
      if (!last || last.role !== "assistant") return s;
      const lastSeg = last.segments[last.segments.length - 1];
      if (lastSeg?.type === "text" && lastSeg.content === "") return s;
      history[history.length - 1] = {
        ...last,
        segments: [...last.segments, { type: "text", content: "" }],
      };
      return { chatHistory: history };
    });
  },

  setWorking: (working) => set({ isWorking: working }),

  setAbortController: (controller) => set({ abortController: controller }),

  clearHistory: () =>
    set({
      chatHistory: [],
      composerDraft: "",
      selectedSkillId: null,
      activeRunId: null,
      agentEventsByRunId: {},
    }),

  hydrateMessages: (messages) => set({ chatHistory: messages.map(toChatMessage) }),

  prependOlderMessages: (messages) =>
    set((state) => {
      const existingIds = new Set(state.chatHistory.map((message) => message.id));
      const fresh = messages.filter((message) => !existingIds.has(message.id)).map(toChatMessage);
      if (fresh.length === 0) return state;
      return { chatHistory: [...fresh, ...state.chatHistory] };
    }),

  appendNewerMessages: (messages) =>
    set((state) => {
      const existingIds = new Set(state.chatHistory.map((message) => message.id));
      const fresh = messages.filter((message) => !existingIds.has(message.id)).map(toChatMessage);
      if (fresh.length === 0) return state;
      return { chatHistory: [...state.chatHistory, ...fresh] };
    }),

  hydrateAgentEvents: (events) => {
    const eventsByRunId: Record<string, AgentEvent[]> = {};
    for (const event of events) {
      eventsByRunId[event.runId] = [...(eventsByRunId[event.runId] ?? []), event];
    }

    set({
      activeRunId: events.at(-1)?.runId ?? null,
      agentEventsByRunId: eventsByRunId,
    });
  },

  setActiveRunId: (runId) => set({ activeRunId: runId }),

  interrupt: () => {
    const { abortController } = get();
    if (abortController) {
      abortController.abort();
      set({ abortController: null, isWorking: false });
    }
  },

  appendAgentEvent: (event) => {
    set((s) => ({
      activeRunId: event.runId,
      agentEventsByRunId: {
        ...s.agentEventsByRunId,
        [event.runId]: [...(s.agentEventsByRunId[event.runId] ?? []), event],
      },
    }));
  },

  updateAgentEvent: (event) => {
    set((s) => {
      const events = s.agentEventsByRunId[event.runId] ?? [];
      const hasEvent = events.some((existing) => existing.id === event.id);
      const nextEvents = hasEvent
        ? events.map((existing) => (existing.id === event.id ? event : existing))
        : [...events, event];

      return {
        activeRunId: event.runId,
        agentEventsByRunId: {
          ...s.agentEventsByRunId,
          [event.runId]: nextEvents,
        },
      };
    });
  },

  addExecutedAction: (action) => {
    set((s) => ({ lastExecutedActions: [...s.lastExecutedActions, action] }));
  },

  clearExecutedActions: () => set({ lastExecutedActions: [] }),

  addActionToLastAssistant: (action) => {
    set((s) => {
      const history = [...s.chatHistory];
      const last = history[history.length - 1];
      if (!last || last.role !== "assistant") return s;
      const existing = last.segments
        .filter((seg): seg is { type: "action"; action: ActionStatus } => seg.type === "action")
        .filter((seg) => seg.action.type === action.type);
      const prevFailed = existing.filter((seg) => seg.action.status === "error").length;
      const enriched = prevFailed > 0 ? { ...action, attempt: prevFailed + 1 } : action;
      history[history.length - 1] = {
        ...last,
        segments: [...last.segments, { type: "action", action: enriched }],
      };
      return { chatHistory: history };
    });
  },

  setLastAssistantBrandKit: (segment) => {
    set((s) => {
      const history = [...s.chatHistory];
      const last = history[history.length - 1];
      if (!last || last.role !== "assistant") return s;
      const segments = last.segments.filter((item) => item.type !== "brand_kit");
      history[history.length - 1] = {
        ...last,
        segments: [...segments, segment],
      };
      return { chatHistory: history };
    });
  },

  updateLastAssistantAction: (type, updates) => {
    let didUpdate = false;
    set((s) => {
      const history = [...s.chatHistory];
      const last = history[history.length - 1];
      if (!last || last.role !== "assistant") return s;
      const segments = [...last.segments];
      for (let i = segments.length - 1; i >= 0; i--) {
        const seg = segments[i];
        if (seg.type === "action" && seg.action.type === type) {
          segments[i] = { type: "action", action: { ...seg.action, ...updates } };
          didUpdate = true;
          break;
        }
      }
      history[history.length - 1] = { ...last, segments };
      return { chatHistory: history };
    });
    return didUpdate;
  },

  updateActionByTaskId: (taskId, updates) => {
    set((s) => {
      const history = [...s.chatHistory];
      // Scan messages in reverse (most recent first) for efficiency
      for (let msgIdx = history.length - 1; msgIdx >= 0; msgIdx--) {
        const msg = history[msgIdx];
        if (msg.role !== "assistant") continue;

        for (let segIdx = 0; segIdx < msg.segments.length; segIdx++) {
          const seg = msg.segments[segIdx];
          if (seg.type === "action" && seg.action.taskId === taskId) {
            const newSegments = [...msg.segments];
            newSegments[segIdx] = {
              type: "action",
              action: { ...seg.action, ...updates },
            };
            const newHistory = [...history];
            newHistory[msgIdx] = { ...msg, segments: newSegments };
            return { chatHistory: newHistory };
          }
        }
      }
      // No matching action found — return unchanged state
      return s;
    });
  },

  addGenerationTaskToLastAssistant: (segment) => {
    set((s) => {
      const history = [...s.chatHistory];
      const last = history[history.length - 1];
      if (!last || last.role !== "assistant") return s;

      const segments = [...last.segments];
      const existingIndex = segments.findIndex(
        (existing) => existing.type === "generation_task" && existing.taskId === segment.taskId,
      );
      const nextSegment: AgentMessageGenerationTaskSegment = {
        type: "generation_task",
        ...segment,
      };

      if (existingIndex >= 0) {
        const existing = segments[existingIndex];
        if (existing.type === "generation_task") {
          segments[existingIndex] = { ...existing, ...nextSegment };
        }
      } else {
        segments.push(nextSegment);
      }

      history[history.length - 1] = { ...last, segments };
      return { chatHistory: history };
    });
  },

  updateGenerationTaskByTaskId: (taskId, updates) => {
    let didUpdate = false;
    set((s) => {
      const history = [...s.chatHistory];
      for (let msgIdx = history.length - 1; msgIdx >= 0; msgIdx--) {
        const msg = history[msgIdx];
        if (msg.role !== "assistant") continue;

        for (let segIdx = 0; segIdx < msg.segments.length; segIdx++) {
          const seg = msg.segments[segIdx];
          if (seg.type !== "generation_task" || seg.taskId !== taskId) continue;

          const newSegments = [...msg.segments];
          newSegments[segIdx] = { ...seg, ...updates };
          const newHistory = [...history];
          newHistory[msgIdx] = { ...msg, segments: newSegments };
          didUpdate = true;
          return { chatHistory: newHistory };
        }
      }

      return s;
    });
    return didUpdate;
  },
}));
