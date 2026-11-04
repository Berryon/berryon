import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  generateImageSchema,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  parseNodeFlowClipboard,
  serializeNodeFlowClipboard,
} from "../pages/node-flow/node-flow-clipboard.ts";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowRun,
  getNodeFlowNodeSize,
  restoreNodeFlowDocument,
} from "./node-flow.ts";
import { copyNodeFlowSelection } from "./node-flow-editor-actions.ts";
import {
  captureNodeFlowResultPreview,
  getNodeFlowDisplayMedia,
  previewNodeFlowResult,
  restoreNodeFlowResultPreview,
} from "./node-flow-result-preview.ts";
import { selectNodeFlowResult } from "./node-flow-results.ts";

const projectId = "00000000-0000-4000-8000-000000000001";
function fixture(): NodeFlowDocument {
  const runs: NodeFlowRunRecord[] = [0, 1].map((index) => ({
    id: crypto.randomUUID(),
    nodeId: "owner",
    inputs: [],
    taskId: null,
    status: "succeeded",
    error: null,
    promptParts: [{ type: "text", text: `Batch ${index}` }],
    request: {
      kind: "image",
      input: generateImageSchema.parse({ projectId, prompt: `Batch ${index}`, numberOfImages: 2 }),
    },
    results: [0, 1].map((result) => ({
      mediaId: crypto.randomUUID(),
      mediaType: "image",
      url: `https://img.berryon.art/${index}-${result}.png`,
      width: result ? 1000 : 1600,
      height: result ? 2000 : 900,
    })),
  }));
  const current = runs[1].results[0];
  const node: NodeFlowNode = {
    id: "owner",
    type: "image",
    position: { x: 100, y: 200 },
    size: { width: 400, height: 250 },
    title: "Current",
    media: { id: current.mediaId, url: current.url, width: current.width, height: current.height },
    origin: { runId: runs[1].id, mediaId: current.mediaId },
    draft: { prompt: "Batch 1", count: 1, promptParts: [{ type: "text", text: "Batch 1" }] },
    resultHistory: runs.map((run) => ({
      runId: run.id,
      mediaIds: run.results.map((result) => result.mediaId),
    })),
  };
  return { ...createNodeFlowDocument(), nodes: [node], runs };
}
const owner = (doc: NodeFlowDocument) => doc.nodes[0];
const old = (doc: NodeFlowDocument, index = 1) =>
  [doc.runs[0].id, doc.runs[0].results[index].mediaId] as const;

test("preview persists only its membership pointer and center/bottom geometry, while refresh keeps committed state", () => {
  const doc = fixture();
  const before = JSON.stringify(doc);
  const next = previewNodeFlowResult(doc, "owner", ...old(doc));
  assert.deepEqual(owner(next).resultPreview, { runId: old(doc)[0], mediaId: old(doc)[1] });
  assert.deepEqual(owner(next).size, { width: 250, height: 500 });
  assert.deepEqual(owner(next).position, { x: 175, y: -50 });
  assert.equal(owner(next).media, owner(doc).media);
  assert.equal(owner(next).origin, owner(doc).origin);
  assert.equal(owner(next).draft, owner(doc).draft);
  assert.equal(owner(next).resultHistory, owner(doc).resultHistory);
  assert.equal(next.runs, doc.runs);
  assert.equal(next.edges, doc.edges);
  assert.equal(JSON.stringify(doc), before);
  assert.equal(previewNodeFlowResult(next, "owner", ...old(doc)), next);
  const restored = restoreNodeFlowDocument(
    nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(next))),
  );
  assert.equal(getNodeFlowDisplayMedia(restored, owner(restored))?.id, old(doc)[1]);
  assert.deepEqual(owner(restored).media, owner(doc).media);
  assert.deepEqual(owner(restored).size, owner(next).size);
  assert.equal(getNodeFlowDisplayMedia(doc, owner(doc)), owner(doc).media);
});

