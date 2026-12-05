import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, nodeFlowDocumentSchema } from "@repo/shared";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
} from "../../lib/node-flow.ts";
import { copyNodeFlowSelection } from "../../lib/node-flow-editor-actions.ts";
import {
  createNodeFlowPasteSequence,
  getNodeFlowDuplicatePosition,
  getNodeFlowMainAddPosition,
  getNodeFlowPastePosition,
  parseNodeFlowClipboard,
  serializeNodeFlowClipboard,
  snapNodeFlowPoint,
} from "./node-flow-clipboard.ts";

function selection() {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode("text", { x: 30, y: 60 }, { id: "text", text: "Keep this note" }),
    createNodeFlowNode("image", { x: 360, y: 15 }, { id: "image" }),
    createNodeFlowNode("text", { x: 900, y: 0 }, { id: "private", text: "Unrelated note" }),
  ];
  document.edges = [
    { id: "internal", source: "text", target: "image" },
    { id: "external", source: "private", target: "image" },
  ];
  return document;
}

test("clipboard carries a portable selected graph without unrelated nodes or execution ownership", () => {
  const document = selection();
  document.nodes[1].origin = { runId: crypto.randomUUID(), mediaId: "generated" };
  document.nodes[1].resultHistory = [
    { runId: document.nodes[1].origin.runId, mediaIds: ["generated"] },
  ];
  const text = serializeNodeFlowClipboard(document, ["text", "image"]);
  assert.ok(text);
  const copied = parseNodeFlowClipboard(text);
  assert.ok(copied);
  assert.deepEqual(copied.ids, ["text", "image"]);
  assert.deepEqual(copied.document.edges, [{ ...document.edges[0], order: 0 }]);
  assert.deepEqual(copied.externalEdges, [{ ...document.edges[1], order: 1 }]);
  assert.equal(copied.document.nodes[0].text, "Keep this note");
  assert.equal(copied.document.nodes[1].origin, null);
  assert.equal(Object.hasOwn(copied.document.nodes[1], "resultHistory"), false);
  assert.deepEqual(copied.document.runs, []);
  assert.equal(text.includes("Unrelated note"), false);
});

test("copy and paste a subset from a project with a timeline, group, and stack", () => {
  const document = selection();
  document.nodes.push(
    createNodeFlowNode("video", { x: 600, y: 300 }, { id: "shot" }),
    createNodeFlowNode("video", { x: 900, y: 300 }, { id: "other-shot" }),
    createNodeFlowNode("image", { x: 1200, y: 0 }, { id: "stack-peer" }),
  );
  document.groups = [{ id: "group", title: "Notes", nodeIds: ["text", "private"], color: "blue" }];
  document.stacks = [{ id: "stack", nodeIds: ["image", "stack-peer"] }];
  document.timeline = {
    shots: [{ nodeId: "shot", narration: "Project narration" }, { nodeId: "other-shot" }],
    transition: "fade",
    audio: { musicTrack: "rain-ambient", musicVolume: 0.25 },
  };
  assert.ok(nodeFlowDocumentSchema.safeParse(document).success);

  const text = serializeNodeFlowClipboard(document, ["text", "image", "shot"]);
  assert.ok(text);
  const clipboard = parseNodeFlowClipboard(text);
  assert.ok(clipboard);
  assert.deepEqual(clipboard.ids, ["text", "image", "shot"]);
  assert.equal(clipboard.document.timeline, undefined);
  assert.equal(clipboard.document.groups, undefined);
  assert.equal(clipboard.document.stacks, undefined);

  const { document: pasted, nodeIds } = copyNodeFlowSelection(
    document,
    clipboard.document,
    clipboard.ids,
    48,
    clipboard.externalEdges,
  );
  assert.deepEqual(
    pasted.nodes.slice(-3).map((node) => node.type),
    ["text", "image", "video"],
  );
  assert.deepEqual(
    pasted.edges.slice(-2).map(({ source, target, order }) => ({ source, target, order })),
    [
      { source: nodeIds[0], target: nodeIds[1], order: 0 },
      { source: "private", target: nodeIds[1], order: 1 },
    ],
  );
  assert.equal(pasted.timeline, document.timeline);
  assert.equal(pasted.groups, document.groups);
  assert.equal(pasted.stacks, document.stacks);
  assert.ok(nodeFlowDocumentSchema.safeParse(pasted).success);
});

