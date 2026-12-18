import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  generateVideoSchema,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  type NodeFlowVideoDraft,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  checkNodeFlowBatchWork,
  createNodeFlowBatchQueue,
  defaultNodeFlowBatchSelection,
  hasNodeFlowBatchQueueInFlightWork,
  isNodeFlowBatchRetryableMessage,
  markNodeFlowBatchFailure,
  markNodeFlowBatchRetryNow,
  markNodeFlowBatchSubmitted,
  markNodeFlowBatchSubmitting,
  NODE_FLOW_BATCH_DEFAULTS,
  type NodeFlowBatchEntry,
  type NodeFlowBatchQueueState,
  nodeFlowBatchQueueSummary,
  nodeFlowBatchTotal,
  parseNodeFlowBatchQueueState,
  planNodeFlowBatchStep,
  reconcileNodeFlowBatchQueue,
  restoreNodeFlowBatchQueue,
  submittedBatchRun,
} from "./node-flow-batch-queue.ts";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
};

function videoNode(id: string, prompt = `Prompt ${id}`, title = id): NodeFlowNode {
  return createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id,
      title,
      prompt,
      video: BASE_VIDEO,
    },
  );
}

function documentWith(nodes: NodeFlowNode[], runs: NodeFlowRunRecord[] = []): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.runs.push(...runs);
  return document;
}

function videoResult() {
  return {
    mediaId: crypto.randomUUID(),
    url: "https://cdn.example.com/clip.mp4",
    mediaType: "video" as const,
  };
}

function videoRun(
  nodeId: string,
  options: {
    status?: NodeFlowRunRecord["status"];
    taskId?: string | null;
    error?: string | null;
    errorCode?: string;
    results?: NodeFlowRunRecord["results"];
  } = {},
): NodeFlowRunRecord {
  const input = generateVideoSchema.parse({ projectId: PROJECT_ID, prompt: `Prompt ${nodeId}` });
  return {
    id: crypto.randomUUID(),
    nodeId,
    inputs: [],
    taskId: options.taskId === undefined ? crypto.randomUUID() : options.taskId,
    status: options.status ?? "queued",
    results: options.results ?? [],
    error: options.error ?? null,
    ...(options.errorCode !== undefined ? { errorCode: options.errorCode } : {}),
    request: { kind: "video", input },
  };
}

function entry(nodeId: string, overrides: Partial<NodeFlowBatchEntry> = {}): NodeFlowBatchEntry {
  const base: NodeFlowBatchEntry = {
    nodeId,
    title: nodeId,
    approvedMicroUsd: 0,
    status: "queued",
    attempts: 0,
    lastError: null,
    nextAttemptAt: null,
    taskId: null,
  };
  return Object.assign(base, overrides);
}

function queueState(
  entries: NodeFlowBatchEntry[],
  overrides: Partial<NodeFlowBatchQueueState> = {},
): NodeFlowBatchQueueState {
  const base: NodeFlowBatchQueueState = {
    entries,
    running: true,
    maxConcurrent: 2,
    retryLimit: 4,
    lastSubmitAt: null,
  };
  return Object.assign(base, overrides);
}

test("create keeps eligible video nodes in caller order and dedupes", () => {
  const document = documentWith(
    [
      videoNode("v1", "Prompt one", "Opening"),
      videoNode("v2", "Prompt two", "   "),
      videoNode("v3", "   ", "No prompt"),
      videoNode("v4", "Prompt four"),
      createNodeFlowNode("image", { x: 0, y: 0 }, { id: "img", prompt: "Image" }),
      createNodeFlowNode("text", { x: 0, y: 0 }, { id: "txt", text: "Note" }),
    ],
    [videoRun("v4", { status: "queued" })],
  );
  const before = JSON.stringify(document);

  const state = createNodeFlowBatchQueue(
    document,
    ["v2", "img", "v1", "v3", "v2", "v4", "missing", "v1"],
    1000,
  );

  assert.deepEqual(
    state.entries.map((item) => [item.nodeId, item.title, item.status, item.attempts]),
    [
      ["v2", "Video", "queued", 0],
      ["v1", "Opening", "queued", 0],
    ],
  );
  for (const item of state.entries) {
    assert.equal(item.lastError, null);
    assert.equal(item.nextAttemptAt, null);
    assert.equal(item.taskId, null);
  }
  assert.equal(state.running, true);
  assert.equal(state.maxConcurrent, NODE_FLOW_BATCH_DEFAULTS.maxConcurrent);
  assert.equal(state.retryLimit, NODE_FLOW_BATCH_DEFAULTS.retryLimit);
  assert.equal(state.lastSubmitAt, null);
  assert.equal(JSON.stringify(document), before, "the document is not mutated");
});

