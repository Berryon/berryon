import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow.ts";
import {
  getNodeFlowRunLifecycle,
  getNodeFlowRunRequestedCount,
  markNodeFlowRunCancelRequested,
} from "./node-flow-run-lifecycle.ts";

const projectId = "00000000-0000-4000-8000-000000000001";
const cancelRequestedAt = "2026-10-21T00:00:01.000Z";

function result(index: number) {
  return {
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.art/result-${index}.png`,
    mediaType: "image" as const,
  };
}

function imageRun(count: 1 | 2 | 3 | 4 = 3): NodeFlowRunRecord {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "image", prompt: "Variations", count }),
  ];
  return createNodeFlowRun(document, "image", projectId);
}

function videoRun(): NodeFlowRunRecord {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      { id: "reference", media: { id: "asset", url: "https://img.berryon.art/reference.png" } },
    ),
    createNodeFlowNode("video", { x: 400, y: 0 }, { id: "video", prompt: "Slow push-in" }),
  ];
  document.edges = [{ id: "reference-video", source: "reference", target: "video" }];
  return createNodeFlowRun(document, "video", projectId);
}

/** A document whose only node is the run's owner, so lifecycle reads that run as the latest. */
function documentWithRun(run: NodeFlowRunRecord): NodeFlowDocument {
  const document = createNodeFlowDocument();
  const type = run.request.kind === "video" ? "video" : "image";
  document.nodes = [
    createNodeFlowNode(type, { x: 0, y: 0 }, { id: run.nodeId, prompt: "Variations" }),
  ];
  return { ...document, runs: [run] };
}

test("idle: a node without runs shows no status copy and owns no results", () => {
  const lifecycle = getNodeFlowRunLifecycle(createNodeFlowDocument(), "image");
  assert.equal(lifecycle.run, null);
  assert.deepEqual(
    [
      lifecycle.kind,
      lifecycle.labelKey,
      lifecycle.active,
      lifecycle.canCancel,
      lifecycle.canRetry,
      lifecycle.requestedCount,
      lifecycle.resultCount,
      lifecycle.retainedCount,
    ],
    ["idle", null, false, false, false, 0, 0, 0],
  );
});

test("submitting: an unacknowledged submission is active but not cancellable", () => {
  const run: NodeFlowRunRecord = { ...imageRun(), status: "submitting" };
  const lifecycle = getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId);
  assert.deepEqual(
    [lifecycle.kind, lifecycle.labelKey, lifecycle.active, lifecycle.canCancel, lifecycle.canRetry],
    ["submitting", "status.submitting", true, false, false],
  );
});

test("unknown: a lost acknowledgement stays recoverable but cannot be cancelled", () => {
  const run: NodeFlowRunRecord = { ...imageRun(), status: "unknown" };
  const lifecycle = getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId);
  assert.deepEqual(
    [lifecycle.kind, lifecycle.labelKey, lifecycle.active, lifecycle.canCancel, lifecycle.canRetry],
    ["unknown", "status.unknown", true, false, true],
  );
});

test("queued and running runs are active and cancellable", () => {
  for (const status of ["queued", "running"] as const) {
    const run: NodeFlowRunRecord = { ...imageRun(2), status };
    const lifecycle = getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId);
    assert.deepEqual(
      [
        lifecycle.kind,
        lifecycle.labelKey,
        lifecycle.active,
        lifecycle.canCancel,
        lifecycle.canRetry,
      ],
      [status, `status.${status}`, true, true, false],
    );
    assert.equal(lifecycle.requestedCount, 2);
  }
});

test("cancelling: a persisted cancel marker keeps a running run active while it settles", () => {
  const run: NodeFlowRunRecord = { ...imageRun(), status: "running", cancelRequestedAt };
  const lifecycle = getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId);
  assert.deepEqual(
    [lifecycle.kind, lifecycle.labelKey, lifecycle.active, lifecycle.canCancel, lifecycle.canRetry],
    ["cancelling", "status.cancelling", true, false, false],
  );
  assert.equal(lifecycle.run?.cancelRequestedAt, cancelRequestedAt);
});

test("failed: the last error and error code stay visible and a retry is allowed", () => {
  const run: NodeFlowRunRecord = {
    ...imageRun(),
    status: "failed",
    error: "provider timeout",
    errorCode: "provider_timeout",
  };
  const lifecycle = getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId);
  assert.deepEqual(
    [lifecycle.kind, lifecycle.labelKey, lifecycle.active, lifecycle.canCancel, lifecycle.canRetry],
    ["failed", "status.failed", false, false, true],
  );
  assert.equal(lifecycle.error, "provider timeout");
  assert.equal(lifecycle.errorCode, "provider_timeout");
});

test("cancelled: a server-cancelled run is terminal and retryable", () => {
  const run: NodeFlowRunRecord = { ...imageRun(), status: "cancelled" };
  const lifecycle = getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId);
  assert.deepEqual(
    [lifecycle.kind, lifecycle.labelKey, lifecycle.active, lifecycle.canCancel, lifecycle.canRetry],
    ["cancelled", "status.cancelled", false, false, true],
  );
});

test("succeeded: a full batch hides the status label", () => {
  const results = [0, 1, 2].map(result);
  const run: NodeFlowRunRecord = { ...imageRun(3), status: "succeeded", results };
  const lifecycle = getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId);
  assert.deepEqual(
    [lifecycle.kind, lifecycle.labelKey, lifecycle.active, lifecycle.partial, lifecycle.canRetry],
    ["succeeded", null, false, false, true],
  );
  assert.equal(lifecycle.requestedCount, 3);
  assert.equal(lifecycle.resultCount, 3);
});

test("partial: a 3-of-4 success keeps the returned results and stays retryable", () => {
  const results = [0, 1, 2].map(result);
  const run: NodeFlowRunRecord = { ...imageRun(4), status: "succeeded", results };
  const lifecycle = getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId);
  assert.deepEqual(
    [lifecycle.kind, lifecycle.labelKey, lifecycle.partial, lifecycle.canRetry],
    ["partial", "status.partial", true, true],
  );
  assert.equal(lifecycle.requestedCount, 4);
  assert.equal(lifecycle.resultCount, 3);
});

test("succeeded with no results reads as an empty result instead of complete", () => {
  const run: NodeFlowRunRecord = { ...imageRun(4), status: "succeeded", results: [] };
  const lifecycle = getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId);
  assert.deepEqual(
    [lifecycle.kind, lifecycle.labelKey, lifecycle.active, lifecycle.partial, lifecycle.canRetry],
    ["failed", "status.emptyResult", false, false, true],
  );
  assert.equal(lifecycle.resultCount, 0);
});

test("retainedCount keeps earlier successful batches and the currently selected media", () => {
  const selected = result(7);
  const earlier: NodeFlowRunRecord = {
    ...imageRun(3),
    id: crypto.randomUUID(),
    status: "succeeded",
    results: [result(0), result(1), selected],
  };
  const current: NodeFlowRunRecord = {
    ...imageRun(4),
    id: crypto.randomUUID(),
    status: "queued",
  };
  const document = documentWithRun(current);
  document.nodes[0] = {
    ...document.nodes[0],
    media: { id: selected.mediaId, url: selected.url },
    origin: { runId: earlier.id, mediaId: selected.mediaId },
    resultHistory: [
      {
        runId: earlier.id,
        mediaIds: [earlier.results[0]!.mediaId, earlier.results[1]!.mediaId],
      },
    ],
  };
  document.runs = [earlier, current];
  const lifecycle = getNodeFlowRunLifecycle(document, current.nodeId);
  assert.equal(lifecycle.run?.id, current.id);
  assert.equal(lifecycle.resultCount, 0);
  assert.equal(lifecycle.retainedCount, 3);
  assert.equal(nodeFlowDocumentSchema.safeParse(document).success, true);
});

test("video runs always request a single output", () => {
  const run = videoRun();
  assert.equal(run.request.kind, "video");
  assert.equal(getNodeFlowRunRequestedCount(run), 1);
  assert.equal(getNodeFlowRunLifecycle(documentWithRun(run), run.nodeId).requestedCount, 1);
});

test("the cancel marker is written once for active runs and never rewrites terminal runs", () => {
  const run = imageRun();
  for (const status of ["queued", "running"] as const) {
    const document = documentWithRun({ ...run, status });
    const marked = markNodeFlowRunCancelRequested(document, run.id, cancelRequestedAt);
    assert.equal(marked.runs[0].cancelRequestedAt, cancelRequestedAt);
    assert.equal(nodeFlowDocumentSchema.safeParse(marked).success, true);
    assert.equal(
      markNodeFlowRunCancelRequested(marked, run.id, "2026-10-21T00:00:02.000Z"),
      marked,
    );
  }
  const document = documentWithRun(run);
  assert.equal(
    markNodeFlowRunCancelRequested(document, crypto.randomUUID(), cancelRequestedAt),
    document,
  );
  for (const status of ["submitting", "unknown", "succeeded", "failed", "cancelled"] as const) {
    const unchanged = documentWithRun({ ...run, status });
    assert.equal(markNodeFlowRunCancelRequested(unchanged, run.id, cancelRequestedAt), unchanged);
  }
});