test("foreign text, invalid IDs and malformed documents cannot be pasted", () => {
  assert.equal(parseNodeFlowClipboard("A copied paragraph"), null);
  assert.equal(parseNodeFlowClipboard("null"), null);
  const text = serializeNodeFlowClipboard(selection(), ["text", "image"]);
  assert.ok(text);
  const valid = JSON.parse(text);
  for (const invalid of [
    { ...valid, format: "another-app" },
    { ...valid, version: 2 },
    { ...valid, ids: [] },
    { ...valid, ids: ["missing"] },
    { ...valid, ids: ["text", "text"] },
    { ...valid, document: { ...valid.document, nodes: [] } },
    { ...valid, document: { ...valid.document, runs: [{}] } },
  ])
    assert.equal(parseNodeFlowClipboard(JSON.stringify(invalid)), null);
  assert.equal(serializeNodeFlowClipboard(selection(), ["missing"]), null);
});

test("clipboard size is bounded in UTF-8 bytes before parsing", () => {
  assert.equal(parseNodeFlowClipboard("x".repeat(256 * 1024 + 1)), null);
  assert.equal(parseNodeFlowClipboard("文".repeat(100_000)), null);
});

test("paste placement follows the pointer's 15px grid, including negative world positions", () => {
  assert.deepEqual(snapNodeFlowPoint({ x: 721, y: 44 }, true), { x: 720, y: 45 });
  assert.deepEqual(snapNodeFlowPoint({ x: -721, y: -44 }, true), { x: -720, y: -45 });
  const point = { x: 721.5, y: 44.5 };
  assert.equal(snapNodeFlowPoint(point, false), point);
});

test("single duplicate starts 100 world pixels after the source right edge without grid rounding", () => {
  const node = createNodeFlowNode(
    "image",
    { x: 640.44, y: 252.719 },
    { size: { width: 476, height: 250 } },
  );
  assert.deepEqual(getNodeFlowDuplicatePosition(node), { x: 1216.44, y: 252.719 });
});

test("paste converts the last screen pointer using the current viewport even without another mousemove", () => {
  const pointer = { x: 700, y: 200 };
  let viewport = { x: 0, y: 0, zoom: 1 };
  const toFlow = (point: { x: number; y: number }) => ({
    x: (point.x - viewport.x) / viewport.zoom,
    y: (point.y - viewport.y) / viewport.zoom,
  });
  const center = () => ({ x: 900, y: 600 });
  assert.deepEqual(getNodeFlowPastePosition(pointer, toFlow, center, true), { x: 705, y: 195 });
  viewport = { x: -740, y: 110, zoom: 2 };
  assert.deepEqual(getNodeFlowPastePosition(pointer, toFlow, center, true), { x: 720, y: 45 });
  assert.deepEqual(getNodeFlowPastePosition(null, toFlow, center, false), center());
});

test("main add uses the source viewport formula with a fixed 125px base and unsnapped random offsets", () => {
  const bounds = { width: 1470, height: 998 };
  const viewport = { x: 120, y: -60, zoom: 2 };
  assert.deepEqual(getNodeFlowMainAddPosition(bounds, viewport, 0.5, 0.5), {
    x: 182.5,
    y: 154.5,
  });
  assert.deepEqual(getNodeFlowMainAddPosition(bounds, viewport, 0, 0.99), {
    x: 132.5,
    y: 203.5,
  });
});

test("portable paste reconnects existing external sources and rich mentions without copying media dependencies or runs", () => {
  const document = createNodeFlowDocument();
  const source = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    {
      id: "source",
      media: { id: "asset", url: "https://img.berryon.ai/reference.png" },
    },
  );
  const target = createNodeFlowNode(
    "image",
    { x: 400, y: 0 },
    { id: "target", prompt: "Use linked image" },
  );
  target.draft.promptParts = [
    { type: "text", text: "Use " },
    { type: "reference", nodeId: "source" },
  ];
  document.nodes = [source, target];
  document.edges = [{ id: "source-target", source: "source", target: "target", order: 8 }];
  const text = serializeNodeFlowClipboard(document, ["target"]);
  assert.ok(text);
  const clipboard = parseNodeFlowClipboard(text);
  assert.ok(clipboard);
  assert.deepEqual(clipboard.ids, ["target"]);
  assert.equal(clipboard.document.nodes.length, 1);
  assert.equal(text.includes(source.media!.url), false);
  assert.deepEqual(clipboard.externalEdges, document.edges);
  const copied = copyNodeFlowSelection(
    document,
    clipboard.document,
    clipboard.ids,
    48,
    clipboard.externalEdges,
  );
  assert.equal(copied.document.nodes.length, 3);
  assert.equal(copied.document.nodes[0], source);
  assert.equal(copied.document.edges.at(-1)?.order, 8);
  assert.equal(copied.document.edges.at(-1)?.source, "source");
  const run = createNodeFlowRun(
    copied.document,
    copied.nodeIds[0],
    "00000000-0000-4000-8000-000000000001",
  );
  assert.equal(run.request.input.prompt, "Use {{Image 1}}");
  assert.equal(run.inputs[0].nodeId, "source");
  const unrelated = createNodeFlowDocument();
  const before = structuredClone(unrelated);
  assert.throws(
    () =>
      copyNodeFlowSelection(
        unrelated,
        clipboard.document,
        clipboard.ids,
        48,
        clipboard.externalEdges,
      ),
    /clipboardMissingReferences/,
  );
  assert.deepEqual(unrelated, before);
});