test("create supports option overrides, falls back on invalid ones and handles empty batches", () => {
  const document = documentWith([videoNode("v1")]);
  const custom = createNodeFlowBatchQueue(document, ["v1"], 0, { maxConcurrent: 3, retryLimit: 6 });
  assert.equal(custom.maxConcurrent, 3);
  assert.equal(custom.retryLimit, 6);
  const invalid = createNodeFlowBatchQueue(document, [], 0, {
    maxConcurrent: 0,
    retryLimit: -2,
  });
  assert.equal(invalid.maxConcurrent, NODE_FLOW_BATCH_DEFAULTS.maxConcurrent);
  assert.equal(invalid.retryLimit, NODE_FLOW_BATCH_DEFAULTS.retryLimit);
  assert.deepEqual(invalid.entries, []);
  assert.equal(invalid.running, true);
});

test("plan is paused when the queue is not running", () => {
  const step = planNodeFlowBatchStep(queueState([entry("a")], { running: false }), {
    activeTaskCount: 0,
    now: 0,
  });
  assert.deepEqual(step, { nodeIds: [], waitMs: 0, reason: "paused" });
});

test("plan is done only when no submitted work is still draining", () => {
  for (const entries of [
    [],
    [entry("a", { status: "succeeded" }), entry("b", { status: "failed" })],
  ]) {
    assert.deepEqual(planNodeFlowBatchStep(queueState(entries), { activeTaskCount: 0, now: 0 }), {
      nodeIds: [],
      waitMs: 0,
      reason: "done",
    });
  }
  // Submitted shots keep the queue running so a later retryable failure can auto-retry.
  assert.deepEqual(
    planNodeFlowBatchStep(queueState([entry("a", { status: "submitted" })]), {
      activeTaskCount: 1,
      now: 0,
    }),
    { nodeIds: [], waitMs: 1000, reason: "wait-active" },
  );
  assert.equal(
    planNodeFlowBatchStep(queueState([entry("a", { status: "submitted" })]), {
      activeTaskCount: 0,
      now: 0,
    }).reason,
    "wait-active",
  );
});

test("a retryable failure after all shots were submitted is requeued and scheduled again", () => {
  const submitted = queueState([entry("a", { status: "submitted", taskId: "t1" })]);
  const failedRun = videoRun("a", { status: "failed", taskId: "t1", error: "rate limit" });
  const reconciled = reconcileNodeFlowBatchQueue(
    submitted,
    documentWith([videoNode("a")], [failedRun]),
    20_000,
  );
  assert.equal(reconciled.entries[0]?.status, "queued");
  assert.equal(reconciled.entries[0]?.attempts, 1);
  assert.deepEqual(planNodeFlowBatchStep(reconciled, { activeTaskCount: 0, now: 20_000 }), {
    nodeIds: [],
    waitMs: 5000,
    reason: "wait-retry",
  });
  assert.deepEqual(planNodeFlowBatchStep(reconciled, { activeTaskCount: 0, now: 25_000 }), {
    nodeIds: ["a"],
    waitMs: 0,
    reason: "idle",
  });
});

test("a stale submitting marker with no document run is recovered after the crash threshold", () => {
  const state = queueState([
    entry("a", { status: "submitting", updatedAt: 0 }),
    entry("b", { status: "submitting", updatedAt: 95_000 }),
  ]);
  const document = documentWith([videoNode("a"), videoNode("b")]);
  // b is fresh: keep its in-flight marker to avoid duplicate provider tasks.
  const fresh = reconcileNodeFlowBatchQueue(
    queueState([entry("b", { status: "submitting", updatedAt: 95_000 })]),
    document,
    100_000,
  );
  assert.equal(fresh.entries[0]?.status, "submitting");
  const recovered = reconcileNodeFlowBatchQueue(state, document, 100_000);
  assert.equal(recovered.entries[0]?.status, "queued");
  assert.equal(recovered.entries[0]?.attempts, 1);
  assert.equal(recovered.entries[0]?.lastError, "stale submission recovered");
  assert.ok((recovered.entries[0]?.nextAttemptAt ?? 0) > 100_000);
});

test("plan waits for capacity, counting both server runs and local submitting slots", () => {
  const queued = [entry("a"), entry("b")];
  assert.deepEqual(planNodeFlowBatchStep(queueState(queued), { activeTaskCount: 2, now: 0 }), {
    nodeIds: [],
    waitMs: 1000,
    reason: "wait-capacity",
  });
  assert.deepEqual(
    planNodeFlowBatchStep(queueState([entry("a"), entry("b", { status: "submitting" })]), {
      activeTaskCount: 1,
      now: 0,
    }),
    { nodeIds: [], waitMs: 1000, reason: "wait-capacity" },
  );
  // A submitting entry also reduces the number of new submissions even with spare capacity.
  assert.deepEqual(
    planNodeFlowBatchStep(
      queueState([entry("a", { status: "submitting" }), entry("b"), entry("c"), entry("d")]),
      { activeTaskCount: 0, now: 0 },
    ),
    { nodeIds: ["b"], waitMs: 0, reason: "idle" },
  );
});

