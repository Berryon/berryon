/**
 * Agent Store
 * Manages AI agent chat state: panel visibility, messages, working state, executed actions
 * Independent from useAIStore (different responsibilities)
 */

import type { ActionStatus, AgentAction } from "@repo/shared";
import type { Editor } from "tldraw";
import { create } from "zustand";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  actions?: ActionStatus[];
}

interface AgentState {
  // UI state
  isOpen: boolean;
  isWorking: boolean;

  // Chat
  chatHistory: ChatMessage[];

  // Executed actions (for UI display)
  lastExecutedActions: AgentAction[];

  // Abort controller for current request
  abortController: AbortController | null;

  // Editor ref (set from tldraw onMount)
  editorRef: Editor | null;
  selectedShapeInfo: { count: number; labels: string[] } | null;

  // Actions
  setEditor: (editor: Editor | null) => void;
  setSelectedShapeInfo: (info: { count: number; labels: string[] } | null) => void;
  togglePanel: () => void;
  openPanel: () => void;
  closePanel: () => void;
  addMessage: (role: "user" | "assistant", content: string) => string;
  appendToLastAssistant: (chunk: string) => void;
  setWorking: (working: boolean) => void;
  setAbortController: (controller: AbortController | null) => void;
  clearHistory: () => void;
  hydrateMessages: (messages: Array<{ role: string; content: string }>) => void;
  interrupt: () => void;
  addExecutedAction: (action: AgentAction) => void;
  clearExecutedActions: () => void;
  addActionToLastAssistant: (action: ActionStatus) => void;
  updateLastAssistantAction: (type: string, updates: Partial<ActionStatus>) => void;
}

function generateId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useAgentStore = create<AgentState>()((set, get) => ({
  isOpen: false,
  isWorking: false,
  chatHistory: [],
  lastExecutedActions: [],
  abortController: null,
  editorRef: null,
  selectedShapeInfo: null,

  setEditor: (editor) => set({ editorRef: editor }),
  setSelectedShapeInfo: (info) => set({ selectedShapeInfo: info }),

  togglePanel: () => set((s) => ({ isOpen: !s.isOpen })),
  openPanel: () => set({ isOpen: true }),
  closePanel: () => {
    // Interrupt ongoing request when closing
    get().interrupt();
    set({ isOpen: false });
  },

  addMessage: (role, content) => {
    const id = generateId();
    const message: ChatMessage = { id, role, content, timestamp: Date.now() };
    set((s) => ({ chatHistory: [...s.chatHistory, message] }));
    return id;
  },

  appendToLastAssistant: (chunk) => {
    set((s) => {
      const history = [...s.chatHistory];
      const last = history[history.length - 1];
      if (last?.role === "assistant") {
        history[history.length - 1] = { ...last, content: last.content + chunk };
      }
      return { chatHistory: history };
    });
  },

  setWorking: (working) => set({ isWorking: working }),

  setAbortController: (controller) => set({ abortController: controller }),

  clearHistory: () => set({ chatHistory: [] }),

  hydrateMessages: (messages) => {
    const hydrated: ChatMessage[] = messages.map((m) => ({
      id: generateId(),
      role: m.role as "user" | "assistant",
      content: m.content,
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
      if (last?.role === "assistant") {
        const existing = (last.actions || []).filter((a) => a.type === action.type);
        const prevFailed = existing.filter((a) => a.status === "error").length;
        // If retrying after failures, set attempt count
        const enriched = prevFailed > 0 ? { ...action, attempt: prevFailed + 1 } : action;
        const actions = [...(last.actions || []), enriched];
        history[history.length - 1] = { ...last, actions };
      }
      return { chatHistory: history };
    });
  },

  updateLastAssistantAction: (type, updates) => {
    set((s) => {
      const history = [...s.chatHistory];
      const last = history[history.length - 1];
      if (last?.role === "assistant" && last.actions) {
        const actions = [...last.actions];
        for (let i = actions.length - 1; i >= 0; i--) {
          if (actions[i].type === type) {
            actions[i] = { ...actions[i], ...updates };
            break;
          }
        }
        history[history.length - 1] = { ...last, actions };
      }
      return { chatHistory: history };
    });
  },
}));