test("external edge metadata is strictly validated while old v1 envelopes remain compatible", () => {
  const text = serializeNodeFlowClipboard(selection(), ["text", "image"]);
  assert.ok(text);
  const valid = JSON.parse(text);
  const edge = valid.externalEdges[0];
  for (const externalEdges of [
    null,
    [{ ...edge, unexpected: true }],
    [{ ...edge, order: -1 }],
    [{ ...edge, target: "not-selected" }],
    [{ ...edge, source: "text" }],
    [edge, edge],
    [{ ...edge, id: "internal" }],
  ])
    assert.equal(parseNodeFlowClipboard(JSON.stringify({ ...valid, externalEdges })), null);
  delete valid.externalEdges;
  valid.document.edges = [selection().edges[0]];
  const legacy = parseNodeFlowClipboard(JSON.stringify(valid));
  assert.ok(legacy);
  assert.equal(legacy.externalEdges, undefined);
  assert.deepEqual(legacy.document.edges, [selection().edges[0]]);
});

test("portable mixed-input round trips retain both implicit and explicit reference ordering", () => {
  for (const explicit of [false, true]) {
    const document = createNodeFlowDocument();
    const urls = ["a", "b", "c", "d"].map((name) => `https://img.berryon.ai/${name}.png`);
    document.nodes = ["a", "b", "c", "d"].map((id, index) =>
      createNodeFlowNode(
        "image",
        { x: index * 300, y: 0 },
        {
          id,
          media: { id: `asset-${id}`, url: urls[index] },
        },
      ),
    );
    const target = createNodeFlowNode("image", { x: 600, y: 600 }, { id: "target", prompt: "Mix" });
    document.nodes.push(target);
    document.edges = ["a", "b", "c", "d"].map((source, index) => ({
      id: `${source}-target`,
      source,
      target: "target",
      ...(explicit && index < 2 && { order: index === 0 ? 10 : 2 }),
    }));
    const before = structuredClone(document);
    const text = serializeNodeFlowClipboard(document, ["b", "d", "target"]);
    assert.ok(text);
    const clipboard = parseNodeFlowClipboard(text);
    assert.ok(clipboard);
    const pasted = copyNodeFlowSelection(
      document,
      clipboard.document,
      clipboard.ids,
      48,
      clipboard.externalEdges,
    );
    const copiedTarget = pasted.nodeIds.at(-1)!;
    const run = createNodeFlowRun(
      pasted.document,
      copiedTarget,
      "00000000-0000-4000-8000-000000000001",
    );
    assert.deepEqual(
      run.inputs.map((input) => input.media.url),
      explicit ? [urls[1], urls[0], urls[2], urls[3]] : urls,
    );
    assert.deepEqual(
      document,
      before,
      "Normalizing portable ranks must not edit the original graph",
    );
    const allPortable = [...clipboard.document.edges, ...clipboard.externalEdges!];
    assert.deepEqual(allPortable.map((edge) => edge.order).sort(), [0, 1, 2, 3]);
  }
});

test("repeated paste snaps its anchor once then adds 40 screen pixels per iteration at current zoom", () => {
  const sequence = createNodeFlowPasteSequence();
  const viewport = { x: 46.0075, y: 168.66, zoom: 0.7 };
  const toFlow = (point: { x: number; y: number }) => ({
    x: (point.x - viewport.x) / viewport.zoom,
    y: (point.y - viewport.y) / viewport.zoom,
  });
  const center = () => ({ x: 0, y: 0 });
  const first = sequence.next({ x: 1190, y: 220 }, toFlow, center, true, viewport.zoom);
  assert.deepEqual(first, { x: 1635, y: 75 });
  const second = sequence.next({ x: 1190, y: 220 }, toFlow, center, true, viewport.zoom);
  assert.equal(second.x, first.x + 40 / viewport.zoom);
  assert.equal(second.y, first.y + 40 / viewport.zoom);
  assert.notEqual(second.x % 15, 0, "Iteration offset must not snap a second time");
  sequence.move({ x: 1220, y: 220 });
  assert.deepEqual(sequence.next({ x: 1220, y: 220 }, toFlow, center, true, viewport.zoom), {
    x: 1680,
    y: 75,
  });
});