test("plan enforces the minimum submit interval", () => {
  const state = queueState([entry("a")], { lastSubmitAt: 10_000 });
  assert.deepEqual(planNodeFlowBatchStep(state, { activeTaskCount: 0, now: 11_000 }), {
    nodeIds: [],
    waitMs: 4_000,
    reason: "wait-rate",
  });
  assert.deepEqual(planNodeFlowBatchStep(state, { activeTaskCount: 0, now: 15_000 }), {
    nodeIds: ["a"],
    waitMs: 0,
    reason: "idle",
  });
});

test("plan returns up to capacity due entries in queue order", () => {
  const state = queueState([
    entry("a"),
    entry("b", { nextAttemptAt: 12_000 }),
    entry("c", { nextAttemptAt: 5_000 }),
    entry("d"),
  ]);
  assert.deepEqual(planNodeFlowBatchStep(state, { activeTaskCount: 0, now: 10_000 }), {
    nodeIds: ["a", "c"],
    waitMs: 0,
    reason: "idle",
  });
  assert.deepEqual(planNodeFlowBatchStep(state, { activeTaskCount: 1, now: 10_000 }), {
    nodeIds: ["a"],
    waitMs: 0,
    reason: "idle",
  });
});

test("plan waits for the nearest retry when every queued entry is backing off", () => {
  const state = queueState([
    entry("a", { nextAttemptAt: 13_000 }),
    entry("b", { nextAttemptAt: 15_000 }),
  ]);
  assert.deepEqual(planNodeFlowBatchStep(state, { activeTaskCount: 0, now: 10_000 }), {
    nodeIds: [],
    waitMs: 3_000,
    reason: "wait-retry",
  });
  // Submitting entries keep the batch waiting even when nothing else is queued.
  assert.deepEqual(
    planNodeFlowBatchStep(queueState([entry("a", { status: "submitting" })]), {
      activeTaskCount: 0,
      now: 0,
    }),
    { nodeIds: [], waitMs: 1000, reason: "wait-capacity" },
  );
});

test("markSubmitting only promotes queued entries and clears stale errors", () => {
  const state = queueState([entry("a", { lastError: "old" }), entry("b", { status: "submitted" })]);
  const before = JSON.stringify(state);
  const marked = markNodeFlowBatchSubmitting(state, "a");
  assert.deepEqual(marked.entries[0], {
    nodeId: "a",
    title: "a",
    approvedMicroUsd: 0,
    status: "submitting",
    attempts: 0,
    lastError: null,
    nextAttemptAt: null,
    taskId: null,
    updatedAt: 0,
  });
  assert.equal(JSON.stringify(state), before, "the input state is not mutated");
  assert.equal(markNodeFlowBatchSubmitting(state, "b"), state);
  assert.equal(markNodeFlowBatchSubmitting(state, "missing"), state);
});

test("markSubmitted records the task and restarts the rate window", () => {
  const state = queueState([entry("a", { status: "submitting", attempts: 2 })]);
  const marked = markNodeFlowBatchSubmitted(state, "a", "task-1", 50_000);
  assert.deepEqual(marked.entries[0], {
    nodeId: "a",
    title: "a",
    approvedMicroUsd: 0,
    status: "submitted",
    attempts: 2,
    lastError: null,
    nextAttemptAt: null,
    taskId: "task-1",
    updatedAt: 50_000,
  });
  assert.equal(marked.lastSubmitAt, 50_000);
  assert.equal(markNodeFlowBatchSubmitted(state, "missing", "task", 1), state);
});

test("markFailure retries retryable failures with exponential backoff then fails at the limit", () => {
  const retryable = { retryable: true, error: "rate limit" };
  const first = markNodeFlowBatchFailure(
    queueState([entry("a", { status: "submitting" })]),
    "a",
    retryable,
    10_000,
  );
  assert.equal(first.entries[0]?.status, "queued");
  assert.equal(first.entries[0]?.attempts, 1);
  assert.equal(first.entries[0]?.lastError, "rate limit");
  assert.equal(first.entries[0]?.nextAttemptAt, 15_000);
  assert.equal(first.entries[0]?.taskId, null);

  const second = markNodeFlowBatchFailure(
    queueState([entry("a", { status: "submitting", attempts: 1 })]),
    "a",
    retryable,
    10_000,
  );
  assert.equal(second.entries[0]?.nextAttemptAt, 20_000);
  const third = markNodeFlowBatchFailure(
    queueState([entry("a", { status: "submitting", attempts: 2 })]),
    "a",
    retryable,
    10_000,
  );
  assert.equal(third.entries[0]?.nextAttemptAt, 30_000);

  // attempts 3 → attempts becomes 4, which is not < retryLimit 4 → terminal failure.
  const terminal = markNodeFlowBatchFailure(
    queueState([entry("a", { status: "submitting", attempts: 3 })]),
    "a",
    retryable,
    10_000,
  );
  assert.deepEqual(terminal.entries[0], {
    nodeId: "a",
    title: "a",
    approvedMicroUsd: 0,
    status: "failed",
    attempts: 4,
    lastError: "rate limit",
    nextAttemptAt: null,
    taskId: null,
    updatedAt: 10_000,
  });
});

