/**
 * Agent Store
 * Manages AI agent chat state: panel visibility, messages, working state, executed actions
 * Also manages independent model/params state for Chat Panel composer (separate from useAIStore)
 */

import type {
  ActionStatus,
  AgentAction,
  AgentEvent,
  AgentMessageGenerationTaskSegment,
  AgentMessageSegment,
} from "@repo/shared";
import type { ImageModelConfig, VideoModelConfig } from "@repo/shared";
import type { Editor } from "tldraw";
import { create } from "zustand";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL, type MediaMode } from "./ai-store-constants";

export const AGENT_PANEL_DEFAULT_WIDTH = 400;
export const AGENT_PANEL_MIN_WIDTH = 320;
export const AGENT_PANEL_MAX_WIDTH = 720;
export const AGENT_PANEL_MIN_CANVAS_WIDTH = 320;
export const AGENT_PANEL_TOP_BAR_GAP = 24;
const AGENT_PANEL_WIDTH_STORAGE_KEY = "berryon-agent-panel-width";

export type MessageSegment = AgentMessageSegment;
export type GenerationTaskSegmentInput = Omit<AgentMessageGenerationTaskSegment, "type">;

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  segments: MessageSegment[];
  timestamp: number;
}

export interface ComposerSubmission {
  id: number;
  message: string;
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
}

interface AgentState {
  // UI state
  isOpen: boolean;
  isWorking: boolean;
  agentPanelWidth: number;

  // Chat
  chatHistory: ChatMessage[];
  composerDraft: string;
  composerSubmission: ComposerSubmission | null;
  selectedSkillId: string | null;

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
  chatAutoModel: boolean;

  // Actions
  setEditor: (editor: Editor | null) => void;
  setSelectedShapeInfo: (info: SelectedShapeInfo | null) => void;
  setChatMediaMode: (mode: MediaMode) => void;
  setChatImageModel: (model: ImageModelConfig) => void;
  setChatVideoModel: (model: VideoModelConfig) => void;
  setChatAutoModel: (auto: boolean) => void;
  getChatGenerationOverrides: () => GenerationOverrides | undefined;
  togglePanel: () => void;
  openPanel: () => void;
  closePanel: () => void;
  setAgentPanelWidth: (width: number) => void;
  setComposerDraft: (draft: string) => void;
  submitComposerSuggestion: (message: string) => void;
  consumeComposerSubmission: (id: number) => void;
  setSelectedSkillId: (skillId: string | null) => void;
  addMessage: (role: "user" | "assistant", content: string) => string;
  appendToLastAssistant: (chunk: string) => void;
  startTextSegment: () => void;
  setWorking: (working: boolean) => void;
  setAbortController: (controller: AbortController | null) => void;
  clearHistory: () => void;
  hydrateMessages: (messages: Array<{ role: string; content: AgentMessageSegment[] }>) => void;
  hydrateAgentEvents: (events: AgentEvent[]) => void;
  interrupt: () => void;
  appendAgentEvent: (event: AgentEvent) => void;
  updateAgentEvent: (event: AgentEvent) => void;
  addExecutedAction: (action: AgentAction) => void;
  clearExecutedActions: () => void;
  addActionToLastAssistant: (action: ActionStatus) => void;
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

let nextComposerSubmissionId = 0;

function getViewportWidth(): number | undefined {
  if (typeof window === "undefined") return undefined;
  return window.innerWidth;
}

function getAgentPanelViewportMax(viewportWidth = getViewportWidth()): number {
  if (!viewportWidth || viewportWidth <= 0) return AGENT_PANEL_MAX_WIDTH;
  if (viewportWidth < AGENT_PANEL_MIN_WIDTH) return viewportWidth;

  const widthWithCanvasReserve = viewportWidth - AGENT_PANEL_MIN_CANVAS_WIDTH;
  if (widthWithCanvasReserve < AGENT_PANEL_MIN_WIDTH) return viewportWidth;

  return Math.min(AGENT_PANEL_MAX_WIDTH, widthWithCanvasReserve);
}

export function clampAgentPanelWidth(width: number, viewportWidth = getViewportWidth()): number {
  const maxWidth = getAgentPanelViewportMax(viewportWidth);
  const minWidth = Math.min(AGENT_PANEL_MIN_WIDTH, maxWidth);
  const safeWidth = Number.isFinite(width) ? width : AGENT_PANEL_DEFAULT_WIDTH;

  return Math.round(Math.min(Math.max(safeWidth, minWidth), maxWidth));
}

function readPersistedAgentPanelWidth(): number {
  if (typeof window === "undefined") return AGENT_PANEL_DEFAULT_WIDTH;

  try {
    const raw = window.localStorage.getItem(AGENT_PANEL_WIDTH_STORAGE_KEY);
    if (!raw) return clampAgentPanelWidth(AGENT_PANEL_DEFAULT_WIDTH);

    return clampAgentPanelWidth(Number(raw));
  } catch {
    return clampAgentPanelWidth(AGENT_PANEL_DEFAULT_WIDTH);
  }
}

function persistAgentPanelWidth(width: number): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(AGENT_PANEL_WIDTH_STORAGE_KEY, String(width));
  } catch {
    // Ignore storage failures; panel resize should still work for this session.
  }
}