test("ordinary close restores the opening geometry/preview including absent size without undoing unrelated edits", () => {
  const doc = fixture();
  delete owner(doc).size;
  const snapshot = captureNodeFlowResultPreview(owner(doc));
  assert.equal("size" in snapshot, false);
  const preview = previewNodeFlowResult(doc, "owner", ...old(doc));
  owner(preview).draft = { prompt: "Unrelated edit", count: 1 };
  owner(preview).title = "Edited title";
  const closed = restoreNodeFlowResultPreview(preview, "owner", snapshot);
  assert.equal("size" in owner(closed), false);
  assert.equal("resultPreview" in owner(closed), false);
  assert.deepEqual(owner(closed).position, owner(doc).position);
  assert.equal(owner(closed).draft, owner(preview).draft);
  assert.equal(owner(closed).title, "Edited title");
  assert.equal(closed.runs, doc.runs);
  const reopenedSnapshot = captureNodeFlowResultPreview(owner(preview));
  const current = previewNodeFlowResult(preview, "owner", doc.runs[1].id, owner(doc).media!.id);
  assert.equal(owner(current).resultPreview, undefined);
  const restored = restoreNodeFlowResultPreview(current, "owner", reopenedSnapshot);
  assert.deepEqual(owner(restored).resultPreview, owner(preview).resultPreview);
});

test("invalid memberships and locked owners cannot preview or restore", () => {
  const doc = fixture();
  const snapshot = captureNodeFlowResultPreview(owner(doc));
  assert.equal(previewNodeFlowResult(doc, "missing", ...old(doc)), doc);
  assert.equal(previewNodeFlowResult(doc, "owner", crypto.randomUUID(), old(doc)[1]), doc);
  const subset = structuredClone(doc);
  owner(subset).resultHistory![0].mediaIds = [subset.runs[0].results[0].mediaId];
  assert.equal(previewNodeFlowResult(subset, "owner", ...old(subset)), subset);
  for (const status of ["unknown", "queued", "running", "submitting"] as const) {
    const locked = {
      ...doc,
      runs: doc.runs.map((run, index) => (index ? { ...run, status } : run)),
    };
    assert.equal(previewNodeFlowResult(locked, "owner", ...old(doc)), locked);
    assert.equal(restoreNodeFlowResultPreview(locked, "owner", snapshot), locked);
  }
});

test("unknown dimensions preview immediately, measured dimensions retry safely, and result metadata takes precedence", () => {
  const doc = fixture();
  delete doc.runs[0].results[1].width;
  delete doc.runs[0].results[1].height;
  const next = previewNodeFlowResult(doc, "owner", ...old(doc));
  assert.deepEqual(owner(next).size, owner(doc).size);
  assert.deepEqual(owner(next).position, owner(doc).position);
  const measured = previewNodeFlowResult(next, "owner", ...old(doc), { width: 200, height: 400 });
  assert.deepEqual(owner(measured).size, { width: 250, height: 500 });
  assert.equal(getNodeFlowDisplayMedia(measured, owner(measured))?.url, doc.runs[0].results[1].url);
  for (const dimensions of [
    { width: 0, height: 2 },
    { width: Infinity, height: 2 },
    { width: 1_000_000, height: 1 },
    { width: NaN, height: 2 },
  ]) {
    assert.deepEqual(
      owner(previewNodeFlowResult(doc, "owner", ...old(doc), dimensions)).size,
      owner(doc).size,
    );
  }
  const known = fixture();
  assert.deepEqual(
    owner(previewNodeFlowResult(known, "owner", ...old(known), { width: 300, height: 200 })).size,
    { width: 250, height: 500 },
  );
});

test("Select clears preview, sets chosen geometry, and stale close cannot overwrite a committed different result", () => {
  const doc = fixture();
  const snapshot = captureNodeFlowResultPreview(owner(doc));
  const preview = previewNodeFlowResult(doc, "owner", ...old(doc));
  const selected = selectNodeFlowResult(preview, "owner", ...old(doc));
  assert.equal(owner(selected).resultPreview, undefined);
  assert.equal(owner(selected).media?.id, old(doc)[1]);
  assert.deepEqual(owner(selected).size, { width: 250, height: 500 });
  assert.equal(selected.runs, doc.runs);
  assert.equal(restoreNodeFlowResultPreview(selected, "owner", snapshot), selected);
  assert.equal(selectNodeFlowResult(selected, "owner", ...old(doc)), selected);
  const same = selectNodeFlowResult(preview, "owner", doc.runs[1].id, owner(doc).media!.id);
  assert.equal(owner(same).resultPreview, undefined);
  assert.equal(owner(same).media?.id, owner(doc).media!.id);
});

