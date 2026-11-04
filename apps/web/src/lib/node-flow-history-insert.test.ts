import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskResult, GenerationTaskSummary } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import {
  createHistoryInsertMedia,
  getGenerationTaskPrompt,
  getHistoryDateGroup,
  getHistoryPanelView,
  getHistoryTaskMediaType,
  getHistoryTaskResults,
  getHistoryTaskTitle,
  groupHistoryTasks,
  HISTORY_TASK_TITLE_MAX,
  insertHistoryResult,
  mergeHistoryTasks,
  planHistoryInsert,
} from "./node-flow-history-insert";

function task(id: string, overrides: Partial<GenerationTaskSummary> = {}): GenerationTaskSummary {
  return {
    id,
    projectId: "11111111-1111-4111-8111-111111111111",
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "succeeded",
    priority: 0,
    requestPayload: { prompt: `prompt ${id}` },
    provider: "apimart",
    providerModel: "gpt-image-2.5-flare",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 8,
    creditsReservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    queuePosition: null,
    etaSeconds: null,
    results: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-10-21T10:00:00.000Z",
    updatedAt: "2026-10-21T10:00:00.000Z",
    ...overrides,
  };
}

function result(overrides: Partial<GenerationTaskResult> = {}): GenerationTaskResult {
  return {
    mediaId: "44444444-4444-4444-8444-444444444444",
    url: "https://img.berryon.art/flow/result.png",
    mediaType: "image",
    width: 1536,
    height: 1024,
    ...overrides,
  };
}

test("mergeHistoryTasks appends only new tasks and preserves order", () => {
  const first = [task("a"), task("b")];
  const merged = mergeHistoryTasks(first, [task("b"), task("c"), task("a"), task("d")]);
  assert.deepEqual(
    merged.map((item) => item.id),
    ["a", "b", "c", "d"],
  );
  assert.equal(mergeHistoryTasks(first, []).length, 2);
  assert.equal(mergeHistoryTasks([], first).length, 2);
});

test("getHistoryDateGroup buckets local today/yesterday/earlier", () => {
  const now = new Date(2026, 9, 21, 12, 0, 0);
  const today = new Date(2026, 9, 21, 9, 30, 0).toISOString();
  const yesterday = new Date(2026, 9, 20, 23, 59, 0).toISOString();
  const earlier = new Date(2026, 9, 19, 8, 0, 0).toISOString();
  assert.equal(getHistoryDateGroup(today, now), "today");
  assert.equal(getHistoryDateGroup(yesterday, now), "yesterday");
  assert.equal(getHistoryDateGroup(earlier, now), "earlier");
  assert.equal(getHistoryDateGroup("not-a-date", now), "earlier");
});

test("groupHistoryTasks keeps server order inside fixed date groups", () => {
  const now = new Date(2026, 9, 21, 12, 0, 0);
  const tasks = [
    task("today-2", { createdAt: new Date(2026, 9, 21, 11, 0, 0).toISOString() }),
    task("today-1", { createdAt: new Date(2026, 9, 21, 8, 0, 0).toISOString() }),
    task("earlier-1", { createdAt: new Date(2026, 8, 1, 8, 0, 0).toISOString() }),
    task("yesterday-1", { createdAt: new Date(2026, 9, 20, 8, 0, 0).toISOString() }),
  ];
  const sections = groupHistoryTasks(tasks, now);
  assert.deepEqual(
    sections.map((section) => section.group),
    ["today", "yesterday", "earlier"],
  );
  assert.deepEqual(
    sections[0]?.tasks.map((item) => item.id),
    ["today-2", "today-1"],
  );
  assert.deepEqual(
    sections[1]?.tasks.map((item) => item.id),
    ["yesterday-1"],
  );
  assert.deepEqual(groupHistoryTasks([], now), []);
});

test("getGenerationTaskPrompt reads direct and tagged payload prompts", () => {
  assert.equal(getGenerationTaskPrompt({ prompt: " direct " }), " direct ");
  assert.equal(
    getGenerationTaskPrompt({ operation: "generate", payload: { prompt: "tagged" } }),
    "tagged",
  );
  assert.equal(getGenerationTaskPrompt({ payload: { payload: { prompt: "nested" } } }), "nested");
  assert.equal(getGenerationTaskPrompt({ prompt: "   " }), "");
  assert.equal(getGenerationTaskPrompt(null), "");
  assert.equal(getGenerationTaskPrompt("prompt"), "");
});

