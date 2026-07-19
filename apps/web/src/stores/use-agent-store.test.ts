import assert from "node:assert/strict";
import test from "node:test";
import type { AgentEvent } from "@repo/shared";
import {
  AGENT_PANEL_DEFAULT_WIDTH,
  AGENT_PANEL_MAX_WIDTH,
  AGENT_PANEL_MIN_WIDTH,
  clampAgentPanelWidth,
  useAgentStore,
} from "./use-agent-store";

const baseEvent = {
  id: "event-1",
  runId: "run-1",
  createdAt: "2026-05-29T10:00:00.000Z",
};

function resetAgentStore(): void {
  useAgentStore.setState({
    activeRunId: null,
    agentEventsByRunId: {},
    chatHistory: [],
    composerDraft: "",
    composerSubmission: null,
    selectedSkillId: null,
    lastExecutedActions: [],
    agentPanelWidth: AGENT_PANEL_DEFAULT_WIDTH,
  });
}

test("useAgentStore clamps the resizable agent panel width", () => {
  resetAgentStore();

  assert.equal(useAgentStore.getState().agentPanelWidth, AGENT_PANEL_DEFAULT_WIDTH);
  assert.equal(clampAgentPanelWidth(100), AGENT_PANEL_MIN_WIDTH);
  assert.equal(clampAgentPanelWidth(900, 1600), AGENT_PANEL_MAX_WIDTH);
  assert.equal(clampAgentPanelWidth(900, 862), 542);
  assert.equal(clampAgentPanelWidth(400, 280), 280);

  useAgentStore.getState().setAgentPanelWidth(900);
  assert.equal(useAgentStore.getState().agentPanelWidth, AGENT_PANEL_MAX_WIDTH);
});

test("useAgentStore appends agent events by run without mutating chat history", () => {
  resetAgentStore();
  const event: AgentEvent = {
    ...baseEvent,
    type: "media_result",
    payload: {
      mediaType: "image",
      url: "https://cdn.berryon.art/result.webp",
      taskId: "task-1",
    },
  };

  useAgentStore.getState().appendAgentEvent(event);

  const state = useAgentStore.getState();
  assert.equal(state.activeRunId, "run-1");
  assert.deepEqual(state.agentEventsByRunId["run-1"], [event]);
  assert.deepEqual(state.chatHistory, []);
});

test("useAgentStore updates an existing event inside its run bucket", () => {
  resetAgentStore();
  const pendingEvent: AgentEvent = {
    ...baseEvent,
    type: "tool_status",
    payload: {
      toolName: "generate_image",
      status: "pending",
      taskId: "task-1",
    },
  };
  const successEvent: AgentEvent = {
    ...pendingEvent,
    payload: {
      ...pendingEvent.payload,
      status: "success",
    },
  };

  useAgentStore.getState().appendAgentEvent(pendingEvent);
  useAgentStore.getState().updateAgentEvent(successEvent);

  assert.deepEqual(useAgentStore.getState().agentEventsByRunId["run-1"], [successEvent]);
});

test("useAgentStore hydrates persisted agent events by run", () => {
  resetAgentStore();
  const firstRunEvent: AgentEvent = {
    ...baseEvent,
    type: "text_segment",
    payload: { role: "user", text: "First run" },
  };
  const secondRunEvent: AgentEvent = {
    ...baseEvent,
    id: "event-2",
    runId: "run-2",
    type: "text_segment",
    payload: { role: "assistant", text: "Latest run" },
  };

  useAgentStore.getState().hydrateAgentEvents([firstRunEvent, secondRunEvent]);

  const state = useAgentStore.getState();
  assert.equal(state.activeRunId, "run-2");
  assert.deepEqual(state.agentEventsByRunId, {
    "run-1": [firstRunEvent],
    "run-2": [secondRunEvent],
  });
});