test("same committed URL clears preview without confusing run identity or copying caller media", () => {
  const doc = fixture();
  doc.runs[0].results[1].url = owner(doc).media!.url;
  const next = previewNodeFlowResult(doc, "owner", ...old(doc));
  assert.equal(owner(next).resultPreview, undefined);
  assert.equal(owner(next).origin, owner(doc).origin);
  assert.equal(getNodeFlowDisplayMedia(next, owner(next)), owner(doc).media);
});

test("fresh run and successful replacement clear preview, while same paid key recovery preserves snapshots", () => {
  const doc = fixture();
  const preview = previewNodeFlowResult(doc, "owner", ...old(doc));
  const run = createNodeFlowRun(preview, "owner", projectId);
  const started = beginNodeFlowRun(preview, run);
  assert.equal(owner(started).resultPreview, undefined);
  assert.equal(owner(started).resultHistory, owner(preview).resultHistory);
  const activePreview = { ...preview, runs: [...preview.runs, run] };
  const recovering = beginNodeFlowRun(activePreview, { ...run, status: "unknown" });
  assert.equal(owner(recovering).resultPreview, owner(preview).resultPreview);
  const done = applyNodeFlowTask(activePreview, run.id, {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded",
    errorMessage: null,
    results: [
      {
        mediaId: crypto.randomUUID(),
        mediaType: "image",
        url: "https://img.berryon.art/new-result.png",
      },
    ],
  });
  assert.equal(owner(done).resultPreview, undefined);
  assert.equal(owner(done).media?.url, "https://img.berryon.art/new-result.png");
});

test("ordinary and portable copies drop preview/history and retain the committed media", () => {
  const doc = fixture();
  const preview = previewNodeFlowResult(doc, "owner", ...old(doc));
  const copied = copyNodeFlowSelection(preview, preview, ["owner"]);
  const node = copied.document.nodes.at(-1)!;
  assert.equal(Object.hasOwn(node, "resultPreview"), false);
  assert.equal(Object.hasOwn(node, "resultHistory"), false);
  assert.deepEqual(node.media, owner(doc).media);
  assert.equal(nodeFlowDocumentSchema.safeParse(copied.document).success, true);
  const clipboard = serializeNodeFlowClipboard(preview, ["owner"]);
  assert.ok(clipboard);
  const parsed = parseNodeFlowClipboard(clipboard)!;
  assert.equal(parsed.document.nodes[0].resultPreview, undefined);
  assert.equal(parsed.document.nodes[0].resultHistory, undefined);
  assert.deepEqual(parsed.document.nodes[0].media, owner(doc).media);
  assert.deepEqual(parsed.document.runs, []);
  assert.deepEqual(
    getNodeFlowNodeSize(parsed.document.nodes[0]),
    getNodeFlowNodeSize(owner(preview)),
  );
});

test("invalid resulting geometry and invalid close snapshots are rejected atomically", () => {
  const doc = fixture();
  owner(doc).position.y = -1_000_000;
  const before = JSON.stringify(doc);
  assert.equal(previewNodeFlowResult(doc, "owner", ...old(doc)), doc);
  const snapshot = captureNodeFlowResultPreview(owner(doc));
  assert.equal(
    restoreNodeFlowResultPreview(doc, "owner", { ...snapshot, position: { x: Infinity, y: 0 } }),
    doc,
  );
  assert.equal(JSON.stringify(doc), before);
});

test("preview captures observed metadata independently and ordinary close restores its exact presence and value", () => {
  for (const withMetadata of [false, true]) {
    const doc = fixture();
    if (withMetadata)
      owner(doc).imageDisplayMetadata = { url: owner(doc).media!.url, width: 200, height: 113 };
    const snapshot = captureNodeFlowResultPreview(owner(doc));
    assert.equal("imageDisplayMetadata" in snapshot, withMetadata);
    if (withMetadata)
      assert.notEqual(snapshot.imageDisplayMetadata, owner(doc).imageDisplayMetadata);
    const preview = previewNodeFlowResult(doc, "owner", ...old(doc));
    assert.deepEqual(owner(preview).imageDisplayMetadata, {
      url: doc.runs[0].results[1].url,
      width: 1000,
      height: 2000,
    });
    assert.equal(owner(preview).media, owner(doc).media);
    const closed = restoreNodeFlowResultPreview(preview, "owner", snapshot);
    assert.equal("imageDisplayMetadata" in owner(closed), withMetadata);
    assert.deepEqual(owner(closed).imageDisplayMetadata, owner(doc).imageDisplayMetadata);
    assert.equal(closed.runs, doc.runs);
  }
});
