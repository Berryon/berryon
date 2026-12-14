import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowImageDraft,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
  editIdleNodeFlow,
  getNodeFlowNodeSize,
  restoreNodeFlowDocument,
} from "./node-flow.ts";
import { copyNodeFlowSelection } from "./node-flow-editor-actions.ts";
import { createNodeFlowHistory } from "./node-flow-history.ts";
import { prepareNodeFlowResultApplication } from "./node-flow-result-apply.ts";
import {
  getNodeFlowResultBatches,
  getNodeFlowResultCount,
  selectNodeFlowResult,
} from "./node-flow-results.ts";

const projectId = "00000000-0000-4000-8000-000000000001";
function graph(): NodeFlowDocument {
  return {
    ...createNodeFlowDocument(),
    nodes: [
      createNodeFlowNode("image", { x: 100, y: 40 }, { id: "image", prompt: "Generate", count: 2 }),
    ],
  };
}
function completed(document = graph(), nodeId = "image", count: 1 | 2 | 3 | 4 = 2) {
  const configured = {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === nodeId ? { ...node, draft: { ...node.draft, count } } : node,
    ),
  };
  const run = createNodeFlowRun(configured, nodeId, projectId);
  const started = beginNodeFlowRun(configured, run);
  const task = {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded" as const,
    errorMessage: null,
    results: Array.from({ length: count }, (_, index) => ({
      mediaId: crypto.randomUUID(),
      url: `https://img.berryon.ai/${run.id}-${index}.png`,
      mediaType: "image" as const,
      width: index === 0 ? 2048 : 1024,
      height: 1024,
    })),
  };
  return { doc: applyNodeFlowTask(started, run.id, task), started, run, task };
}
const owner = (document: NodeFlowDocument, id = "image") =>
  document.nodes.find((node) => node.id === id)!;

test("fresh two and four result batches remain on the same owner without new nodes or edges", () => {
  for (const count of [2, 4] as const) {
    const original = graph();
    const before = JSON.stringify(original);
    const { doc, run, task } = completed(original, "image", count);
    assert.equal(JSON.stringify(original), before);
    assert.equal(doc.nodes.length, original.nodes.length);
    assert.equal(doc.edges, original.edges);
    assert.deepEqual(owner(doc).resultHistory, [
      { runId: run.id, mediaIds: task.results.map((result) => result.mediaId) },
    ]);
    assert.deepEqual(
      getNodeFlowResultBatches(doc, "image")[0].media.map((media) => media.id),
      task.results.map((result) => result.mediaId),
    );
    assert.equal(getNodeFlowResultCount(doc, "image"), count);
    assert.equal(nodeFlowDocumentSchema.safeParse(doc).success, true);
  }
});

test("main selection preserves graph and paid identity, stays selected after duplicate callbacks, and round trips", () => {
  const { doc, run, task } = completed();
  owner(doc).draft.count = 3;
  owner(doc).draft.promptParts = [{ type: "text", text: "Stale rich draft" }];
  const original = JSON.stringify(doc);
  const dimensions = getNodeFlowNodeSize(owner(doc));
  const selected = selectNodeFlowResult(doc, "image", run.id, task.results[1].mediaId);
  assert.equal(JSON.stringify(doc), original);
  assert.equal(selected.runs, doc.runs);
  assert.equal(selected.edges, doc.edges);
  assert.equal(owner(selected).id, "image");
  assert.deepEqual(owner(selected).position, { x: 225, y: 40 });
  assert.deepEqual(getNodeFlowNodeSize(owner(selected)), { width: 250, height: 250 });
  assert.equal(owner(selected).position.x + 125, owner(doc).position.x + dimensions.width / 2);
  assert.equal(owner(selected).position.y + 250, owner(doc).position.y + dimensions.height);
  assert.equal(owner(selected).media?.id, task.results[1].mediaId);
  assert.deepEqual(owner(selected).origin, { runId: run.id, mediaId: task.results[1].mediaId });
  assert.equal(owner(selected).draft.count, 3);
  assert.equal(owner(selected).draft.prompt, run.request.input.prompt);
  assert.deepEqual(owner(selected).draft.promptParts, run.promptParts);
  assert.deepEqual(owner(selected).resultHistory, owner(doc).resultHistory);
  assert.equal(applyNodeFlowTask(selected, run.id, task), selected);
  assert.equal(selectNodeFlowResult(selected, "image", run.id, task.results[1].mediaId), selected);
  const restored = restoreNodeFlowDocument(
    nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(selected))),
  );
  assert.equal(owner(restored).media?.id, task.results[1].mediaId);
  assert.equal(getNodeFlowResultCount(restored, "image"), 2);
});