test("markFailure fails immediately for non-retryable errors and respects the retry limit", () => {
  const nonRetryable = { retryable: false, error: "content policy" };
  const failed = markNodeFlowBatchFailure(
    queueState([entry("a", { status: "submitted", attempts: 1, taskId: "t" })]),
    "a",
    nonRetryable,
    5_000,
  );
  assert.equal(failed.entries[0]?.status, "failed");
  assert.equal(failed.entries[0]?.attempts, 2);
  assert.equal(failed.entries[0]?.lastError, "content policy");
  assert.equal(failed.entries[0]?.nextAttemptAt, null);

  const tight = markNodeFlowBatchFailure(
    queueState([entry("a", { status: "submitting", attempts: 3 })], { retryLimit: 4 }),
    "a",
    { retryable: true, error: "busy" },
    0,
  );
  assert.equal(tight.entries[0]?.status, "failed");
  assert.equal(tight.entries[0]?.attempts, 4);

  const unchanged = queueState([entry("a", { status: "succeeded" })]);
  assert.equal(markNodeFlowBatchFailure(unchanged, "a", nonRetryable, 0), unchanged);
  assert.equal(markNodeFlowBatchFailure(unchanged, "missing", nonRetryable, 0), unchanged);
});

test("markRetryNow requeues failed or waiting entries immediately", () => {
  const state = queueState([
    entry("failed", { status: "failed", attempts: 2, lastError: "boom" }),
    entry("waiting", { status: "queued", nextAttemptAt: 90_000 }),
    entry("ready", { status: "queued", nextAttemptAt: 12_000 }),
    entry("succeeded", { status: "succeeded" }),
    entry("submitting", { status: "submitting" }),
  ]);
  const retried = markNodeFlowBatchRetryNow(state, "failed", 12_000);
  assert.deepEqual(retried.entries[0], {
    nodeId: "failed",
    title: "failed",
    approvedMicroUsd: 0,
    status: "queued",
    attempts: 2,
    lastError: "boom",
    nextAttemptAt: 12_000,
    taskId: null,
    updatedAt: 12_000,
  });
  assert.equal(
    markNodeFlowBatchRetryNow(state, "waiting", 12_000).entries[1]?.nextAttemptAt,
    12_000,
  );
  assert.equal(markNodeFlowBatchRetryNow(state, "ready", 12_000), state);
  assert.equal(markNodeFlowBatchRetryNow(state, "succeeded", 12_000), state);
  assert.equal(markNodeFlowBatchRetryNow(state, "submitting", 12_000), state);
  assert.equal(markNodeFlowBatchRetryNow(state, "missing", 12_000), state);
});

test("reconcile marks succeeded runs and syncs their task id", () => {
  const document = documentWith(
    [videoNode("a"), videoNode("b")],
    [videoRun("a", { status: "succeeded", results: [videoResult()] })],
  );
  const state = queueState([
    entry("a", { status: "submitted", taskId: "local-task" }),
    entry("b", { status: "submitting" }),
  ]);
  const next = reconcileNodeFlowBatchQueue(state, document, 10_000);
  assert.equal(next.entries[0]?.status, "succeeded");
  assert.equal(next.entries[0]?.lastError, null);
  assert.deepEqual(next.entries[0]?.taskId, document.runs[0]?.taskId);
  assert.equal(next.entries[1]?.status, "submitting", "no run yet keeps the local submit marker");
});

test("reconcile retries client-only failures and retryable server failures", () => {
  const clientFailed = documentWith(
    [videoNode("a")],
    [videoRun("a", { status: "failed", taskId: null, error: "fetch failed" })],
  );
  const retried = reconcileNodeFlowBatchQueue(
    queueState([entry("a", { status: "submitting" })]),
    clientFailed,
    10_000,
  );
  assert.equal(retried.entries[0]?.status, "queued");
  assert.equal(retried.entries[0]?.attempts, 1);
  assert.equal(retried.entries[0]?.nextAttemptAt, 15_000);
  assert.equal(retried.entries[0]?.lastError, "fetch failed");

  const serverFailed = documentWith(
    [videoNode("a")],
    [videoRun("a", { status: "failed", error: "429 rate limit" })],
  );
  const again = reconcileNodeFlowBatchQueue(
    queueState([entry("a", { status: "submitted", taskId: "t" })]),
    serverFailed,
    10_000,
  );
  assert.equal(again.entries[0]?.status, "queued");
  assert.equal(again.entries[0]?.nextAttemptAt, 15_000);
});

