/**
 * Agent Store
 * Manages AI agent chat state: panel visibility, messages, working state, executed actions
 * Also manages independent model/params state for Chat Panel composer (separate from useAIStore)
 */

import type {
  ActionStatus,
  AgentEvent,
  AgentMessageErrorSegment,
  AgentMessageGenerationTaskSegment,
  AgentMessageSegment,
  AgentRunState,
} from "@repo/shared";
import { isOfficialSkillId } from "@repo/shared";
import { create } from "zustand";
import {
  clampAgentPanelWidth,
  persistAgentPanelSide,
  persistAgentPanelWidth,
  readPersistedAgentPanelSide,
  readPersistedAgentPanelWidth,
} from "./agent-panel-layout";
import { createAgentPreferenceState } from "./agent-store-preferences";
import type { AgentState, ChatMessage, ChatMessageMode } from "./agent-store-types";

export {
  AGENT_PANEL_DEFAULT_WIDTH,
  AGENT_PANEL_MAX_WIDTH,
  AGENT_PANEL_MAXIMIZED_MAX_WIDTH,
  AGENT_PANEL_MIN_WIDTH,
  type AgentPanelSide,
  clampAgentPanelWidth,
  getAgentPanelInset,
} from "./agent-panel-layout";

export type {
  ChatComposerMode,
  ChatMessage,
  ChatMessageMode,
  GenerationOverrides,
  GenerationTaskSegmentInput,
  MessageSegment,
  SelectedShapeInfo,
  SelectedShapeItem,
} from "./agent-store-types";

function generateId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toChatMessage(message: {
  id: string;
  role: string;
  mode?: ChatMessageMode;
  content: AgentMessageSegment[];
  createdAt: string;
  run?: AgentRunState;
}): ChatMessage {
  return {
    id: message.id,
    role: message.role as "user" | "assistant",
    mode: message.mode ?? "agent",
    segments: message.content,
    timestamp: Date.parse(message.createdAt) || Date.now(),
    ...(message.run ? { run: message.run } : {}),
  };
}

function sortMessages(messages: ChatMessage[]) {
  return messages.sort(
    (left, right) => left.timestamp - right.timestamp || left.id.localeCompare(right.id),
  );
}

function nextTimestamp(history: readonly ChatMessage[]) {
  return Math.max(Date.now(), (history.at(-1)?.timestamp ?? 0) + 1);
}

function adoptServerTime(byId: Map<string, ChatMessage>, saved: ChatMessage) {
  const local = [...byId.values()].find((message) => message.serverId === saved.id);
  if (!local) return;
  byId.delete(local.id);
  const offset = saved.timestamp - local.timestamp;
  for (const [id, message] of byId) {
    if (message.id.startsWith("msg-") && message.timestamp > local.timestamp)
      byId.set(id, { ...message, timestamp: message.timestamp + offset });
  }
}

function assistantMutationIndex(state: Pick<AgentState, "chatHistory" | "activeRequestId">) {
  for (let index = state.chatHistory.length - 1; index >= 0; index--) {
    const message = state.chatHistory[index];
    if (state.activeRequestId) {
      if (message.role === "assistant" && message.requestId === state.activeRequestId) return index;
    } else return message.role === "assistant" ? index : -1;
  }
  return -1;
}

const questionSegments = (message: ChatMessage) =>
  message.segments.filter((segment) => segment.type === "question");

function isOlderQuestionMessage(previous: ChatMessage | undefined, message: ChatMessage) {
  if (!previous) return false;
  const oldQuestions = questionSegments(previous);
  if (oldQuestions.length === 0) return false;
  const nextQuestions = new Map(
    questionSegments(message).map(({ question }) => [question.id, question]),
  );
  if (
    oldQuestions.some(({ question }) => {
      const next = nextQuestions.get(question.id);
      return !next || (question.status !== "pending" && next.status === "pending");
    })
  )
    return true;
  return (
    message.run?.status === "running" &&
    previous.run?.status !== "running" &&
    previous.run?.status !== "awaiting_input" &&
    previous.run?.status !== "interrupted"
  );
}