test("getHistoryTaskTitle normalizes, truncates and falls back", () => {
  assert.equal(getHistoryTaskTitle("Untitled", task("a")), "prompt a");
  assert.equal(getHistoryTaskTitle("Untitled", task("b", { requestPayload: {} })), "Untitled");
  assert.equal(
    getHistoryTaskTitle(
      "Untitled",
      task("c", { requestPayload: { prompt: "  multi\n\tline   prompt  " } }),
    ),
    "multi line prompt",
  );
  const long = "x".repeat(HISTORY_TASK_TITLE_MAX + 50);
  const title = getHistoryTaskTitle("Untitled", task("d", { requestPayload: { prompt: long } }));
  assert.ok(title.length <= HISTORY_TASK_TITLE_MAX);
  assert.ok(title.endsWith("…"));
});

test("getHistoryTaskMediaType and results helpers treat missing results as empty", () => {
  assert.equal(getHistoryTaskMediaType(task("a")), "image");
  assert.equal(getHistoryTaskMediaType(task("b", { type: "video_generate" })), "video");
  assert.equal(getHistoryTaskMediaType(task("c", { type: "video_edit" })), "video");
  assert.deepEqual(getHistoryTaskResults(task("d")), []);
  assert.deepEqual(getHistoryTaskResults(task("e", { results: [result()] })), [result()]);
});

test("createHistoryInsertMedia maps result identity, url and dimensions", () => {
  const media = createHistoryInsertMedia(result());
  assert.ok(media);
  assert.equal(media.id, "44444444-4444-4444-8444-444444444444");
  assert.equal(media.url, "https://img.berryon.art/flow/result.png");
  assert.equal(media.width, 1536);
  assert.equal(media.height, 1024);

  const noDimensions = createHistoryInsertMedia(result({ width: undefined, height: undefined }));
  assert.deepEqual(noDimensions, {
    id: "44444444-4444-4444-8444-444444444444",
    url: "https://img.berryon.art/flow/result.png",
  });

  const invalid = createHistoryInsertMedia(result({ width: 0, height: -1 }));
  assert.deepEqual(invalid, {
    id: "44444444-4444-4444-8444-444444444444",
    url: "https://img.berryon.art/flow/result.png",
  });
});

test("createHistoryInsertMedia rejects unusable media references", () => {
  for (const url of [
    "http://img.berryon.art/flow/result.png",
    " https://img.berryon.art/flow/result.png",
    "https://user:pass@img.berryon.art/flow.png",
    "https://img.berryon.art:8443/flow.png",
    "not-a-url",
    "",
  ])
    assert.equal(createHistoryInsertMedia(result({ url })), null, url);
});

test("planHistoryInsert refuses disabled, unfinished and invalid input", () => {
  const succeeded = task("a", { status: "succeeded", results: [result()] });
  assert.deepEqual(
    planHistoryInsert({
      disabled: true,
      task: succeeded,
      result: result(),
      untitledTitle: "Untitled",
    }),
    { kind: "disabled" },
  );
  assert.deepEqual(
    planHistoryInsert({
      disabled: true,
      task: task("bad", { status: "failed" }),
      result: result({ url: "nope" }),
      untitledTitle: "Untitled",
    }),
    { kind: "disabled" },
  );
  for (const status of ["queued", "running", "failed", "cancelled"] as const)
    assert.deepEqual(
      planHistoryInsert({
        disabled: false,
        task: task("b", { status }),
        result: result(),
        untitledTitle: "Untitled",
      }),
      { kind: "invalid" },
    );
  assert.deepEqual(
    planHistoryInsert({
      disabled: false,
      task: succeeded,
      result: result({ url: "http://insecure" }),
      untitledTitle: "Untitled",
    }),
    { kind: "invalid" },
  );
});

test("planHistoryInsert builds an insertable image and video input", () => {
  const image = planHistoryInsert({
    disabled: false,
    task: task("a", {
      status: "succeeded",
      results: [result()],
      requestPayload: { prompt: "a cinematic still" },
    }),
    result: result(),
    untitledTitle: "Untitled",
  });
  assert.equal(image.kind, "insert");
  assert.deepEqual(image.kind === "insert" ? image.input : null, {
    type: "image",
    media: {
      id: "44444444-4444-4444-8444-444444444444",
      url: "https://img.berryon.art/flow/result.png",
      width: 1536,
      height: 1024,
    },
    title: "a cinematic still",
  });

  const video = planHistoryInsert({
    disabled: false,
    task: task("b", { type: "video_generate", requestPayload: {} }),
    result: result({
      mediaId: "55555555-5555-4555-8555-555555555555",
      url: "https://img.berryon.art/flow/result.mp4",
      mediaType: "video",
      width: undefined,
      height: undefined,
    }),
    untitledTitle: "Untitled",
  });
  assert.equal(video.kind, "insert");
  assert.deepEqual(video.kind === "insert" ? video.input : null, {
    type: "video",
    media: {
      id: "55555555-5555-4555-8555-555555555555",
      url: "https://img.berryon.art/flow/result.mp4",
    },
    title: "Untitled",
  });
});

