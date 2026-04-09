/**
 * Agent Store
 * Manages AI agent chat state: panel visibility, messages, working state, executed actions
 * Also manages independent model/params state for Chat Panel composer (separate from useAIStore)
 */

import type { ActionStatus, AgentAction } from "@repo/shared";
import type {
  AspectRatio,
  ImageModelConfig,
  ImageSize,
  VideoAspectRatio,
  VideoModelConfig,
} from "@repo/shared";
import type { Editor } from "tldraw";
import { create } from "zustand";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_IMAGE_SIZE,
  DEFAULT_MODEL,
  DEFAULT_NUMBER_OF_IMAGES,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  DEFAULT_VIDEO_MODEL,
  type MediaMode,
} from "./ai-store-constants";

export type MessageSegment =
  | { type: "text"; content: string }
  | { type: "action"; action: ActionStatus };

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
export interface GenerationOverrides {
  imageModelId?: string;
  videoModelId?: string;
  aspectRatio?: string;
  imageSize?: string;
  numberOfImages?: number;
  videoAspectRatio?: string;
  videoDuration?: number;
}

interface AgentState {
  // UI state
  isOpen: boolean;
  isWorking: boolean;

  // Chat
  chatHistory: ChatMessage[];
  composerDraft: string;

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
  chatAspectRatio: AspectRatio;
  chatVideoAspectRatio: VideoAspectRatio;
  chatImageSize: ImageSize;
  chatNumberOfImages: number;
  chatVideoDuration: number;
  chatHasExplicitOverrides: boolean;

  // Actions
  setEditor: (editor: Editor | null) => void;
  setSelectedShapeInfo: (info: SelectedShapeInfo | null) => void;
  setChatMediaMode: (mode: MediaMode) => void;
  setChatImageModel: (model: ImageModelConfig) => void;
  setChatVideoModel: (model: VideoModelConfig) => void;
  setChatAspectRatio: (ratio: AspectRatio) => void;
  setChatVideoAspectRatio: (ratio: VideoAspectRatio) => void;
  setChatImageSize: (size: ImageSize) => void;
  setChatNumberOfImages: (num: number) => void;
  setChatVideoDuration: (duration: number) => void;
  getChatGenerationOverrides: () => GenerationOverrides | undefined;
  togglePanel: () => void;
  openPanel: () => void;
  closePanel: () => void;
  setComposerDraft: (draft: string) => void;
  addMessage: (role: "user" | "assistant", content: string) => string;
  appendToLastAssistant: (chunk: string) => void;
  startTextSegment: () => void;
  setWorking: (working: boolean) => void;
  setAbortController: (controller: AbortController | null) => void;
  clearHistory: () => void;
  hydrateMessages: (
    messages: Array<{ role: string; content: Array<{ type: "text"; content: string }> }>,
  ) => void;
  interrupt: () => void;
  addExecutedAction: (action: AgentAction) => void;
  clearExecutedActions: () => void;
  addActionToLastAssistant: (action: ActionStatus) => void;
  updateLastAssistantAction: (type: string, updates: Partial<ActionStatus>) => void;
  updateActionByTaskId: (taskId: string, updates: Partial<ActionStatus>) => void;
}