export const useAgentStore = create<AgentState>()((set, get) => ({
  isOpen: false,
  isWorking: false,
  agentPanelWidth: readPersistedAgentPanelWidth(),
  chatHistory: [],
  composerDraft: "",
  composerSubmission: null,
  selectedSkillId: null,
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
  chatAutoModel: true,

  setEditor: (editor) => set({ editorRef: editor }),
  setSelectedShapeInfo: (info) => set({ selectedShapeInfo: info }),

  setChatMediaMode: (mode) => set({ chatMediaMode: mode }),
  setChatImageModel: (model) => set({ chatImageModel: model }),
  setChatVideoModel: (model) => set({ chatVideoModel: model }),
  setChatAutoModel: (auto) => set({ chatAutoModel: auto }),
  getChatGenerationOverrides: () => {
    const state = get();
    if (state.chatAutoModel) return undefined;
    return {
      imageModelId: state.chatImageModel.id,
      videoModelId: state.chatVideoModel.id,
    };
  },

  togglePanel: () => set((s) => ({ isOpen: !s.isOpen })),
  openPanel: () => set({ isOpen: true }),
  closePanel: () => {
    // Interrupt ongoing request when closing
    get().interrupt();
    set({ isOpen: false });
  },
  setAgentPanelWidth: (width) => {
    const nextWidth = clampAgentPanelWidth(width);
    persistAgentPanelWidth(nextWidth);
    set({ agentPanelWidth: nextWidth });
  },
  setComposerDraft: (draft) => set({ composerDraft: draft }),
  submitComposerSuggestion: (message) => {
    nextComposerSubmissionId += 1;
    set({
      composerDraft: message,
      composerSubmission: { id: nextComposerSubmissionId, message },
    });
  },
  consumeComposerSubmission: (id) =>
    set((state) => ({
      composerSubmission: state.composerSubmission?.id === id ? null : state.composerSubmission,
    })),
  setSelectedSkillId: (skillId) => set({ selectedSkillId: skillId }),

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

  clearHistory: () =>
    set({
      chatHistory: [],
      composerDraft: "",
      composerSubmission: null,
      selectedSkillId: null,
      activeRunId: null,
      agentEventsByRunId: {},
    }),

  hydrateMessages: (messages) => {
    const hydrated: ChatMessage[] = messages.map((m) => ({
      id: generateId(),
      role: m.role as "user" | "assistant",
      segments: m.content,
      timestamp: Date.now(),
    }));
    set({ chatHistory: hydrated });
  },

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