test("rerunning retains every old group in document order without archive nodes", () => {
  const first = completed();
  const selected = selectNodeFlowResult(
    first.doc,
    "image",
    first.run.id,
    first.task.results[1].mediaId,
  );
  const second = completed(selected, "image", 4);
  assert.equal(second.started.nodes.length, first.doc.nodes.length);
  assert.equal(second.started.nodes[0].resultHistory, selected.nodes[0].resultHistory);
  assert.deepEqual(second.doc.nodes[0].resultHistory, [
    { runId: first.run.id, mediaIds: first.task.results.map((result) => result.mediaId) },
    { runId: second.run.id, mediaIds: second.task.results.map((result) => result.mediaId) },
  ]);
  assert.equal(second.doc.runs[0], first.doc.runs[0]);
  assert.equal(getNodeFlowResultCount(second.doc, "image"), 6);
  const oldMain = selectNodeFlowResult(
    second.doc,
    "image",
    first.run.id,
    first.task.results[1].mediaId,
  );
  assert.equal(owner(oldMain).media?.id, first.task.results[1].mediaId);
  assert.equal(owner(oldMain).draft.count, 4);
  assert.equal(applyNodeFlowTask(oldMain, second.run.id, second.task), oldMain);
});

test("every saved variant can independently feed video after Apply, reload, and two-step undo/redo", () => {
  const original = graph();
  const reference = createNodeFlowNode(
    "image",
    { x: -400, y: 40 },
    {
      id: "reference",
      media: { id: "uploaded-reference", url: "https://img.berryon.ai/reference.png" },
    },
  );
  original.nodes.push(reference);
  original.edges.push({ id: "reference-image", source: reference.id, target: "image" });
  const first = completed(original, "image", 2);
  const latest = completed(first.doc, "image", 4);
  const frozenRuns = structuredClone(latest.doc.runs);
  const frozenHistory = structuredClone(owner(latest.doc).resultHistory);
  for (const batch of getNodeFlowResultBatches(latest.doc, "image")) {
    for (const variant of batch.media) {
      const selected = selectNodeFlowResult(latest.doc, "image", batch.runId, variant.id);
      const application = prepareNodeFlowResultApplication(
        selected,
        "image",
        batch.runId,
        variant.id,
        "Selected variant",
      );
      assert.ok(application);
      const applied = application.populated.nodes.at(-1)!;
      assert.equal(applied.media?.id, variant.id);
      assert.deepEqual(applied.origin, { runId: batch.runId, mediaId: variant.id });
      assert.equal(applied.resultHistory, undefined);
      assert.equal(application.populated.edges, latest.doc.edges);
      assert.deepEqual(owner(application.populated).resultHistory, frozenHistory);
      assert.equal(owner(application.populated, "reference"), reference);
      const history = createNodeFlowHistory();
      history.record(selected, application.empty);
      history.record(application.empty, application.populated);
      const firstUndo = history.undo(application.populated);
      assert.equal(owner(firstUndo, applied.id).media, null);
      const secondUndo = history.undo(firstUndo);
      assert.deepEqual(secondUndo.nodes, selected.nodes);
      const redone = history.redo(history.redo(secondUndo));
      const video = createNodeFlowNode(
        "video",
        { x: applied.position.x + 500, y: applied.position.y },
        { id: "video", prompt: "Slow camera move" },
      );
      const connected = {
        ...redone,
        nodes: [...redone.nodes, video],
        edges: [...redone.edges, { id: "selected-video", source: applied.id, target: video.id }],
      };
      const restored = restoreNodeFlowDocument(
        nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(connected))),
      );
      const another = latest.task.results[0];
      const changedOwner = selectNodeFlowResult(restored, "image", latest.run.id, another.mediaId);
      const run = createNodeFlowRun(changedOwner, video.id, projectId);
      assert.equal(run.request.kind, "video");
      if (run.request.kind !== "video") throw new Error("Expected video run");
      assert.equal(run.request.input.startImage, variant.url);
      assert.deepEqual(run.inputs, [{ nodeId: applied.id, media: variant }]);
      assert.deepEqual(changedOwner.runs, frozenRuns);
      assert.deepEqual(owner(changedOwner, "reference").media, reference.media);
      assert.deepEqual(owner(changedOwner).resultHistory, frozenHistory);
    }
  }
});

