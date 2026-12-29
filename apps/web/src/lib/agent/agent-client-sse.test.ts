import assert from "node:assert/strict";
import test from "node:test";
import type { AgentQuestion } from "@repo/shared";
import { toast } from "sonner";
import { i18n } from "@/i18n";
import { useAgentStore } from "@/stores/use-agent-store";
import { postCanvasActionAck } from "./agent-action-ack";
import { processSSEEvent } from "./agent-sse-events";
import { inspirationPreview } from "./inspiration-previews";

function resetAgentStore(): void {
  useAgentStore.setState({
    activeProjectId: null,
    activeRequestId: null,
    activeRunId: null,
    agentEventsByRunId: {},
    chatHistory: [],
    composerDraft: "",
    selectedSkillId: null,
    lastExecutedActions: [],
    isWorking: false,
    abortController: null,
  });
}

const fakeEditor = {} as Parameters<typeof processSSEEvent>[1];
const noOpExecuteAction = () => true;

test("questions pause and continue one persisted assistant across successive streams", async () => {
  resetAgentStore();
  const projectId = "project";
  const runId = "22222222-2222-4222-8222-222222222222";
  const assistantMessageId = "33333333-3333-4333-8333-333333333333";
  const question: AgentQuestion = {
    id: "44444444-4444-4444-8444-444444444444",
    runId,
    toolCallId: "tool-call-1",
    question: {
      kind: "single",
      prompt: "Use square or portrait?",
      options: ["Square", "Portrait"],
    },
    status: "pending",
  };
  const question2: AgentQuestion = {
    ...question,
    id: "55555555-5555-4555-8555-555555555555",
    toolCallId: "tool-call-2",
  };
  const emit = (requestId: string, type: string, data: unknown) =>
    processSSEEvent(`event: ${type}\ndata: ${JSON.stringify(data)}`, fakeEditor, {
      request: { projectId, requestId },
    });
  const store = useAgentStore.getState();
  const assistant = () =>
    useAgentStore.getState().chatHistory.find((msg) => msg.role === "assistant");
  store.beginRequest(projectId, "initial", new AbortController());
  store.addMessage("user", "Original request");
  store.addMessage("assistant", "Checking the format.");
  await emit("initial", "run_started", { runId });
  await emit("initial", "question", { question, assistantMessageId });
  store.finishRequest("initial");
  assert.equal(assistant()?.id, assistantMessageId);
  assert.equal(assistant()?.run?.status, "awaiting_input");
  assert.equal(useAgentStore.getState().isWorking, false);

  const firstPage = {
    id: assistantMessageId,
    role: "assistant",
    createdAt: new Date().toISOString(),
    content: [{ type: "question", question }] as const,
    run: { runId, status: "awaiting_input" } as const,
  };
  store.hydrateMessages(projectId, [{ ...firstPage, content: [...firstPage.content] }]);
  assert.equal(
    store.beginQuestionResume(projectId, runId, question.id, "resume", new AbortController()),
    true,
  );
  assert.equal(
    store.beginQuestionResume(projectId, runId, question.id, "duplicate", new AbortController()),
    false,
  );
  await emit("resume", "question", {
    question: { ...question, status: "answered", answer: "Square" },
    assistantMessageId,
  });
  assert.equal(assistant()?.run?.status, "running");
  await emit("resume", "message_delta", { text: "Confirmed." });
  await emit("resume", "question", { question: question2, assistantMessageId });
  store.finishRequest("resume");

  store.appendNewerMessages(projectId, [{ ...firstPage, content: [...firstPage.content] }]);
  await emit("initial", "question", { question, assistantMessageId });
  assert.equal(assistant()?.id, assistantMessageId);
  assert.equal(assistant()?.run?.status, "awaiting_input");
  assert.deepEqual(
    assistant()?.segments.flatMap((segment) =>
      segment.type === "question" ? [segment.question.status] : [],
    ),
    ["answered", "pending"],
  );

  assert.equal(
    store.beginQuestionResume(
      projectId,
      runId,
      question2.id,
      "second-resume",
      new AbortController(),
    ),
    true,
  );
  await emit("second-resume", "question", {
    question: { ...question2, status: "answered", answer: "Portrait" },
    assistantMessageId,
  });
  await emit("second-resume", "done", { runId, status: "completed" });
  store.finishRequest("second-resume");
  assert.equal(assistant()?.run?.status, "completed");
  assert.equal(
    useAgentStore.getState().chatHistory.filter((item) => item.role === "assistant").length,
    1,
  );
});