function generateId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useAgentStore = create<AgentState>()((set, get) => ({
  isOpen: false,
  isWorking: false,
  chatHistory: [],
  composerDraft: "",
  lastExecutedActions: [],
  abortController: null,
  editorRef: null,
  selectedShapeInfo: null,

  // Chat model/params defaults (independent from useAIStore)
  chatMediaMode: "image",
  chatImageModel: DEFAULT_MODEL,
  chatVideoModel: DEFAULT_VIDEO_MODEL,
  chatAspectRatio: DEFAULT_ASPECT_RATIO,
  chatVideoAspectRatio: DEFAULT_VIDEO_ASPECT_RATIO,
  chatImageSize: DEFAULT_IMAGE_SIZE,
  chatNumberOfImages: DEFAULT_NUMBER_OF_IMAGES,
  chatVideoDuration: DEFAULT_VIDEO_DURATION,
  chatHasExplicitOverrides: false,

  setEditor: (editor) => set({ editorRef: editor }),
  setSelectedShapeInfo: (info) => set({ selectedShapeInfo: info }),

  setChatMediaMode: (mode) => set({ chatMediaMode: mode, chatHasExplicitOverrides: true }),
  setChatImageModel: (model) => {
    const state = get();
    const updates: Partial<AgentState> = {
      chatImageModel: model,
      chatHasExplicitOverrides: true,
    };
    if (!model.supportedAspectRatios.includes(state.chatAspectRatio)) {
      updates.chatAspectRatio = "1:1";
    }
    if (!model.supportedSizes.includes(state.chatImageSize)) {
      updates.chatImageSize = "1K";
    }
    if (!model.supportsN || model.maxImages < state.chatNumberOfImages) {
      updates.chatNumberOfImages = model.supportsN ? model.maxImages : 1;
    }
    set(updates);
  },
  setChatVideoModel: (model) => {
    const state = get();
    const updates: Partial<AgentState> = {
      chatVideoModel: model,
      chatHasExplicitOverrides: true,
    };
    if (!model.supportedAspectRatios.includes(state.chatVideoAspectRatio)) {
      updates.chatVideoAspectRatio = model.supportedAspectRatios[0] as VideoAspectRatio;
    }
    if (!model.supportedDurations.includes(state.chatVideoDuration)) {
      updates.chatVideoDuration = model.supportedDurations[0];
    }
    set(updates);
  },
  setChatAspectRatio: (ratio) => set({ chatAspectRatio: ratio, chatHasExplicitOverrides: true }),
  setChatVideoAspectRatio: (ratio) =>
    set({ chatVideoAspectRatio: ratio, chatHasExplicitOverrides: true }),
  setChatImageSize: (size) => set({ chatImageSize: size, chatHasExplicitOverrides: true }),
  setChatNumberOfImages: (num) => set({ chatNumberOfImages: num, chatHasExplicitOverrides: true }),
  setChatVideoDuration: (duration) =>
    set({ chatVideoDuration: duration, chatHasExplicitOverrides: true }),
  getChatGenerationOverrides: () => {
    const state = get();
    if (!state.chatHasExplicitOverrides) return undefined;
    if (state.chatMediaMode === "video") {
      return {
        videoModelId: state.chatVideoModel.id,
        videoAspectRatio: state.chatVideoAspectRatio,
        videoDuration: state.chatVideoDuration,
      };
    }
    return {
      imageModelId: state.chatImageModel.id,
      aspectRatio: state.chatAspectRatio,
      imageSize: state.chatImageSize,
      numberOfImages: state.chatNumberOfImages,
    };
  },

  togglePanel: () => set((s) => ({ isOpen: !s.isOpen })),
  openPanel: () => set({ isOpen: true }),
  closePanel: () => {
    // Interrupt ongoing request when closing
    get().interrupt();
    set({ isOpen: false });
  },
  setComposerDraft: (draft) => set({ composerDraft: draft }),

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

  clearHistory: () => set({ chatHistory: [], composerDraft: "" }),

  hydrateMessages: (messages) => {
    const hydrated: ChatMessage[] = messages.map((m) => ({
      id: generateId(),
      role: m.role as "user" | "assistant",
      segments: m.content,
      timestamp: Date.now(),
    }));
    set({ chatHistory: hydrated });
  },

  interrupt: () => {
    const { abortController } = get();
    if (abortController) {
      abortController.abort();
      set({ abortController: null, isWorking: false });
    }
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

  updateLastAssistantAction: (type, updates) => {
    set((s) => {
      const history = [...s.chatHistory];
      const last = history[history.length - 1];
      if (!last || last.role !== "assistant") return s;
      const segments = [...last.segments];
      for (let i = segments.length - 1; i >= 0; i--) {
        const seg = segments[i];
        if (seg.type === "action" && seg.action.type === type) {
          segments[i] = { type: "action", action: { ...seg.action, ...updates } };
          break;
        }
      }
      history[history.length - 1] = { ...last, segments };
      return { chatHistory: history };
    });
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
}));