test("a foreign single-image duplicate imports only that member before its own new batch", () => {
  const first = completed(graph(), "image", 4);
  const source = selectNodeFlowResult(
    first.doc,
    "image",
    first.run.id,
    first.task.results[2].mediaId,
  );
  const copied = copyNodeFlowSelection(source, source, ["image"]);
  const copyId = copied.nodeIds[0];
  assert.equal(owner(copied.document, copyId).resultHistory, undefined);
  assert.deepEqual(owner(copied.document, copyId).origin, owner(source).origin);
  assert.equal(getNodeFlowResultCount(copied.document, copyId), 1);
  assert.deepEqual(getNodeFlowResultBatches(copied.document, copyId), []);
  const second = completed(copied.document, copyId, 2);
  assert.equal(second.doc.nodes.length, copied.document.nodes.length);
  assert.deepEqual(owner(second.doc, copyId).resultHistory, [
    { runId: first.run.id, mediaIds: [first.task.results[2].mediaId] },
    { runId: second.run.id, mediaIds: second.task.results.map((result) => result.mediaId) },
  ]);
  assert.equal(getNodeFlowResultCount(second.doc, copyId), 3);
  assert.equal(
    selectNodeFlowResult(second.doc, copyId, first.run.id, first.task.results[0].mediaId),
    second.doc,
  );
  assert.equal(
    owner(
      selectNodeFlowResult(second.doc, copyId, first.run.id, first.task.results[2].mediaId),
      copyId,
    ).media?.id,
    first.task.results[2].mediaId,
  );
  assert.equal(second.doc.runs[0], first.doc.runs[0]);
});

test("existing key recovery and old active completion never convert or hide legacy split nodes", () => {
  const initial = graph();
  const run = createNodeFlowRun(initial, "image", projectId);
  const legacy = { ...initial, runs: [run] };
  const restored = restoreNodeFlowDocument(legacy);
  const recovering = beginNodeFlowRun(restored, { ...run, status: "submitting" });
  assert.equal(owner(recovering).resultHistory, undefined);
  assert.equal(recovering.runs[0].id, run.id);
  assert.deepEqual(recovering.runs[0].request, run.request);
  const task = {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded" as const,
    errorMessage: null,
    results: [0, 1].map((index) => ({
      mediaId: crypto.randomUUID(),
      url: `https://img.berryon.ai/legacy-${index}.png`,
      mediaType: "image" as const,
    })),
  };
  const oldDone = applyNodeFlowTask(recovering, run.id, task);
  assert.equal(oldDone.nodes.length, initial.nodes.length + 1);
  assert.equal(owner(oldDone).resultHistory, undefined);
  assert.deepEqual(getNodeFlowResultBatches(oldDone, "image"), []);
  const fresh = beginNodeFlowRun(oldDone, createNodeFlowRun(oldDone, "image", projectId));
  assert.equal(fresh.nodes.length, oldDone.nodes.length);
  assert.deepEqual(owner(fresh).resultHistory, [
    { runId: run.id, mediaIds: task.results.map((result) => result.mediaId) },
  ]);
});