test("unknown submissions keep backoff, stop at the retry limit and remain manually recoverable after reload", () => {
  const run = videoRun("a", { status: "unknown", taskId: null, error: "fetch failed" });
  const doc = documentWith([videoNode("a")], [run]);
  const waiting = queueState([
    entry("a", { attempts: 1, nextAttemptAt: 15_000, approvedMicroUsd: 123 }),
  ]);
  const queued = reconcileNodeFlowBatchQueue(waiting, doc, 10_000);
  assert.equal(queued.entries[0].status, "queued");
  assert.equal(queued.entries[0].runId, run.id);
  assert.equal(queued.entries[0].approvedMicroUsd, 123);
  assert.equal(reconcileNodeFlowBatchQueue(queued, doc, 14_999), queued);
  assert.equal(
    planNodeFlowBatchStep(queued, { activeTaskCount: 0, now: 14_999 }).reason,
    "wait-retry",
  );
  assert.deepEqual(planNodeFlowBatchStep(queued, { activeTaskCount: 0, now: 15_000 }).nodeIds, [
    "a",
  ]);

  for (const status of ["submitting", "submitted"] as const) {
    const stored = queueState([
      entry("a", { status, runId: run.id, attempts: 2, approvedMicroUsd: 123 }),
    ]);
    const retry = restoreNodeFlowBatchQueue(stored, doc, 20_000);
    assert.ok(retry);
    assert.equal(retry.entries[0].status, "queued");
    assert.equal(retry.entries[0].attempts, 3);
    assert.equal(retry.entries[0].nextAttemptAt, 40_000);
    assert.equal(reconcileNodeFlowBatchQueue(retry, doc, 39_999), retry);
    const last = markNodeFlowBatchSubmitting(retry, "a", 40_000);
    const stopped = restoreNodeFlowBatchQueue(last, doc, 41_000);
    assert.ok(stopped);
    assert.equal(stopped.entries[0].status, "failed");
    assert.equal(stopped.entries[0].attempts, 4);
    assert.deepEqual(
      planNodeFlowBatchStep(stopped, { activeTaskCount: 0, now: 90_000 }).nodeIds,
      [],
    );
    const manual = markNodeFlowBatchRetryNow(stopped, "a", 91_000);
    const ready = reconcileNodeFlowBatchQueue(manual, doc, 91_000);
    assert.equal(ready.entries[0].status, "queued");
    assert.equal(ready.entries[0].runId, run.id);
    assert.equal(ready.entries[0].approvedMicroUsd, 123);
  }
});

test("an older failed queue can recover its original run but never a replacement", () => {
  const run = videoRun("a", { status: "unknown", taskId: null });
  const doc = documentWith([videoNode("a")], [run]);
  const legacy = queueState([entry("a", { status: "failed", attempts: 4, approvedMicroUsd: 777 })]);
  const restored = restoreNodeFlowBatchQueue(legacy, doc, 100);
  assert.ok(restored);
  assert.equal(restored.running, false);
  const recovery = restored.entries[0];
  assert.equal(recovery.runId, run.id);
  assert.equal(recovery.approvedMicroUsd, 777);
  assert.equal(checkNodeFlowBatchWork(doc, recovery), null);
  doc.runs = [videoRun("a", { status: "unknown", taskId: null })];
  assert.equal(checkNodeFlowBatchWork(doc, recovery), "changed");
  assert.equal(restoreNodeFlowBatchQueue(restored, doc, 200), null);
  const unrelated = reconcileNodeFlowBatchQueue(queueState([entry("a")]), doc, 300);
  assert.equal(unrelated.entries[0].status, "failed");
  assert.deepEqual(planNodeFlowBatchStep(unrelated, { activeTaskCount: 0, now: 400 }).nodeIds, []);
});

test("reconcile fails non-retryable server failures and stops at the retry limit", () => {
  const nonRetryable = documentWith(
    [videoNode("a")],
    [videoRun("a", { status: "failed", error: "content policy violation" })],
  );
  const failed = reconcileNodeFlowBatchQueue(
    queueState([entry("a", { status: "submitted", taskId: "t", attempts: 1 })]),
    nonRetryable,
    10_000,
  );
  assert.equal(failed.entries[0]?.status, "failed");
  assert.equal(failed.entries[0]?.attempts, 2);
  assert.equal(failed.entries[0]?.nextAttemptAt, null);

  // Client failure at the retry limit is terminal.
  const atLimit = reconcileNodeFlowBatchQueue(
    queueState([entry("a", { status: "submitting", attempts: 3 })]),
    documentWith(
      [videoNode("a")],
      [videoRun("a", { status: "failed", taskId: null, error: "timeout" })],
    ),
    10_000,
  );
  assert.equal(atLimit.entries[0]?.status, "failed");
  assert.equal(atLimit.entries[0]?.attempts, 4);
});

