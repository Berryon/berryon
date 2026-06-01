import assert from "node:assert/strict";
import test from "node:test";
import { useAgentStore } from "@/stores/use-agent-store";
import { processSSEEvent } from "./agent-sse-events";

function resetAgentStore(): void {
  useAgentStore.setState({
    activeRunId: null,
    agentEventsByRunId: {},
    chatHistory: [],
    composerDraft: "",
    selectedSkillId: null,
    lastExecutedActions: [],
  });
}

const fakeEditor = {} as Parameters<typeof processSSEEvent>[1];
const noOpExecuteAction = () => true;

test("processSSEEvent appends message deltas to the last assistant message", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "");

  processSSEEvent('event: message_delta\ndata: {"text":"正在分析视觉方向"}', fakeEditor);

  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "正在分析视觉方向" },
  ]);
});

test("processSSEEvent attaches submitted generation tasks to the last assistant message", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "我来生成一张图。");

  processSSEEvent(
    [
      "event: action",
      'data: {"_type":"generation_task_submitted","taskId":"task-1","projectId":"project-1","mediaType":"image","prompt":"Premium sunscreen bottle","aspectRatio":"1:1"}',
    ].join("\n"),
    fakeEditor,
    { executeCanvasAction: noOpExecuteAction },
  );

  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "我来生成一张图。" },
    {
      type: "generation_task",
      taskId: "task-1",
      mediaType: "image",
      status: "queued",
      prompt: "Premium sunscreen bottle",
      aspectRatio: "1:1",
      name: undefined,
    },
  ]);
});

test("processSSEEvent keeps generation submission errors inside the assistant message", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "我来生成一张图。");

  processSSEEvent(
    [
      "event: action_status",
      'data: {"type":"generate_image","label":"生成图片","status":"error","error":"generation queue unavailable"}',
    ].join("\n"),
    fakeEditor,
  );

  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "我来生成一张图。" },
    {
      type: "action",
      action: {
        type: "generate_image",
        label: "生成图片",
        status: "error",
        error: "generation queue unavailable",
      },
    },
  ]);
});

test("processSSEEvent ignores malformed data without corrupting message state", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "稳定内容");

  processSSEEvent("event: message_delta\ndata: {not-json", fakeEditor);

  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "稳定内容" },
  ]);
});