test("selection restores model parameters and falls back only for an unsupported current count", () => {
  const initial = graph();
  const settings: NodeFlowImageDraft = {
    model: "nano-banana-2",
    imageSize: "2K",
    aspectRatio: "4:3",
  };
  owner(initial).draft.image = settings;
  const first = completed(initial, "image", 1);
  owner(first.doc).draft = {
    prompt: "Changed",
    count: 4,
    image: { model: "seedream-5-lite", imageSize: "3K", aspectRatio: "16:9" },
  };
  const selected = selectNodeFlowResult(
    first.doc,
    "image",
    first.run.id,
    first.task.results[0].mediaId,
  );
  assert.equal(owner(selected).draft.count, 1);
  assert.deepEqual(owner(selected).draft.image, settings);
  assert.equal(owner(selected).draft.prompt, "Generate");
  const fixed = graph();
  owner(fixed).draft.image = { model: "midjourney-v8.2", imageSize: "1K", aspectRatio: "1:1" };
  const four = completed(fixed, "image", 4);
  owner(four.doc).draft.count = 2;
  assert.equal(
    owner(selectNodeFlowResult(four.doc, "image", four.run.id, four.task.results[1].mediaId)).draft
      .count,
    4,
  );
});

test("locked or nonmember selections are no-ops and undo never rewrites run history", () => {
  const first = completed();
  assert.equal(
    selectNodeFlowResult(first.doc, "missing", first.run.id, first.task.results[0].mediaId),
    first.doc,
  );
  assert.equal(
    selectNodeFlowResult(first.doc, "image", crypto.randomUUID(), first.task.results[0].mediaId),
    first.doc,
  );
  assert.equal(
    selectNodeFlowResult(first.doc, "image", first.run.id, crypto.randomUUID()),
    first.doc,
  );
  const pending = beginNodeFlowRun(first.doc, createNodeFlowRun(first.doc, "image", projectId));
  assert.equal(
    selectNodeFlowResult(pending, "image", first.run.id, first.task.results[1].mediaId),
    pending,
  );
  assert.equal(
    editIdleNodeFlow(pending, (value) => ({
      ...value,
      nodes: value.nodes.map((node) => ({ ...node, resultHistory: [] })),
    })),
    pending,
  );
  const history = createNodeFlowHistory();
  const selected = selectNodeFlowResult(
    first.doc,
    "image",
    first.run.id,
    first.task.results[1].mediaId,
  );
  history.record(first.doc, selected);
  const undone = history.undo(selected);
  assert.deepEqual(undone.nodes, first.doc.nodes);
  assert.equal(undone.runs, first.doc.runs);
  assert.deepEqual(history.redo(undone).nodes, selected.nodes);
});

test("history count deduplicates stable media IDs and includes a current external main", () => {
  const first = completed();
  const repeated = { ...first.doc.runs[0], id: crypto.randomUUID() };
  first.doc.runs.push(repeated);
  owner(first.doc).resultHistory!.push({
    runId: repeated.id,
    mediaIds: repeated.results.map((result) => result.mediaId),
  });
  assert.equal(getNodeFlowResultCount(first.doc, "image"), 2);
  owner(first.doc).origin = null;
  owner(first.doc).media = { id: "uploaded", url: "https://img.berryon.ai/uploaded.png" };
  assert.equal(getNodeFlowResultCount(first.doc, "image"), 3);
  assert.equal(getNodeFlowResultCount(first.doc, "missing"), 0);
});