test("reconcile follows active server runs conservatively", () => {
  const document = documentWith(
    [videoNode("a"), videoNode("b")],
    [
      videoRun("a", { status: "running", taskId: "server-task" }),
      videoRun("b", { status: "submitting", taskId: null }),
    ],
  );
  const state = queueState([
    entry("a", { status: "submitting" }),
    entry("b", { status: "submitted", taskId: null }),
  ]);
  const next = reconcileNodeFlowBatchQueue(state, document, 10_000);
  assert.equal(next.entries[0]?.status, "submitted", "active run adopts its task id");
  assert.equal(next.entries[0]?.taskId, "server-task");
  assert.equal(next.entries[1]?.status, "submitted", "active run without task id keeps waiting");

  // Queued entries occupied by an active server run become conservatively submitted.
  const queued = reconcileNodeFlowBatchQueue(
    queueState([entry("a")]),
    documentWith([videoNode("a")], [videoRun("a", { status: "queued", taskId: "t9" })]),
    0,
  );
  assert.equal(queued.entries[0]?.status, "submitted");
  assert.equal(queued.entries[0]?.taskId, "t9");

  // A queued entry whose node already has a succeeded run becomes succeeded.
  const done = reconcileNodeFlowBatchQueue(
    queueState([entry("a")]),
    documentWith(
      [videoNode("a")],
      [videoRun("a", { status: "succeeded", results: [videoResult()] })],
    ),
    0,
  );
  assert.equal(done.entries[0]?.status, "succeeded");
});

test("reconcile removes deleted nodes and returns the same state when nothing changes", () => {
  const state = queueState([
    entry("kept", { status: "submitted", taskId: "t" }),
    entry("gone", { status: "submitted" }),
  ]);
  const keptDocument = documentWith(
    [videoNode("kept")],
    [videoRun("kept", { status: "running", taskId: "t" })],
  );
  const removed = reconcileNodeFlowBatchQueue(state, keptDocument, 0);
  assert.deepEqual(
    removed.entries.map((item) => item.nodeId),
    ["kept"],
  );

  // Nothing changes: the same queue reference comes back.
  const stable = queueState([entry("a", { status: "submitted", taskId: "task-a" })]);
  const stableDocument = documentWith(
    [videoNode("a")],
    [videoRun("a", { status: "running", taskId: "task-a" })],
  );
  assert.equal(reconcileNodeFlowBatchQueue(stable, stableDocument, 0), stable);
  // And an unchanged queued entry with no run also keeps the reference.
  const idle = queueState([entry("q")]);
  assert.equal(reconcileNodeFlowBatchQueue(idle, documentWith([videoNode("q")]), 0), idle);
});

test("retryable message detection covers capacity, rate, network and timeouts", () => {
  const retryable = [
    "concurrency limit reached",
    "Plan limit reached",
    "HTTP 429 Too Many Requests",
    "rate limit exceeded",
    "too many requests",
    "network error",
    "fetch failed",
    "request timeout",
    "query timed out",
    "服务繁忙，请稍后重试",
    "正在排队中",
    "服务不可用",
    "server busy",
  ];
  for (const message of retryable)
    assert.equal(isNodeFlowBatchRetryableMessage(message), true, message);
  for (const message of [
    "invalid prompt",
    "content policy violation",
    "Unauthorized",
    "",
    null,
    undefined,
  ])
    assert.equal(isNodeFlowBatchRetryableMessage(message), false, String(message));
});

test("parse accepts valid persisted state and ignores extra fields", () => {
  const state = queueState(
    [
      entry("a", { status: "submitting", attempts: 1 }),
      entry("b", { status: "submitted", taskId: "t", nextAttemptAt: 5, lastError: "x" }),
      entry("c", { status: "succeeded" }),
    ],
    { lastSubmitAt: 123, maxConcurrent: 3, retryLimit: 5 },
  );
  assert.deepEqual(parseNodeFlowBatchQueueState(JSON.parse(JSON.stringify(state))), state);
  assert.deepEqual(parseNodeFlowBatchQueueState(JSON.stringify(state)), state);
  assert.deepEqual(
    parseNodeFlowBatchQueueState({
      ...state,
      extra: true,
      entries: state.entries.map((item) => ({ ...item, extra: true })),
    }),
    state,
  );
});

