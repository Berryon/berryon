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

test("processSSEEvent sets the active run id on run_started", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "");

  processSSEEvent(
    ["event: run_started", 'data: {"runId":"run-abc","model":"MiniMax-M3"}'].join("\n"),
    fakeEditor,
  );

  assert.equal(useAgentStore.getState().activeRunId, "run-abc");
});

test("processSSEEvent attaches the server-confirmed Brand Kit snapshot", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "");

  processSSEEvent(
    [
      "event: brand_context",
      'data: {"type":"brand_kit","status":"applied","brandKitId":"4fc8aca8-ab95-4f31-a2f3-af049cb7666d","brandNameAtGeneration":"MANKEE 馒奇"}',
    ].join("\n"),
    fakeEditor,
  );

  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "" },
    {
      type: "brand_kit",
      status: "applied",
      brandKitId: "4fc8aca8-ab95-4f31-a2f3-af049cb7666d",
      brandNameAtGeneration: "MANKEE 馒奇",
    },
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

test("processSSEEvent preserves awaiting submission generation status", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "我会保存这个方向。");

  processSSEEvent(
    [
      "event: action",
      'data: {"_type":"generation_task_submitted","taskId":"task-awaiting","projectId":"project-1","mediaType":"image","status":"awaiting_submission","prompt":"Saved direction","aspectRatio":"1:1"}',
    ].join("\n"),
    fakeEditor,
    { executeCanvasAction: noOpExecuteAction },
  );

  const taskSegment = useAgentStore.getState().chatHistory[0].segments[1];
  assert.ok(taskSegment?.type === "generation_task");
  assert.equal(taskSegment.status, "awaiting_submission");
});

test("processSSEEvent handles the backend generation submission stream shape", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "");

  const events = [
    "event: text_segment_start\ndata: {}",
    'event: message_delta\ndata: {"text":"我来为你生成一张新疆美景的图片。"}',
    "event: text_segment_end\ndata: {}",
    [
      "event: action_status",
      'data: {"type":"generate_image","label":"生成图片","status":"pending","taskId":"task-xj"}',
    ].join("\n"),
    [
      "event: action",
      'data: {"_type":"generation_task_submitted","taskId":"task-xj","projectId":"project-1","mediaType":"image","prompt":"Breathtaking Xinjiang landscape","aspectRatio":"16:9"}',
    ].join("\n"),
    "event: done\ndata: {}",
  ];

  for (const event of events) {
    processSSEEvent(event, fakeEditor, { executeCanvasAction: noOpExecuteAction });
  }

  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "我来为你生成一张新疆美景的图片。" },
    {
      type: "generation_task",
      taskId: "task-xj",
      mediaType: "image",
      status: "queued",
      prompt: "Breathtaking Xinjiang landscape",
      aspectRatio: "16:9",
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