function mergeMessages(
  current: ChatMessage[],
  incoming: ChatMessage[],
  activeRequestId?: string | null,
) {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    adoptServerTime(byId, message);
    // History can lag the stream; keep its request-owned assistant until transport cleanup.
    if (
      activeRequestId &&
      message.run?.runId &&
      current.some(
        (existing) =>
          existing.requestId === activeRequestId && existing.run?.runId === message.run?.runId,
      )
    )
      continue;
    // A page read can race with the receipt or completed stream from this tab.
    const previous = byId.get(message.id);
    if (isOlderQuestionMessage(previous, message)) continue;
    if (previous?.requestId && questionSegments(message).length > 0) {
      byId.set(message.id, { ...message, requestId: previous.requestId });
    } else {
      byId.set(message.id, message);
    }
    if (message.run?.runId) {
      for (const [id, existing] of byId) {
        if (id !== message.id && existing.requestId && existing.run?.runId === message.run.runId)
          byId.delete(id);
      }
    }
  }
  return sortMessages([...byId.values()]);
}

export function getUnsettledAgentQuestion(message: ChatMessage) {
  const question = questionSegments(message).at(-1)?.question;
  if (
    question?.status === "pending" ||
    message.run?.status === "awaiting_input" ||
    message.run?.status === "running" ||
    message.run?.status === "interrupted"
  )
    return question;
}

function isHistoryOwner(state: AgentState, projectId: string, userId?: string) {
  return state.activeProjectId === projectId && (!userId || state.activeUserId === userId);
}