test("Agent content rejection shows the localized not-allowed toast", async (context) => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "");
  context.mock.method(i18n, "t", () => "不允许");
  const errorToast = context.mock.method(toast, "error", () => "generation-content-blocked");
  await processSSEEvent(
    'event: action_status\ndata: {"type":"generate_image","label":"Generate","status":"error","errorCode":"GENERATION_CONTENT_BLOCKED","error":"Not allowed","toolCallId":"blocked-tool"}',
    fakeEditor,
  );
  assert.equal(errorToast.mock.callCount(), 1);
  assert.deepEqual(errorToast.mock.calls[0].arguments, [
    "不允许",
    { id: "generation-content-blocked" },
  ]);
});

test("tool statuses match invocation IDs, deduplicate, and ignore stale requests", async () => {
  resetAgentStore();
  const store = useAgentStore.getState();
  store.beginRequest("project", "request", new AbortController());
  store.addMessage("assistant", "");
  const emit = (toolCallId: string, status: string, requestId = "request") =>
    processSSEEvent(
      `event: action_status\ndata: ${JSON.stringify({ toolCallId, type: "read_canvas", label: "Read", status })}`,
      fakeEditor,
      { request: { projectId: "project", requestId } },
    );
  await emit("first", "pending");
  await emit("second", "pending");
  await emit("first", "success");
  await emit("first", "success");
  await emit("third", "pending", "stale");
  const actions = useAgentStore
    .getState()
    .chatHistory[0].segments.filter((segment) => segment.type === "action");
  assert.deepEqual(
    actions.map((segment) => [segment.action.toolCallId, segment.action.status]),
    [
      ["first", "success"],
      ["second", "pending"],
    ],
  );
  store.finishRequest("request");
});

test("processSSEEvent requests clearance only when generation is reached", async () => {
  let requested = 0;

  await processSSEEvent(
    'event: generation_clearance_required\ndata: {"toolName":"generate_image"}',
    fakeEditor,
    {
      requestGenerationClearance: async () => {
        requested += 1;
      },
    },
  );

  assert.equal(requested, 1);
  assert.equal(await processSSEEvent("event: heartbeat\ndata: {}", fakeEditor), null);
});

test("postCanvasActionAck retries transient failures before acknowledging success", async () => {
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts += 1;
    return new Response(null, { status: attempts < 3 ? 503 : 200 });
  };

  try {
    await postCanvasActionAck({
      runId: "22222222-2222-4222-8222-222222222222",
      projectId: "11111111-1111-4111-8111-111111111111",
      toolCallId: "tool-move",
      success: true,
    });
    assert.equal(attempts, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("processSSEEvent appends message deltas to the last assistant message", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "");

  processSSEEvent('event: message_delta\ndata: {"text":"正在分析视觉方向"}', fakeEditor);

  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "正在分析视觉方向" },
  ]);
});

test("processSSEEvent preserves retryable server error metadata", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "");

  processSSEEvent(
    [
      "event: error",
      'data: {"message":"这次没有完成，请重试。","code":"AGENT_PROTOCOL_VIOLATION","retryable":true}',
    ].join("\n"),
    fakeEditor,
  );

  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "" },
    {
      type: "error",
      message: "这次没有完成，请重试。",
      code: "AGENT_PROTOCOL_VIOLATION",
      retryable: true,
    },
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

test("processSSEEvent ignores events from a stale project request", () => {
  resetAgentStore();
  useAgentStore.getState().beginRequest("project-b", "request-b", new AbortController());
  useAgentStore.getState().addMessage("assistant", "");

  processSSEEvent('event: message_delta\ndata: {"text":"project-a leak"}', fakeEditor, {
    request: { projectId: "project-a", requestId: "request-a" },
  });

  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "" },
  ]);
});

test("processSSEEvent returns a correlated failure acknowledgement for a missing canvas target", async () => {
  resetAgentStore();
  const projectId = "11111111-1111-4111-8111-111111111111";
  const runId = "22222222-2222-4222-8222-222222222222";
  useAgentStore.getState().beginRequest(projectId, "request-1", new AbortController());

  const ack = await processSSEEvent(
    [
      "event: action",
      `data: {"_type":"move_shape","shapeId":"shape:missing","x":20,"y":30,"runId":"${runId}","projectId":"${projectId}","toolCallId":"tool-move"}`,
    ].join("\n"),
    fakeEditor,
    {
      request: { projectId, requestId: "request-1" },
      executeCanvasAction: () => false,
    },
  );

  assert.deepEqual(ack, {
    runId,
    projectId,
    toolCallId: "tool-move",
    success: false,
    error: "Canvas action or save failed",
  });
  assert.deepEqual(useAgentStore.getState().lastExecutedActions, []);
});

