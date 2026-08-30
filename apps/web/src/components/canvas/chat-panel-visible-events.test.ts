import assert from "node:assert/strict";
import test from "node:test";
import type { AgentEvent } from "@repo/shared";
import { getVisibleAgentEvents } from "./chat-panel-visible-events";

const baseEvent = {
  runId: "run-1",
  createdAt: "2026-08-06T00:00:00.000Z",
};

test("chat history owns generation submission errors so the event feed does not duplicate them", () => {
  const events: AgentEvent[] = [
    {
      ...baseEvent,
      id: "generation-limit",
      type: "tool_status",
      payload: {
        toolName: "generate_image",
        status: "error",
        errorCode: "ACTIVE_GENERATION_LIMIT_REACHED",
        errorDetails: { limit: 2, activeCount: 2 },
      },
    },
    {
      ...baseEvent,
      id: "canvas-error",
      type: "tool_status",
      payload: { toolName: "move_shape", status: "error", error: "Shape not found" },
    },
    {
      ...baseEvent,
      id: "model-input-error",
      type: "tool_status",
      payload: {
        toolName: "create_script",
        status: "error",
        errorCode: "MODEL_TOOL_INPUT_INVALID",
      },
    },
    {
      ...baseEvent,
      id: "model-semantic-error",
      type: "tool_status",
      payload: {
        toolName: "arrange_shapes",
        status: "error",
        errorCode: "MODEL_SUPERSEDED_SHAPE",
      },
    },
  ];

  expectEventIds(getVisibleAgentEvents(events, true), ["canvas-error"]);
  expectEventIds(getVisibleAgentEvents(events, false), ["generation-limit", "canvas-error"]);
});

function expectEventIds(events: AgentEvent[], expected: string[]) {
  assert.deepEqual(
    events.map((event) => event.id),
    expected,
  );
}