export const useAgentStore = create<AgentState>()((set, get) => ({
  isOpen: false,
  isWorking: false,
  agentPanelWidth: readPersistedAgentPanelWidth(),
  agentPanelSide: readPersistedAgentPanelSide(),
  isMaximized: false,
  chatHistory: [],
  composerDraft: "",
  selectedSkillId: null,
  pendingComposerSkill: null,
  pendingComposerReferences: [],
  chatScrollRequest: 0,
  activeProjectId: null,
  activeUserId: null,
  historyHydratedProjectId: null,
  activeRequestId: null,
  activeRunId: null,
  agentEventsByRunId: {},
  lastExecutedActions: [],
  abortController: null,
  editorRef: null,
  selectedShapeInfo: null,

  ...createAgentPreferenceState(set, get),

  setEditor: (editor) =>
    set((s) => (s.editorRef === editor ? s : { editorRef: editor, pendingComposerReferences: [] })),
  setSelectedShapeInfo: (info) =>
    set((state) => {
      const current = state.selectedShapeInfo;
      if (current === info) return state;
      if (
        current &&
        info &&
        current.count === info.count &&
        current.items.length === info.items.length &&
        current.items.every((item, index) => {
          const next = info.items[index];
          return (
            item.id === next.id &&
            item.type === next.type &&
            item.label === next.label &&
            item.thumbnailUrl === next.thumbnailUrl
          );
        })
      )
        return state;
      return { selectedShapeInfo: info };
    }),

  togglePanel: () => set((s) => ({ isOpen: !s.isOpen })),
  openPanel: () => set({ isOpen: true }),
  closePanel: () => set({ isOpen: false }),
  setAgentPanelWidth: (width) => {
    const nextWidth = clampAgentPanelWidth(width);
    persistAgentPanelWidth(nextWidth);
    set({ agentPanelWidth: nextWidth });
  },
  setAgentPanelSide: (side) => {
    persistAgentPanelSide(side);
    set({ agentPanelSide: side });
  },
  toggleAgentPanelSide: () => {
    const nextSide = get().agentPanelSide === "left" ? "right" : "left";
    persistAgentPanelSide(nextSide);
    set({ agentPanelSide: nextSide });
  },
  setMaximized: (isMaximized) => set({ isMaximized }),
  toggleMaximized: () => set((s) => ({ isMaximized: !s.isMaximized })),
  setComposerDraft: (draft) => set({ composerDraft: draft }),
  setSelectedSkillId: (skillId) =>
    set({ selectedSkillId: isOfficialSkillId(skillId) ? skillId : null }),
  // The panel unmounts when collapsed. Deliver once, after its draft has hydrated.
  requestComposerReference: (shapeId) =>
    set(({ pendingComposerReferences: ids }) => ({
      isOpen: true,
      pendingComposerReferences: ids.includes(shapeId) ? ids : [...ids, shapeId],
    })),
  takeComposerReferences: () => {
    const ids = get().pendingComposerReferences;
    if (ids.length) set({ pendingComposerReferences: [] });
    return ids;
  },
  requestComposerSkill: (skill) =>
    set({
      pendingComposerSkill: skill && isOfficialSkillId(skill.skillId) ? skill : null,
    }),
  requestChatScrollToBottom: () => set((s) => ({ chatScrollRequest: s.chatScrollRequest + 1 })),

  addMessage: (role, content, mode = "agent") => {
    const id = generateId();
    const message: ChatMessage = {
      id,
      role,
      mode,
      segments: [{ type: "text", content }],
      timestamp: nextTimestamp(get().chatHistory),
      ...(role === "assistant" && mode === "agent" && get().activeRequestId
        ? { requestId: get().activeRequestId!, run: { status: "running" as const } }
        : {}),
    };
    set((s) => ({ chatHistory: [...s.chatHistory, message] }));
    return id;
  },
  addMessageSegments: (role, segments, mode = "agent") => {
    const id = generateId();
    const message: ChatMessage = {
      id,
      role,
      mode,
      segments,
      timestamp: nextTimestamp(get().chatHistory),
    };
    set((s) => ({ chatHistory: [...s.chatHistory, message] }));
    return id;
  },
  removeMessage: (messageId) =>
    set((state) => ({
      chatHistory: state.chatHistory.filter((message) => message.id !== messageId),
    })),

  confirmMessage: (messageId, serverId) =>
    set((state) => ({
      chatHistory: state.chatHistory.map((message) =>
        message.id === messageId ? { ...message, serverId } : message,
      ),
    })),

  upsertSteeringMessage: (projectId, requestId, runId, message) => {
    if (!get().isActiveRequest(projectId, requestId) || get().activeRunId !== runId) return;
    set((state) => ({
      chatHistory: mergeMessages(
        state.chatHistory,
        [toChatMessage(message)],
        state.activeRequestId,
      ),
    }));
  },

  appendToLastAssistant: (chunk) => {
    set((s) => {
      const history = [...s.chatHistory];
      const index = assistantMutationIndex(s);
      const last = history[index];
      if (last?.role !== "assistant") return s;
      const segments = [...last.segments];
      const lastSeg = segments[segments.length - 1];
      if (lastSeg?.type === "text") {
        segments[segments.length - 1] = { ...lastSeg, content: lastSeg.content + chunk };
      } else {
        segments.push({ type: "text", content: chunk });
      }
      history[index] = { ...last, segments };
      return { chatHistory: history };
    });
  },

  startTextSegment: () => {
    set((s) => {
      const history = [...s.chatHistory];
      const index = assistantMutationIndex(s);
      const last = history[index];
      if (last?.role !== "assistant") return s;
      const lastSeg = last.segments[last.segments.length - 1];
      if (lastSeg?.type === "text" && lastSeg.content === "") return s;
      history[index] = {
        ...last,
        segments: [...last.segments, { type: "text", content: "" }],
      };
      return { chatHistory: history };
    });
  },

  setWorking: (working) => set({ isWorking: working }),

  setAbortController: (controller) => set({ abortController: controller }),

  setActiveProject: (projectId, userId) => {
    const state = get();
    if (state.activeProjectId === projectId && (!userId || state.activeUserId === userId)) return;
    state.abortController?.abort();
    set({
      activeProjectId: projectId,
      activeUserId: userId ?? null,
      historyHydratedProjectId: null,
      chatHistory: [],
      composerDraft: "",
      selectedSkillId: null,
      pendingComposerSkill: null,
      pendingComposerReferences: [],
      agentEventsByRunId: {},
      activeRequestId: null,
      activeRunId: null,
      abortController: null,
      isWorking: false,
    });
  },

  beginRequest: (projectId, requestId, controller) => {
    get().abortController?.abort();
    set({
      activeProjectId: projectId,
      activeRequestId: requestId,
      activeRunId: null,
      abortController: controller,
      isWorking: true,
    });
  },

  beginQuestionResume: (
    projectId,
    runId,
    questionId,
    requestId,
    controller,
    questionStatus = "pending",
  ) => {
    const state = get();
    if (state.activeProjectId !== projectId || state.isWorking) return false;
    const target = state.chatHistory.find(
      (message) =>
        message.role === "assistant" &&
        message.run?.runId === runId &&
        questionSegments(message).some(
          (segment) =>
            segment.question.id === questionId && segment.question.status === questionStatus,
        ),
    );
    if (!target) return false;
    set({
      activeRequestId: requestId,
      activeRunId: runId,
      abortController: controller,
      isWorking: true,
      chatHistory: state.chatHistory.map((message) =>
        message === target ? { ...message, requestId } : message,
      ),
    });
    return true;
  },

  applyQuestion: (projectId, { assistantMessageId, question }, requestId) => {
    const state = get();
    if (state.activeProjectId !== projectId) return;
    if (requestId && !state.isActiveRequest(projectId, requestId)) return;
    if (requestId && state.activeRunId && state.activeRunId !== question.runId) return;
    const target = requestId
      ? state.chatHistory[assistantMutationIndex(state)]
      : state.chatHistory.find((message) => message.id === assistantMessageId);
    if (target?.role !== "assistant") return;
    if (target.run?.runId && target.run.runId !== question.runId) return;
    const previous = questionSegments(target).find(
      (segment) => segment.question.id === question.id,
    );
    if (previous && previous.question.status !== "pending" && question.status === "pending") return;
    const segment = { type: "question", question } as const;
    let status = target.run?.status ?? "running";
    if (question.status === "pending") status = "awaiting_input";
    else if (question.status === "cancelled") status = "cancelled";
    else if (requestId && previous?.question.status === "pending" && status === "awaiting_input") {
      status = "running";
    }
    set({
      chatHistory: state.chatHistory.flatMap((message) => {
        if (message !== target) return message.id === assistantMessageId ? [] : [message];
        return [
          {
            ...target,
            id: assistantMessageId,
            run: { ...target.run, runId: question.runId, status },
            segments: previous
              ? target.segments.map((part) => (part === previous ? segment : part))
              : [...target.segments, segment],
          },
        ];
      }),
    });
  },

  finishRequest: (requestId, keepRunning = false) => {
    if (get().activeRequestId !== requestId) return;
    const message = get().chatHistory.find((item) => item.requestId === requestId);
    if (!keepRunning && message?.run?.status === "running")
      get().updateRequestRun(requestId, { status: "interrupted" });
    set({ activeRequestId: null, abortController: null, isWorking: false });
  },

  updateRequestRun: (requestId, run) =>
    set((state) => ({
      chatHistory: state.chatHistory.map((message) => {
        if (message.requestId !== requestId) return message;
        // Transport cleanup must not overwrite an already received server terminal result.
        if (message.run && message.run.status !== "running") return message;
        return { ...message, run: { ...message.run, ...run } };
      }),
    })),

  isActiveRequest: (projectId, requestId) => {
    const state = get();
    return state.activeProjectId === projectId && state.activeRequestId === requestId;
  },

  clearHistory: () =>
    set({
      historyHydratedProjectId: null,
      chatHistory: [],
      composerDraft: "",
      selectedSkillId: null,
      pendingComposerSkill: null,
      pendingComposerReferences: [],
      activeRunId: null,
      agentEventsByRunId: {},
    }),

  hydrateMessages: (projectId, messages, userId) => {
    if (!isHistoryOwner(get(), projectId, userId)) return;
    set((state) => ({
      historyHydratedProjectId: projectId,
      chatHistory: mergeMessages(
        state.chatHistory.filter(
          (message) =>
            message.id.startsWith("msg-") ||
            (state.activeRequestId && message.requestId === state.activeRequestId) ||
            questionSegments(message).length > 0,
        ),
        messages.map(toChatMessage),
        state.activeRequestId,
      ),
    }));
  },

  prependOlderMessages: (projectId, messages, userId) => {
    if (!isHistoryOwner(get(), projectId, userId)) return;
    set((state) => ({
      chatHistory: mergeMessages(
        state.chatHistory,
        messages.map(toChatMessage),
        state.activeRequestId,
      ),
    }));
  },

  appendNewerMessages: (projectId, messages, userId) => {
    if (!isHistoryOwner(get(), projectId, userId)) return;
    set((state) => ({
      chatHistory: mergeMessages(
        state.chatHistory,
        messages.map(toChatMessage),
        state.activeRequestId,
      ),
    }));
  },

  hydrateAgentEvents: (projectId, events, userId) => {
    if (!isHistoryOwner(get(), projectId, userId)) return;
    const eventsByRunId: Record<string, AgentEvent[]> = {};
    for (const event of events) {
      eventsByRunId[event.runId] ??= [];
      eventsByRunId[event.runId].push(event);
    }

    set({
      activeRunId: get().activeRequestId ? get().activeRunId : (events.at(-1)?.runId ?? null),
      agentEventsByRunId: eventsByRunId,
    });
  },

  setActiveRunId: (runId) => {
    const requestId = get().activeRequestId;
    if (requestId) get().updateRequestRun(requestId, { runId, status: "running" });
    set({ activeRunId: runId });
  },

  interrupt: () => {
    const { abortController, activeRequestId, chatHistory } = get();
    if (abortController) {
      const activeMessage = chatHistory.find((message) => message.requestId === activeRequestId);
      if (
        activeRequestId &&
        !activeMessage?.segments.some((segment) => segment.type === "question")
      ) {
        get().updateRequestRun(activeRequestId, { status: "cancelled" });
      }
      abortController.abort();
      set({ abortController: null, activeRequestId: null, isWorking: false });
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
      const index = assistantMutationIndex(s);
      const last = history[index];
      if (last?.role !== "assistant") return s;
      const existing = last.segments
        .filter((seg): seg is { type: "action"; action: ActionStatus } => seg.type === "action")
        .filter((seg) => seg.action.type === action.type);
      const prevFailed = existing.filter((seg) => seg.action.status === "error").length;
      const enriched = prevFailed > 0 ? { ...action, attempt: prevFailed + 1 } : action;
      history[index] = {
        ...last,
        segments: [...last.segments, { type: "action", action: enriched }],
      };
      return { chatHistory: history };
    });
  },

  addErrorToLastAssistant: (segment: AgentMessageErrorSegment) => {
    set((state) => {
      const history = [...state.chatHistory];
      const index = assistantMutationIndex(state);
      const last = history[index];
      if (last?.role !== "assistant") return state;
      history[index] = {
        ...last,
        segments: [...last.segments.filter((item) => item.type !== "error"), segment],
      };
      return { chatHistory: history };
    });
  },

  setLastAssistantBrandKit: (segment) => {
    set((s) => {
      const history = [...s.chatHistory];
      const index = assistantMutationIndex(s);
      const last = history[index];
      if (last?.role !== "assistant") return s;
      const segments = last.segments.filter((item) => item.type !== "brand_kit");
      history[index] = {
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
      const index = assistantMutationIndex(s);
      const last = history[index];
      if (last?.role !== "assistant") return s;
      const segments = [...last.segments];
      for (let i = segments.length - 1; i >= 0; i--) {
        const seg = segments[i];
        if (
          seg.type === "action" &&
          seg.action.type === type &&
          (!updates.toolCallId || seg.action.toolCallId === updates.toolCallId)
        ) {
          segments[i] = { type: "action", action: { ...seg.action, ...updates } };
          didUpdate = true;
          break;
        }
      }
      history[index] = { ...last, segments };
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
      const index = assistantMutationIndex(s);
      const last = history[index];
      if (last?.role !== "assistant") return s;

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

      history[index] = { ...last, segments };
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