test("Select restores historical plain prompt and settings after incoming removal while preserving current count, geometry and unrelated edges", () => {
  const original = graph();
  const settings: NodeFlowImageDraft = {
    model: "seedream-5-lite",
    imageSize: "2K",
    aspectRatio: "16:9",
  };
  owner(original).position = { x: 1020, y: 340 };
  owner(original).size = { width: 442, height: 250 };
  owner(original).draft.image = settings;
  const reference = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    {
      id: "reference",
      media: { id: "reference-media", url: "https://img.berryon.ai/reference.png" },
    },
  );
  const middle = createNodeFlowNode("image", { x: 400, y: 0 }, { id: "middle" });
  const end = createNodeFlowNode("image", { x: 700, y: 0 }, { id: "end" });
  original.nodes.push(reference, middle, end);
  original.edges = [
    { id: "incoming", source: reference.id, target: "image" },
    { id: "other-1", source: reference.id, target: middle.id },
    { id: "other-2", source: middle.id, target: end.id },
  ];
  const first = completed(original, "image", 2);
  // No trustworthy selected-resource metadata: retain the measured source geometry.
  delete first.doc.runs[0].results[1].width;
  delete first.doc.runs[0].results[1].height;
  const edited = {
    ...first.doc,
    edges: first.doc.edges.filter((edge) => edge.id !== "incoming"),
    nodes: first.doc.nodes.map((node) =>
      node.id === "image"
        ? {
            ...node,
            draft: {
              prompt: "GN09 edited draft",
              count: 1 as const,
              image: {
                model: "seedream-5-lite" as const,
                imageSize: "3K" as const,
                aspectRatio: "1:1" as const,
              },
            },
          }
        : node,
    ),
  };
  const before = JSON.stringify(edited);
  const selected = selectNodeFlowResult(
    edited,
    "image",
    first.run.id,
    first.task.results[1].mediaId,
  );
  assert.equal(owner(selected).draft.prompt, "Generate");
  assert.deepEqual(owner(selected).draft.image, settings);
  assert.equal(owner(selected).draft.count, 1);
  assert.equal(owner(selected).position, owner(edited).position);
  assert.deepEqual(owner(selected).size, { width: 442, height: 250 });
  assert.equal(selected.edges, edited.edges);
  assert.deepEqual(
    selected.edges.map((edge) => edge.id),
    ["other-1", "other-2"],
  );
  assert.equal(selected.runs, edited.runs);
  assert.equal(selected.nodes.length, edited.nodes.length);
  assert.equal(JSON.stringify(edited), before);
  assert.equal(applyNodeFlowTask(selected, first.run.id, first.task), selected);
  const history = createNodeFlowHistory();
  history.record(edited, selected);
  const undone = history.undo(selected);
  assert.deepEqual(undone.nodes, edited.nodes);
  assert.equal(undone.runs, edited.runs);
});

function videoFixture(settings: NodeFlowVideoDraft) {
  const document = createNodeFlowDocument();
  const source = createNodeFlowNode(
    "image",
    { x: -400, y: 0 },
    { id: "source", media: { id: "frame-media", url: "https://img.berryon.ai/frame.png" } },
  );
  const video = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    { id: "video", prompt: "Move", video: settings },
  );
  document.nodes.push(source, video);
  document.edges.push({ id: "frame-video", source: source.id, target: video.id });
  const run = createNodeFlowRun(document, "video", projectId);
  const completed = applyNodeFlowTask(beginNodeFlowRun(document, run), run.id, {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded",
    errorMessage: null,
    results: [
      {
        mediaId: crypto.randomUUID(),
        mediaType: "video" as const,
        url: `https://img.berryon.ai/${run.id}.mp4`,
      },
    ],
  });
  return { completed, run: completed.runs.find((item) => item.id === run.id)! };
}

function selectVideoResult(completed: NodeFlowDocument, runId: string) {
  const run = completed.runs.find((item) => item.id === runId)!;
  return selectNodeFlowResult(completed, "video", run.id, run.results[0].mediaId);
}