test("processSSEEvent returns the actual canvas after a successful layout action", async () => {
  resetAgentStore();
  const projectId = "11111111-1111-4111-8111-111111111111";
  const runId = "22222222-2222-4222-8222-222222222222";
  useAgentStore.getState().beginRequest(projectId, "request-1", new AbortController());
  const editor = {
    getCurrentPageShapes: () => [
      { id: "shape:hero", type: "geo", x: 20, y: 30, props: {}, meta: {} },
    ],
    getShapeGeometry: () => ({ bounds: { w: 100, h: 100 } }),
    getSelectedShapeIds: () => [],
    getViewportPageBounds: () => ({ x: 0, y: 0, w: 1200, h: 800 }),
  } as unknown as Parameters<typeof processSSEEvent>[1];

  const ack = await processSSEEvent(
    [
      "event: action",
      `data: {"_type":"move_shape","shapeId":"shape:hero","x":20,"y":30,"runId":"${runId}","projectId":"${projectId}","toolCallId":"tool-move"}`,
    ].join("\n"),
    editor,
    {
      request: { projectId, requestId: "request-1" },
      executeCanvasAction: () => true,
    },
  );

  assert.deepEqual(ack?.canvasContext?.shapes, [
    { id: "shape:hero", type: "geo", x: 20, y: 30, w: 100, h: 100 },
  ]);
});

test("processSSEEvent reports the server-assigned script shape id", async () => {
  resetAgentStore();
  const projectId = "11111111-1111-4111-8111-111111111111";
  const runId = "22222222-2222-4222-8222-222222222222";
  useAgentStore.getState().beginRequest(projectId, "request-1", new AbortController());

  const ack = await processSSEEvent(
    [
      "event: action",
      `data: {"_type":"create_script","shapeId":"shape:script","title":"Concept","content":"Camera paperweight","runId":"${runId}","projectId":"${projectId}","toolCallId":"tool-script"}`,
    ].join("\n"),
    fakeEditor,
    {
      request: { projectId, requestId: "request-1" },
      executeCanvasAction: () => true,
    },
  );

  assert.deepEqual(ack, {
    runId,
    projectId,
    toolCallId: "tool-script",
    success: true,
    canvasChange: {
      action: "create",
      shapeIds: ["shape:script"],
    },
  });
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

test("a split task retains its operation and source in the live assistant message", async () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "");
  const action = {
    _type: "generation_task_submitted",
    taskId: "split",
    projectId: "project-1",
    mediaType: "image",
    operation: "decompose",
    sourceShapeId: "shape:poster",
    prompt: "",
    aspectRatio: "auto",
  };
  await processSSEEvent(`event: action\ndata: ${JSON.stringify(action)}`, fakeEditor, {
    executeCanvasAction: noOpExecuteAction,
  });
  const segment = useAgentStore
    .getState()
    .chatHistory[0].segments.find((item) => item.type === "generation_task");
  assert.equal(segment?.operation, "decompose");
  assert.equal(segment?.sourceShapeId, "shape:poster");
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
    'event: done\ndata: {"runId":"00000000-0000-4000-8000-000000000001","status":"completed"}',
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

test("canvas execution exceptions return a bounded failure acknowledgement", async () => {
  const correlation = {
    runId: "22222222-2222-4222-8222-222222222222",
    projectId: "11111111-1111-4111-8111-111111111111",
    toolCallId: "tool-move",
  };
  const action = { ...correlation, _type: "move_shape", shapeId: "shape:hero", x: 12, y: 15 };
  const event = `event: action\ndata: ${JSON.stringify(action)}`;
  for (const executeCanvasAction of [
    () => {
      throw new Error("private canvas data");
    },
    () => Promise.reject(new Error("private canvas data")),
  ]) {
    resetAgentStore();
    const ack = await processSSEEvent(event, fakeEditor, { executeCanvasAction });
    assert.deepEqual(ack, {
      ...correlation,
      success: false,
      error: "Canvas action or save failed",
    });
    assert.deepEqual(useAgentStore.getState().lastExecutedActions, []);
  }
  const ack = await processSSEEvent(event, fakeEditor, { executeCanvasAction: noOpExecuteAction });
  assert.deepEqual(ack, {
    ...correlation,
    success: false,
    error: "Canvas action completed but layout verification failed",
  });
  assert.equal(useAgentStore.getState().lastExecutedActions.length, 1);
});

test("invalid optional frames cannot mutate the store or prevent a later delta", async () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "");
  const before = useAgentStore.getState();
  let executions = 0;
  for (const type of [
    "brand_context",
    "run_started",
    "message_delta",
    "action",
    "action_status",
    "text",
    "error",
  ]) {
    for (const data of ["{", "null", "{}", '{"_type":"move_shape","text":1,"runId":42}']) {
      const ack = await processSSEEvent(`event: ${type}\ndata: ${data}`, fakeEditor, {
        executeCanvasAction: () => {
          executions++;
          return true;
        },
      });
      assert.equal(ack, null);
      assert.equal(useAgentStore.getState(), before, type);
    }
  }
  assert.equal(executions, 0);
  await processSSEEvent('event: message_delta\ndata: {"text":"next"}', fakeEditor);
  assert.deepEqual(useAgentStore.getState().chatHistory[0].segments, [
    { type: "text", content: "next" },
  ]);
});