test("paste movement resets only beyond 20 screen pixels and every new copy resets the sequence", () => {
  const sequence = createNodeFlowPasteSequence();
  const identity = (point: { x: number; y: number }) => point;
  const center = () => ({ x: 0, y: 0 });
  sequence.next({ x: 0, y: 0 }, identity, center, true, 1);
  sequence.move({ x: 20, y: 0 });
  assert.deepEqual(sequence.next({ x: 20, y: 0 }, identity, center, true, 1), { x: 55, y: 40 });
  sequence.move({ x: 20, y: 21 });
  assert.deepEqual(sequence.next({ x: 20, y: 21 }, identity, center, true, 1), { x: 15, y: 15 });
  for (let i = 0; i < 3; i++) {
    sequence.reset();
    assert.deepEqual(
      sequence.next({ x: 21, y: 21 }, identity, center, true, 1),
      { x: 15, y: 15 },
      "Copy-then-paste CmdD resets each time and overlaps at a fixed pointer",
    );
  }
});

test("keyboard copy of B in A to B to C preserves only B's incoming connection", () => {
  const document = createNodeFlowDocument();
  document.nodes = ["a", "b", "c"].map((id, index) =>
    createNodeFlowNode("image", { x: index * 400, y: 0 }, { id }),
  );
  document.edges = [
    { id: "a-b", source: "a", target: "b", order: 3 },
    { id: "b-c", source: "b", target: "c", order: 7 },
  ];
  const text = serializeNodeFlowClipboard(document, ["b"]);
  assert.ok(text);
  const clipboard = parseNodeFlowClipboard(text);
  assert.ok(clipboard);
  const copied = copyNodeFlowSelection(
    document,
    clipboard.document,
    clipboard.ids,
    { x: 1635, y: 75 },
    clipboard.externalEdges,
  );
  assert.deepEqual(copied.document.nodes.at(-1)?.position, { x: 1635, y: 75 });
  assert.deepEqual(
    copied.document.edges
      .slice(document.edges.length)
      .map(({ source, target, order }) => ({ source, target, order })),
    [{ source: "a", target: copied.nodeIds[0], order: 3 }],
  );
  assert.deepEqual(copied.document.edges.slice(0, document.edges.length), document.edges);
  const source = {
    ...document.nodes[1],
    position: { x: 1020, y: 340 },
    size: { width: 442, height: 250 },
  };
  assert.deepEqual(getNodeFlowDuplicatePosition(source), { x: 1562, y: 340 });
});

test("a rejected paste checkpoint restores both its prior counter and last successful pointer", () => {
  const sequence = createNodeFlowPasteSequence();
  const identity = (point: { x: number; y: number }) => point;
  const center = () => ({ x: 0, y: 0 });
  sequence.next({ x: 0, y: 0 }, identity, center, true, 1);
  const restoreFirst = sequence.checkpoint();
  sequence.next({ x: 10, y: 0 }, identity, center, true, 1);
  restoreFirst();
  assert.deepEqual(sequence.next({ x: 0, y: 0 }, identity, center, true, 1), { x: 40, y: 40 });
  const restoreSecond = sequence.checkpoint();
  sequence.next({ x: 10, y: 0 }, identity, center, true, 1);
  restoreSecond();
  sequence.move({ x: 21, y: 0 });
  assert.deepEqual(sequence.next({ x: 21, y: 0 }, identity, center, true, 1), { x: 15, y: 0 });
});

test("portable result copies keep the selected single media and strip complete batch membership", () => {
  const initial = createNodeFlowDocument();
  initial.nodes = [
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "batch", prompt: "Create", count: 2 }),
  ];
  const run = createNodeFlowRun(initial, "batch", "00000000-0000-4000-8000-000000000001");
  const results = [0, 1].map((index) => ({
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.ai/copy-${index}.png`,
    mediaType: "image" as const,
  }));
  const document = applyNodeFlowTask(beginNodeFlowRun(initial, run), run.id, {
    id: crypto.randomUUID(),
    projectId: run.request.input.projectId,
    status: "succeeded",
    results,
    errorMessage: null,
  });
  const text = serializeNodeFlowClipboard(document, ["batch"]);
  assert.ok(text);
  const copied = parseNodeFlowClipboard(text);
  assert.ok(copied);
  assert.deepEqual(copied.document.nodes[0].media, document.nodes[0].media);
  assert.equal(Object.hasOwn(copied.document.nodes[0], "resultHistory"), false);
  assert.equal(copied.document.nodes[0].origin, null);
  assert.deepEqual(copied.document.runs, []);
  assert.equal(text.includes(results[1].url), false);
  assert.equal(document.nodes[0].resultHistory?.[0].mediaIds.length, 2);
});