test("Select restores the frozen video audio switch only for audio-capable models", () => {
  const muted = videoFixture({
    model: "seedance-2.0",
    mode: "first-frame",
    duration: 4,
    aspectRatio: "16:9",
    resolution: "720p",
    audio: false,
  });
  assert.equal(muted.run.request.kind, "video");
  if (muted.run.request.kind === "video") assert.equal(muted.run.request.input.audio, false);
  assert.deepEqual(owner(selectVideoResult(muted.completed, muted.run.id), "video").draft.video, {
    model: "seedance-2.0",
    mode: "first-frame",
    duration: 4,
    aspectRatio: "16:9",
    resolution: "720p",
    audio: false,
  });

  // Runs snapshotted before VI05 carry no audio field: capable models restore audio on.
  const legacy = videoFixture({
    model: "seedance-2.0",
    mode: "first-frame",
    duration: 4,
    aspectRatio: "16:9",
    resolution: "720p",
  });
  assert.equal(legacy.run.request.kind, "video");
  if (legacy.run.request.kind === "video") delete legacy.run.request.input.audio;
  assert.deepEqual(owner(selectVideoResult(legacy.completed, legacy.run.id), "video").draft.video, {
    model: "seedance-2.0",
    mode: "first-frame",
    duration: 4,
    aspectRatio: "16:9",
    resolution: "720p",
    audio: true,
  });

  const incapable = videoFixture({
    model: "veo-3.1-fast-generate-preview",
    mode: "first-frame",
    duration: 4,
    aspectRatio: "16:9",
  });
  assert.equal(incapable.run.request.kind, "video");
  if (incapable.run.request.kind === "video")
    assert.equal("audio" in incapable.run.request.input, false);
  const restored = owner(selectVideoResult(incapable.completed, incapable.run.id), "video").draft
    .video!;
  assert.equal("audio" in restored, false);
  assert.deepEqual(restored, {
    model: "veo-3.1-fast-generate-preview",
    mode: "first-frame",
    duration: 4,
    aspectRatio: "16:9",
  });
});

test("retakes bound history, retain copied origins and restore a deleted owner's takes on undo", () => {
  const first = completed();
  const copied = copyNodeFlowSelection(first.doc, first.doc, ["image"]);
  let doc = copied.document;
  for (let i = 0; i < 7; i++) doc = completed(doc).doc;
  assert.equal(owner(doc).resultHistory?.length, 3);
  assert.equal(doc.runs.length, 4);
  assert.equal(doc.runs[0].id, first.run.id);
  assert.equal(getNodeFlowResultCount(doc, "image"), 6);
  const history = createNodeFlowHistory();
  const deleted = editIdleNodeFlow(doc, (value) => ({ ...value, nodes: value.nodes.slice(1) }));
  assert.deepEqual(deleted.runs, [first.doc.runs[0]]);
  history.record(doc, deleted);
  const undone = editIdleNodeFlow(deleted, history.undo);
  assert.equal(getNodeFlowResultCount(undone, "image"), 6);
  assert.equal(undone.runs.at(-1)?.id, doc.runs.at(-1)?.id);
  assert.deepEqual(history.redo(undone).runs, deleted.runs);
});