test("parse rejects malformed persisted state", () => {
  const valid = queueState([entry("a")]);
  const cases: unknown[] = [
    null,
    [],
    "not json",
    { ...valid, entries: "none" },
    { ...valid, running: "yes" },
    { ...valid, maxConcurrent: 0 },
    { ...valid, retryLimit: -1 },
    { ...valid, lastSubmitAt: "soon" },
    ...[undefined, null, -1, 1.5, "0"].map((approvedMicroUsd) =>
      JSON.stringify({ ...valid, entries: [{ ...entry("a"), approvedMicroUsd }] }),
    ),
    { ...valid, entries: [{ ...entry("a"), status: "weird" }] },
    { ...valid, entries: [{ ...entry("a"), attempts: -1 }] },
    { ...valid, entries: [{ ...entry("a"), attempts: 1.5 }] },
    { ...valid, entries: [{ ...entry("a"), nextAttemptAt: "later" }] },
    { ...valid, entries: [{ ...entry("a"), lastError: 42 }] },
    { ...valid, entries: [{ ...entry("a"), taskId: 42 }] },
    { ...valid, entries: [{ ...entry("a"), nodeId: "" }] },
    { ...valid, entries: [null] },
    { ...valid, entries: [{ nodeId: "a" }] },
  ];
  for (const value of cases)
    assert.equal(parseNodeFlowBatchQueueState(value), null, JSON.stringify(value));
});

test("reconcile classifies retryable vs non-retryable server errorCode values regardless of error copy", () => {
  for (const retryableCode of [
    "TIMEOUT",
    "provider_timeout",
    "PROVIDER_TIMEOUT",
    "output_moderation_unavailable",
    "RATE_LIMITED",
    "SERVICE_UNAVAILABLE",
  ]) {
    const doc = documentWith(
      [videoNode("a")],
      [
        videoRun("a", {
          status: "failed",
          taskId: "t1",
          errorCode: retryableCode,
          error: "生成失败",
        }),
      ],
    );
    const next = reconcileNodeFlowBatchQueue(
      queueState([entry("a", { status: "submitted", taskId: "t1", attempts: 1 })]),
      doc,
      10_000,
    );
    assert.equal(next.entries[0]?.status, "queued", retryableCode);
  }

  for (const terminalCode of [
    "PROVIDER_CONTENT_POLICY",
    "GENERATION_OUTPUT_BLOCKED",
    "provider_failed",
  ]) {
    const doc = documentWith(
      [videoNode("a")],
      [
        videoRun("a", {
          status: "failed",
          taskId: "t2",
          errorCode: terminalCode,
          error: "timeout",
        }),
      ],
    );
    const next = reconcileNodeFlowBatchQueue(
      queueState([entry("a", { status: "submitted", taskId: "t2", attempts: 1 })]),
      doc,
      10_000,
    );
    assert.equal(next.entries[0]?.status, "failed", terminalCode);
  }
});

test("summary counts every status and the total", () => {
  const summary = nodeFlowBatchQueueSummary(
    queueState([
      entry("a"),
      entry("b"),
      entry("c", { status: "submitting" }),
      entry("d", { status: "submitted" }),
      entry("e", { status: "succeeded" }),
      entry("f", { status: "failed" }),
    ]),
  );
  assert.deepEqual(summary, {
    queued: 2,
    submitting: 1,
    submitted: 1,
    succeeded: 1,
    failed: 1,
    total: 6,
  });
});

test("parseNodeFlowBatchQueueState preserves runId, baselineRunId, and updatedAt and reconciles by attempt runId", () => {
  const runId = crypto.randomUUID();
  const baselineRunId = crypto.randomUUID();
  const parsed = parseNodeFlowBatchQueueState({
    entries: [
      {
        nodeId: "a",
        title: "a",
        approvedMicroUsd: 1,
        status: "submitted",
        attempts: 1,
        lastError: null,
        nextAttemptAt: null,
        taskId: null,
        runId,
        baselineRunId,
        updatedAt: 12_345,
      },
    ],
    running: true,
    maxConcurrent: 2,
    retryLimit: 4,
    lastSubmitAt: 10_000,
  });
  assert.equal(parsed?.entries[0]?.runId, runId);
  assert.equal(parsed?.entries[0]?.baselineRunId, baselineRunId);
  assert.equal(parsed?.entries[0]?.updatedAt, 12_345);

  const newerRun = videoRun("a", { status: "running", taskId: "task-new" });
  const doc = documentWith([videoNode("a")], [newerRun]);
  const wrongRun = reconcileNodeFlowBatchQueue(
    queueState([entry("a", { status: "submitted", taskId: null, runId })]),
    doc,
    20_000,
  );
  // Stale entry bound to an older runId waits for timeout instead of adopting another run's task.
  assert.equal(wrongRun.entries[0]?.taskId, null);

  const matchedRun = reconcileNodeFlowBatchQueue(
    queueState([entry("a", { status: "submitted", taskId: null, runId: newerRun.id })]),
    doc,
    20_000,
  );
  assert.equal(matchedRun.entries[0]?.taskId, "task-new");
});