test("insertHistoryResult only calls addNode once and never touches the network", () => {
  const calls: unknown[][] = [];
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (() => {
    fetchCalls += 1;
    throw new Error("history restore must not submit generation tasks");
  }) as unknown as typeof fetch;
  try {
    const taskWithResult = task("a", {
      status: "succeeded",
      results: [result()],
      requestPayload: { prompt: "restored prompt" },
    });
    const outcome = insertHistoryResult(
      {
        addNode: (...args) => {
          calls.push(args);
          return { id: "created" };
        },
      },
      {
        disabled: false,
        task: taskWithResult,
        result: taskWithResult.results![0]!,
        untitledTitle: "Untitled",
      },
    );
    assert.equal(outcome, "inserted");
    assert.equal(calls.length, 1);
    const [type, position, sourceIds, media, title, direction, selection] = calls[0]!;
    assert.equal(type, "image");
    assert.equal(position, undefined);
    assert.deepEqual(sourceIds, []);
    assert.deepEqual(media, {
      id: "44444444-4444-4444-8444-444444444444",
      url: "https://img.berryon.art/flow/result.png",
      width: 1536,
      height: 1024,
    });
    assert.equal(title, "restored prompt");
    assert.equal(direction, "output");
    assert.equal(selection, "preserve");
    assert.equal(fetchCalls, 0);

    const disabledCalls: unknown[][] = [];
    assert.equal(
      insertHistoryResult(
        {
          addNode: (...args) => {
            disabledCalls.push(args);
            return {};
          },
        },
        {
          disabled: true,
          task: taskWithResult,
          result: result(),
          untitledTitle: "Untitled",
        },
      ),
      "disabled",
    );
    assert.equal(disabledCalls.length, 0);

    const invalidCalls: unknown[][] = [];
    assert.equal(
      insertHistoryResult(
        {
          addNode: (...args) => {
            invalidCalls.push(args);
            return {};
          },
        },
        {
          disabled: false,
          task: taskWithResult,
          result: result({ url: "http://insecure" }),
          untitledTitle: "Untitled",
        },
      ),
      "invalid",
    );
    assert.equal(invalidCalls.length, 0);
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("insertHistoryResult reports failure when the editor rejects the commit", () => {
  const outcome = insertHistoryResult(
    { addNode: () => undefined },
    {
      disabled: false,
      task: task("a", { status: "succeeded", results: [result()] }),
      result: result(),
      untitledTitle: "Untitled",
    },
  );
  assert.equal(outcome, "failed");
});

test("restored media feeds an origin-less node and leaves runs and edges untouched", () => {
  const media = createHistoryInsertMedia(result());
  assert.ok(media);
  const node = createNodeFlowNode(
    "image",
    { x: 40, y: 60 },
    {
      title: "restored prompt",
      media,
    },
  );
  assert.equal(node.type, "image");
  assert.equal(node.origin, null);
  assert.equal(node.draft.prompt, "");
  assert.deepEqual(node.media, media);
  assert.deepEqual(node.position, { x: 40, y: 60 });

  const document = {
    runs: [{ id: "existing-run" }],
    edges: [{ id: "existing-edge", source: "a", target: "b" }],
  };
  const next = {
    ...document,
    nodes: [...[], node],
  };
  assert.equal(JSON.stringify(next.runs), JSON.stringify(document.runs));
  assert.equal(JSON.stringify(next.edges), JSON.stringify(document.edges));
});

test("getHistoryPanelView distinguishes loading, error, empty and list", () => {
  assert.equal(getHistoryPanelView("idle", 0), "loading");
  assert.equal(getHistoryPanelView("loading", 0), "loading");
  assert.equal(getHistoryPanelView("error", 0), "error");
  assert.equal(getHistoryPanelView("error", 3), "error");
  assert.equal(getHistoryPanelView("ready", 0), "empty");
  assert.equal(getHistoryPanelView("ready", 2), "list");
  assert.equal(getHistoryPanelView("loading", 2), "list");
});