test("film-sized project leaves room for retakes after 125 completed jobs", (t) => {
  let doc = createNodeFlowDocument();
  const connect = (source: string, target: string) =>
    doc.edges.push({ id: crypto.randomUUID(), source, target });
  const add = (
    type: NodeFlowNode["type"],
    index: number,
    options: Parameters<typeof createNodeFlowNode>[2],
  ) => {
    const node = createNodeFlowNode(type, { x: (index % 10) * 500, y: index * 320 }, options);
    doc.nodes.push(node);
    return node.id;
  };
  const text = Array.from({ length: 7 }, (_, i) =>
    add("text", i, { text: "Scene direction ".repeat(20) }),
  );
  const jobs = Array.from({ length: 50 }, (_, i) =>
    add(i < 26 ? "image" : "video", i, {
      title: `Shot ${i}`,
      prompt: "A tracking shot ".repeat(12),
      count: 1,
    }),
  );
  for (let i = 0; i < 20; ++i) {
    const id = add("audio", i, {
      media: {
        id: crypto.randomUUID(),
        url: `https://img.berryon.ai/assets/${crypto.randomUUID()}.mp3`,
      },
    });
    connect(text[i % 7], id);
  }
  const playlist = add("playlist", 0, {});
  const videos = jobs.slice(26);
  doc.nodes.at(-1)!.playlist = {
    clips: videos.map((nodeId) => ({ nodeId, trimStart: 0, trimEnd: 4 })),
  };
  doc.timeline = {
    shots: videos.map((nodeId) => ({ nodeId, trimStart: 0, trimEnd: 4 })),
    transition: "cut",
  };
  for (const [i, id] of jobs.entries()) {
    connect(text[i % 7], id);
    if (i >= 26) {
      connect(jobs[i - 26], id);
      connect(id, playlist);
    } else if (i >= 16) connect(jobs[i - 16], id);
  }
  assert.equal(doc.nodes.length, 78);
  assert.equal(doc.edges.length, 128);
  const originalRuns: NodeFlowDocument["runs"] = [];
  for (const [i, id] of jobs.entries()) {
    for (let take = 0; take < 2 + (i % 2); ++take) {
      const run = createNodeFlowRun(doc, id, projectId);
      const mediaId = crypto.randomUUID();
      const key = `projects/${projectId}/${run.request.kind}s/${mediaId}.${i < 26 ? "png" : "mp4"}`;
      const url = `https://img.berryon.ai/${key}`;
      const results = [
        {
          mediaId,
          mediaType: run.request.kind,
          url,
          key,
          coverUrl: i < 26 ? url : null,
          width: 1920,
          height: 1080,
        },
      ];
      const taskId = crypto.randomUUID();
      originalRuns.push({ ...run, status: "succeeded", taskId, results });
      doc = applyNodeFlowTask(beginNodeFlowRun(doc, run), run.id, {
        id: taskId,
        projectId,
        status: "succeeded",
        results,
        errorMessage: null,
      });
    }
  }
  const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
  const before = bytes({ ...doc, runs: originalRuns });
  const after = bytes(doc);
  t.diagnostic(`78 nodes, 128 edges, 125 takes: ${before} -> ${after} UTF-8 bytes`);
  assert.ok(after < before * 0.65);
  assert.equal(doc.runs.length, 125);
  const saved = nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(doc)));
  assert.ok(
    saved.runs.every(
      (run) => !("prompt" in run.request.input) && !run.inputs.length && !run.textInputs,
    ),
  );
  assert.ok(
    saved.runs.every((run) => !("key" in run.results[0]) && !("coverUrl" in run.results[0])),
  );
  assert.equal(getNodeFlowResultCount(saved, videos[1]), 3);
  for (const id of jobs) {
    const run = createNodeFlowRun(doc, id, projectId);
    const mediaId = crypto.randomUUID();
    doc = applyNodeFlowTask(beginNodeFlowRun(doc, run), run.id, {
      id: crypto.randomUUID(),
      projectId,
      status: "succeeded",
      errorMessage: null,
      results: [
        {
          mediaId,
          mediaType: run.request.kind,
          width: 1920,
          height: 1080,
          url: `https://img.berryon.ai/projects/${projectId}/${run.request.kind}s/${mediaId}.${run.request.kind === "image" ? "png" : "mp4"}`,
        },
      ],
    });
  }
  assert.equal(doc.runs.length, 150);
  t.diagnostic(`After a further 50 retakes: ${bytes(doc)} UTF-8 bytes`);
  assert.doesNotThrow(() => nodeFlowDocumentSchema.parse(doc));
});

test("compact takes support inline text mentions and switching after the script is removed", () => {
  const initial = graph();
  initial.nodes.push(
    createNodeFlowNode("text", { x: 0, y: 0 }, { id: "script", text: "upstream line" }),
  );
  initial.edges.push({ id: "line", source: "script", target: "image" });
  initial.nodes[0].draft.promptParts = [
    { type: "reference", nodeId: "script" },
    { type: "text", text: " at night" },
  ];
  const { doc, run, task } = completed(initial);
  const mediaId = task.results[1].mediaId;
  assert.ok(!JSON.stringify(doc.runs).includes("upstream line"));
  const applied = prepareNodeFlowResultApplication(doc, "image", run.id, mediaId, "copy");
  assert.equal(applied?.populated.nodes.at(-1)?.draft.prompt, "upstream line at night");
  doc.nodes.pop();
  doc.edges = [];
  doc.nodes[0].draft = { prompt: "edited", count: 2 };
  const selected = selectNodeFlowResult(
    nodeFlowDocumentSchema.parse(doc),
    "image",
    run.id,
    mediaId,
  );
  assert.equal(selected.nodes[0].media?.id, mediaId);
  assert.equal(selected.nodes[0].draft.prompt, "edited");
});