test("batch accepts upstream scripts and never adopts an earlier success after blocked submission", () => {
  const script = createNodeFlowNode("text", { x: 0, y: 0 }, { id: "script" });
  script.text = "Pan slowly";
  const previous = videoRun("clip", { status: "succeeded", results: [videoResult()] });
  const doc = documentWith([script, videoNode("clip", "")], [previous]);
  doc.edges.push({ id: "script-edge", source: "script", target: "clip" });
  const queue = createNodeFlowBatchQueue(doc, ["clip"], 1);
  assert.equal(queue.entries.length, 1);
  const shot = queue.entries[0];
  assert.equal(shot.baselineRunId, previous.id);
  assert.equal(submittedBatchRun(doc, shot), undefined);
  assert.equal(submittedBatchRun(doc, shot, { status: "blocked" }), undefined);
  const other = videoRun("clip");
  doc.runs.push(other);
  assert.equal(submittedBatchRun(doc, shot, { status: "failed" }), undefined);
  assert.equal(submittedBatchRun(doc, shot, { status: "submitted", runId: other.id }), other);
});

test("restore drops a persisted queue whose runs are all finished, failed or cancelled", () => {
  const document = documentWith(
    [videoNode("a"), videoNode("b"), videoNode("c")],
    [
      videoRun("a", { status: "succeeded", taskId: "ta", results: [videoResult()] }),
      videoRun("b", { status: "failed", taskId: "tb", error: "boom" }),
      videoRun("c", { status: "cancelled", taskId: "tc" }),
    ],
  );
  const stale = queueState(
    [
      entry("a", { status: "succeeded", taskId: "ta" }),
      entry("b", { status: "failed", taskId: "tb", attempts: 4 }),
      entry("c", { status: "failed", taskId: "tc" }),
    ],
    { running: false },
  );
  assert.equal(restoreNodeFlowBatchQueue(JSON.stringify(stale), document, 0), null);
});

test("restore drops a queue whose nodes no longer exist", () => {
  const orphaned = queueState([entry("gone", { status: "submitted", taskId: "t" })]);
  assert.equal(restoreNodeFlowBatchQueue(orphaned, documentWith([videoNode("other")]), 0), null);
});

test("restore folds document progress in and drops a queue that finished while the page was closed", () => {
  const document = documentWith(
    [videoNode("a")],
    [videoRun("a", { status: "succeeded", taskId: "ta", results: [videoResult()] })],
  );
  const persisted = queueState([entry("a", { status: "submitted", taskId: "ta" })]);
  assert.equal(restoreNodeFlowBatchQueue(persisted, document, 0), null);
});

test("restore keeps a genuinely in-flight queue resumable", () => {
  const document = documentWith(
    [videoNode("a"), videoNode("b"), videoNode("c")],
    [videoRun("a", { status: "running", taskId: "ta" })],
  );
  const persisted = queueState([
    entry("a", { status: "submitted", taskId: "ta" }),
    entry("b", { status: "queued" }),
    entry("c", { status: "failed" }),
  ]);
  const restored = restoreNodeFlowBatchQueue(JSON.stringify(persisted), document, 0);
  assert.ok(restored);
  assert.equal(restored.running, true);
  assert.deepEqual(
    restored.entries.map((item) => item.status),
    ["submitted", "queued", "failed"],
  );
  assert.equal(hasNodeFlowBatchQueueInFlightWork(restored), true);
});

test("restore rejects malformed persisted state", () => {
  assert.equal(restoreNodeFlowBatchQueue("not json", documentWith([]), 0), null);
  assert.equal(restoreNodeFlowBatchQueue({ entries: "x" }, documentWith([]), 0), null);
});

test("completed videos stay eligible for explicit selection but only new shots contribute to the default total", () => {
  const upload = videoNode("upload");
  upload.media = { id: "uploaded", url: "https://cdn.example.com/upload.mp4", duration: 4 };
  const doc = documentWith(
    [videoNode("done"), upload, videoNode("new"), videoNode("last")],
    [videoRun("done", { status: "succeeded", results: [videoResult()] })],
  );
  const queue = createNodeFlowBatchQueue(
    doc,
    doc.nodes.map((item) => item.id),
    0,
  );
  assert.equal(queue.entries.length, 4);
  const selected = defaultNodeFlowBatchSelection(doc, queue.entries);
  assert.deepEqual(selected, ["new", "last"]);
  assert.equal(
    nodeFlowBatchTotal(queue.entries.filter((entry) => selected.includes(entry.nodeId))),
    960_000,
  );
  assert.equal(nodeFlowBatchTotal(queue.entries), 1_920_000);
  assert.deepEqual(parseNodeFlowBatchQueueState(JSON.stringify(queue)), queue);
});

test("a declined price change is never automatically retried as a missing task", () => {
  const doc = documentWith(
    [videoNode("shot")],
    [videoRun("shot", { taskId: null, status: "failed", errorCode: "QUOTE_CHANGED" })],
  );
  const next = reconcileNodeFlowBatchQueue(
    queueState([entry("shot", { status: "submitting" })]),
    doc,
    0,
  );
  assert.equal(next.entries[0].status, "failed");
});