test("useAgentStore clearHistory removes hydrated runtime events", () => {
  resetAgentStore();
  const event: AgentEvent = {
    ...baseEvent,
    type: "confirmation_request",
    payload: {
      confirmationId: "66666666-6666-4666-8666-666666666666",
      status: "pending",
      toolCallId: "toolu_delete_logo",
      toolName: "delete_shape",
      toolInput: { shapeId: "shape:logo-old" },
      title: "Confirm delete",
      message: "Delete the old logo from the canvas?",
      destructive: true,
    },
  };

  useAgentStore.getState().addMessage("assistant", "I need your confirmation.");
  useAgentStore.getState().hydrateAgentEvents([event]);
  useAgentStore.getState().clearHistory();

  const state = useAgentStore.getState();
  assert.deepEqual(state.chatHistory, []);
  assert.equal(state.activeRunId, null);
  assert.deepEqual(state.agentEventsByRunId, {});
});

test("useAgentStore tracks the selected Product Skill for the next chat turn", () => {
  resetAgentStore();

  useAgentStore.getState().setSelectedSkillId("logo_design");
  assert.equal(useAgentStore.getState().selectedSkillId, "logo_design");

  useAgentStore.getState().setSelectedSkillId(null);
  assert.equal(useAgentStore.getState().selectedSkillId, null);
});

test("useAgentStore queues a composer suggestion for immediate submission", () => {
  resetAgentStore();

  const prompt = "Create a premium campaign visual.";
  useAgentStore.getState().submitComposerSuggestion(prompt);

  const queued = useAgentStore.getState().composerSubmission;
  assert.equal(useAgentStore.getState().composerDraft, prompt);
  assert.equal(queued?.message, prompt);

  useAgentStore.getState().consumeComposerSubmission(queued?.id ?? -1);
  assert.equal(useAgentStore.getState().composerSubmission, null);
  assert.equal(useAgentStore.getState().composerDraft, prompt);
});

test("useAgentStore interrupt aborts the current request and leaves idle state", () => {
  resetAgentStore();
  const abortController = new AbortController();

  useAgentStore.setState({ abortController, isWorking: true });
  useAgentStore.getState().interrupt();

  assert.equal(abortController.signal.aborted, true);
  assert.equal(useAgentStore.getState().abortController, null);
  assert.equal(useAgentStore.getState().isWorking, false);
});

test("useAgentStore keeps generation task state inside the assistant message that submitted it", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "我来生成一张图。");

  const store = useAgentStore.getState() as unknown as {
    addGenerationTaskToLastAssistant?: (segment: {
      taskId: string;
      mediaType: "image" | "video";
      status: "queued";
      prompt: string;
      aspectRatio: string;
    }) => void;
    updateGenerationTaskByTaskId?: (
      taskId: string,
      updates: {
        status: "succeeded";
        results: Array<{ mediaId: string; url: string; mediaType: "image" }>;
      },
    ) => boolean;
  };

  assert.equal(typeof store.addGenerationTaskToLastAssistant, "function");
  assert.equal(typeof store.updateGenerationTaskByTaskId, "function");

  store.addGenerationTaskToLastAssistant?.({
    taskId: "task-1",
    mediaType: "image",
    status: "queued",
    prompt: "Premium sunscreen bottle on a sunlit beach",
    aspectRatio: "1:1",
  });
  const didUpdate = store.updateGenerationTaskByTaskId?.("task-1", {
    status: "succeeded",
    results: [
      {
        mediaId: "11111111-1111-4111-8111-111111111111",
        url: "https://cdn.berryon.art/result.webp",
        mediaType: "image",
      },
    ],
  });

  assert.equal(didUpdate, true);
  const assistantMessage = useAgentStore.getState().chatHistory[0];
  assert.deepEqual(assistantMessage.segments, [
    { type: "text", content: "我来生成一张图。" },
    {
      type: "generation_task",
      taskId: "task-1",
      mediaType: "image",
      status: "succeeded",
      prompt: "Premium sunscreen bottle on a sunlit beach",
      aspectRatio: "1:1",
      results: [
        {
          mediaId: "11111111-1111-4111-8111-111111111111",
          url: "https://cdn.berryon.art/result.webp",
          mediaType: "image",
        },
      ],
    },
  ]);
});