test("invalid question, steering and completion frames still reject the stream", async () => {
  resetAgentStore();
  const store = useAgentStore.getState();
  const request = { projectId: "project", requestId: "request", claimDelivery: async () => null };
  store.beginRequest(request.projectId, request.requestId, new AbortController());
  store.setActiveRunId("run");
  for (const type of ["question", "question_client_delivery", "steering_applied", "done"]) {
    await assert.rejects(
      processSSEEvent(`event: ${type}\ndata: {`, fakeEditor, { request }),
      SyntaxError,
    );
  }
});

test("temporary image previews ignore stale requests and attach to the right visual action", async () => {
  resetAgentStore();
  const id = crypto.randomUUID(),
    projectId = "inspiration",
    requestId = "active",
    url = "https://search-image.deepseeksvc.com/image/session";
  const store = useAgentStore.getState();
  store.beginRequest(projectId, requestId, new AbortController());
  store.addMessage("assistant", "Here are two directions.");
  const emit = (event: string, data: unknown, request = requestId) =>
    processSSEEvent(`event: ${event}\ndata: ${JSON.stringify(data)}`, fakeEditor, {
      request: { projectId, requestId: request },
    });
  await emit("inspiration_previews", [{ id, url }], "stale");
  assert.equal(inspirationPreview(id), undefined);
  await emit("inspiration_previews", [{ id, url }]);
  const notes = {
    label: "Morning",
    light: "soft",
    composition: "offset",
    palette: "peach",
    material: "glass",
  };
  const webSearch = {
    mode: "text_to_image",
    cardLanguage: "zh",
    sources: [{ url: "https://example.org", title: "Morning" }],
    cards: [{ id, sourceIndex: 0, notes }],
    retrievedAt: new Date().toISOString(),
  };
  await emit("action_status", {
    toolCallId: "search",
    type: "web_search",
    status: "success",
    label: "Search",
    webSearch,
  });
  const action = useAgentStore
    .getState()
    .chatHistory.at(-1)
    ?.segments.find((s) => s.type === "action");
  assert.deepEqual(action?.action.webSearch, webSearch);
  assert.equal(inspirationPreview(id), url);
  assert.equal(JSON.stringify(action).includes(url), false);
  store.finishRequest(requestId);
});

test("film actions reach only the matching flow host and acknowledge its refreshed graph", async () => {
  resetAgentStore();
  const projectId = "11111111-1111-4111-8111-111111111111";
  const runId = "22222222-2222-4222-8222-222222222222";
  const result = { graph: { nodes: [], edges: [], selectedNodeIds: [] }, created: {} };
  for (const payload of [
    { _type: "edit_film", edit: { captions: false } },
    {
      _type: "request_film_audio",
      lines: [],
      music: { description: "Waves", durationSeconds: 10, instrumental: true },
    },
  ]) {
    const ids = { projectId, runId, toolCallId: payload._type };
    const action = { ...ids, ...payload, expectedRevision: "cut" };
    const event = `event: action\ndata: ${JSON.stringify(action)}`;
    const closed = await processSSEEvent(event, null, {
      flow: { projectId: "another", execute: () => assert.fail("Wrong film") },
    });
    assert.equal(closed?.success, false);
    const ack = await processSSEEvent(event, null, {
      flow: {
        projectId,
        execute: (received) => {
          assert.deepEqual(received, action);
          return { success: true, result };
        },
      },
    });
    assert.deepEqual(ack, { ...ids, success: true, error: undefined, flowResult: result });
  }
});
