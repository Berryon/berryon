import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode, createNodeFlowRun } = await import("@/lib/node-flow");
const { NodeFlowBatchQueue } = await import("./batch-queue");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const PROJECT_ID = "project-1";
const STORAGE_KEY = `node-flow-batch-queue:v1:${PROJECT_ID}`;
const TASK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function videoNode(
  id: string,
  position: { x: number; y: number },
  options: { title?: string; prompt?: string } = {},
): NodeFlowNode {
  return createNodeFlowNode("video", position, {
    id,
    title: options.title ?? id,
    prompt: options.prompt ?? `Prompt ${id}`,
    video: {
      model: "veo-3.1-fast-generate-preview",
      mode: "text",
      duration: 4,
      aspectRatio: "16:9",
    },
  });
}

function threeShotDocument(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(
    videoNode("shot-b", { x: 400, y: 100 }, { title: "Second shot" }),
    videoNode("shot-a", { x: 0, y: 0 }, { title: "Opening shot" }),
    videoNode("shot-c", { x: 800, y: 100 }, { title: "Closing shot" }),
  );
  return document;
}

const RUN_PROJECT_ID = "22222222-2222-4222-8222-222222222222";

/** Attach one persisted run per node (active or failed) so the queue can reconcile. */
function withRuns(
  document: NodeFlowDocument,
  nodeIds: string[],
  status: "running" | "failed",
  error: string | null = null,
): NodeFlowDocument {
  const runs = nodeIds.map((nodeId) => ({
    ...createNodeFlowRun(document, nodeId, RUN_PROJECT_ID),
    status,
    error,
    taskId: TASK_ID,
  }));
  return { ...document, runs: [...document.runs, ...runs] };
}

function batchElement(document: NodeFlowDocument, runNode: (nodeId: string) => Promise<void>) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowBatchQueue, {
      document,
      projectId: PROJECT_ID,
      runNode,
    } as never),
  );
}

function renderBatch(document: NodeFlowDocument, runNode: (nodeId: string) => Promise<void>) {
  return render(batchElement(document, runNode));
}

function openPanel() {
  fireEvent.click(window.document.querySelector("[data-batch-trigger]") as Element);
}

function rows(container: HTMLElement) {
  return [...container.querySelectorAll("[data-batch-shot]")];
}

function deferredRun() {
  const calls: string[] = [];
  const resolvers = new Map<string, (() => void)[]>();
  const runNode = (nodeId: string) => {
    calls.push(nodeId);
    return new Promise<void>((resolve) => {
      const list = resolvers.get(nodeId) ?? [];
      list.push(resolve);
      resolvers.set(nodeId, list);
    });
  };
  const resolveAll = () => {
    for (const list of resolvers.values()) for (const resolve of list) resolve();
    resolvers.clear();
  };
  return { calls, runNode, resolveAll };
}

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("an empty panel shows the empty state and disables start", () => {
  const document = createNodeFlowDocument();
  document.nodes.push(videoNode("no-prompt", { x: 0, y: 0 }, { prompt: "" }));
  const { container } = renderBatch(document, () => Promise.resolve());
  assert.equal(container.querySelector("[data-batch-panel]"), null);
  openPanel();
  assert.ok(container.querySelector("[data-batch-panel]"));
  assert.equal(screen.getByText(nodeFlowEn.batch.empty).textContent, nodeFlowEn.batch.empty);
  assert.equal(rows(container).length, 0);
  assert.equal((container.querySelector("[data-batch-start]") as HTMLButtonElement).disabled, true);
});

test("eligible shots are checked by default and select-all updates the count", () => {
  const { container } = renderBatch(threeShotDocument(), () => Promise.resolve());
  openPanel();
  const shotRows = rows(container);
  assert.equal(shotRows.length, 3);
  assert.equal(container.querySelectorAll("[data-batch-select]").length, 3);
  assert.equal(
    container.querySelector("[data-batch-selected]")?.textContent,
    nodeFlowEn.batch.selected.replace("{{selected}}", "3").replace("{{total}}", "3"),
  );
  fireEvent.click(container.querySelectorAll("[data-batch-select]")[1] as Element);
  assert.equal(
    container.querySelector("[data-batch-selected]")?.textContent,
    nodeFlowEn.batch.selected.replace("{{selected}}", "2").replace("{{total}}", "3"),
  );
  fireEvent.click(container.querySelector("[data-batch-select-all]") as Element);
  assert.equal(container.querySelectorAll("[data-batch-select]:checked").length, 3);
  fireEvent.click(container.querySelector("[data-batch-select-all]") as Element);
  assert.equal(container.querySelectorAll("[data-batch-select]:checked").length, 0);
  assert.equal((container.querySelector("[data-batch-start]") as HTMLButtonElement).disabled, true);
});

test("starting the batch submits at most the concurrency limit", async () => {
  const run = deferredRun();
  const view = renderBatch(threeShotDocument(), run.runNode);
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-batch-start]") as Element);
  });
  assert.equal(run.calls.length, 2);
  // Rate limit (5s) + retry backoff keep the third shot from being submitted immediately.
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(run.calls.length, 2);
  view.unmount();
});

test("a clearance rejection mid-batch retries only that shot with its persisted run key", async (t) => {
  const { submitVideoTask } = await import("@/lib/generation-task-submissions");
  const { env } = await import("@/env");
  const { clearGenerationClearanceCache } = await import("@/components/auth/turnstile-widget");
  const previousSiteKey = env.VITE_TURNSTILE_SITE_KEY;
  const previousUrl = env.VITE_API_URL;
  env.VITE_TURNSTILE_SITE_KEY = "test";
  env.VITE_API_URL = "https://example.test";
  clearGenerationClearanceCache();
  t.after(() => {
    clearGenerationClearanceCache();
    env.VITE_TURNSTILE_SITE_KEY = previousSiteKey;
    env.VITE_API_URL = previousUrl;
  });
  const posts: string[] = [];
  const accepted: string[] = [];
  let statusReads = 0;
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith("/turnstile/generation")) {
      statusReads++;
      const data =
        statusReads === 1
          ? { exempt: true }
          : { active: true, expiresAt: new Date(Date.now() + 60_000).toISOString() };
      return Response.json({ success: true, data });
    }
    assert.ok(String(input).endsWith("/ai-images/video"));
    const key = new Headers(init?.headers).get("Idempotency-Key")!;
    posts.push(key);
    if (posts.length === 2) {
      return Response.json(
        { success: false, error: { code: "GENERATION_CLEARANCE_REQUIRED" } },
        { status: 403 },
      );
    }
    return Response.json({ success: true, data: { task: { id: key } } });
  });
  const document = threeShotDocument();
  document.nodes = document.nodes.filter((node) => node.id !== "shot-c");
  const view = renderBatch(document, async (nodeId) => {
    const run = createNodeFlowRun(document, nodeId, RUN_PROJECT_ID);
    if (run.request.kind !== "video") throw new Error("Expected a video shot");
    const task = await submitVideoTask(run.request.input, run.id);
    accepted.push(task.id);
  });
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-batch-start]") as Element);
  });
  assert.equal(statusReads, 2);
  assert.equal(posts.length, 3);
  assert.notEqual(posts[0], posts[1]);
  assert.equal(posts[1], posts[2]);
  assert.deepEqual(accepted.sort(), posts.slice(0, 2).sort());
});

test("resolved submissions become generating once the canvas stores the run", async () => {
  const run = deferredRun();
  const document = threeShotDocument();
  const view = renderBatch(document, run.runNode);
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-batch-start]") as Element);
  });
  assert.equal(run.calls.length, 2);
  // The canvas persists an active run for each submitted shot before runNode resolves.
  const submitted = withRuns(document, run.calls, "running");
  view.rerender(batchElement(submitted, run.runNode));
  await act(async () => {
    run.resolveAll();
  });
  const statuses = [...view.container.querySelectorAll("[data-batch-shot]")].map((row) =>
    row.getAttribute("data-batch-status"),
  );
  assert.deepEqual(statuses.slice(0, 2), ["submitted", "submitted"]);
  assert.equal(
    view.container.querySelector("[data-batch-summary]")?.textContent,
    nodeFlowEn.batch.summary
      .replace("{{queued}}", "1")
      .replace("{{generating}}", "2")
      .replace("{{failed}}", "0")
      .replace("{{done}}", "0"),
  );
  // D1 regression: submitted work keeps the queue alive and must not claim completion.
  assert.equal(view.container.querySelector("[data-batch-done]"), null);
  assert.equal(
    view.container.querySelector("[data-batch-pause]")?.textContent,
    nodeFlowEn.batch.pause,
  );
  view.unmount();
});

test("clearing the queue while a submission is in flight does not resurrect it", async () => {
  const run = deferredRun();
  const view = renderBatch(threeShotDocument(), run.runNode);
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-batch-start]") as Element);
  });
  assert.equal(run.calls.length, 2);
  assert.ok(window.localStorage.getItem(STORAGE_KEY));
  fireEvent.click(view.container.querySelector("[data-batch-clear]") as Element);
  assert.equal(view.container.querySelectorAll("[data-batch-status]").length, 0);
  assert.equal(window.localStorage.getItem(STORAGE_KEY), null);
  await act(async () => {
    run.resolveAll();
  });
  assert.equal(view.container.querySelectorAll("[data-batch-status]").length, 0);
  assert.equal(window.localStorage.getItem(STORAGE_KEY), null);
  assert.ok(view.container.querySelector("[data-batch-start]"));
  view.unmount();
});

test("retryable failures return to the queue with an attempt count", async () => {
  const runNode = () => Promise.reject(new Error("429 too many requests"));
  const view = renderBatch(threeShotDocument(), runNode);
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-batch-start]") as Element);
  });
  const first = rows(view.container)[0] as HTMLElement;
  assert.equal(first.getAttribute("data-batch-status"), "queued");
  assert.equal(first.getAttribute("data-batch-attempts"), "1");
  assert.match(first.textContent ?? "", /Attempt 1/);
  view.unmount();
});

test("non-retryable failures show a retry-now action", async () => {
  const run = deferredRun();
  const document = threeShotDocument();
  const view = renderBatch(document, run.runNode);
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-batch-start]") as Element);
  });
  const failedDocument = withRuns(document, run.calls, "failed", "Provider rejected the prompt");
  view.rerender(batchElement(failedDocument, run.runNode));
  await act(async () => {
    run.resolveAll();
  });
  const failedRow = rows(view.container)[0] as HTMLElement;
  assert.equal(failedRow.getAttribute("data-batch-status"), "failed");
  assert.ok(failedRow.querySelector("[data-batch-retry]"));
  assert.match(failedRow.textContent ?? "", /Provider rejected the prompt/);
  fireEvent.click(failedRow.querySelector("[data-batch-retry]") as Element);
  // The retry re-queues the shot and the scheduler may already have reserved the slot again.
  const retriedStatus = (rows(view.container)[0] as HTMLElement).getAttribute("data-batch-status");
  assert.ok(retriedStatus === "queued" || retriedStatus === "submitting", retriedStatus ?? "");
  assert.equal((rows(view.container)[0] as HTMLElement).querySelector("[data-batch-retry]"), null);
  view.unmount();
});

test("pause and resume toggle the queue without losing entries", async () => {
  const run = deferredRun();
  const view = renderBatch(threeShotDocument(), run.runNode);
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-batch-start]") as Element);
  });
  const pause = view.container.querySelector("[data-batch-pause]") as HTMLButtonElement;
  assert.equal(pause.textContent, nodeFlowEn.batch.pause);
  fireEvent.click(pause);
  assert.equal(
    (view.container.querySelector("[data-batch-pause]") as HTMLButtonElement).textContent,
    nodeFlowEn.batch.resume,
  );
  assert.equal(rows(view.container).length, 3);
  fireEvent.click(view.container.querySelector("[data-batch-pause]") as Element);
  assert.equal(
    (view.container.querySelector("[data-batch-pause]") as HTMLButtonElement).textContent,
    nodeFlowEn.batch.pause,
  );
  view.unmount();
});

test("the queue persists per project and resumes after remount; clear removes it", async () => {
  const run = deferredRun();
  const document = threeShotDocument();
  const first = renderBatch(document, run.runNode);
  openPanel();
  await act(async () => {
    fireEvent.click(first.container.querySelector("[data-batch-start]") as Element);
  });
  const stored = window.localStorage.getItem(STORAGE_KEY);
  assert.ok(stored);
  const parsed = JSON.parse(stored ?? "null") as { entries: unknown[]; running: boolean };
  assert.equal(parsed.entries.length, 3);
  assert.equal(parsed.running, true);
  first.unmount();

  // Remount: the persisted queue is restored (and auto-continues as running).
  const second = renderBatch(document, () => Promise.resolve());
  openPanel();
  assert.equal(rows(second.container).length, 3);
  assert.equal(
    (second.container.querySelector("[data-batch-pause]") as HTMLButtonElement).textContent,
    nodeFlowEn.batch.pause,
  );
  fireEvent.click(second.container.querySelector("[data-batch-clear]") as Element);
  assert.equal(window.localStorage.getItem(STORAGE_KEY), null);
  assert.equal(rows(second.container).length, 3); // eligible list returns, no queue entries
  second.unmount();
});

test("closing the panel keeps the queue state", async () => {
  const run = deferredRun();
  const view = renderBatch(threeShotDocument(), run.runNode);
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-batch-start]") as Element);
  });
  fireEvent.click(view.container.querySelector("[data-batch-close]") as Element);
  assert.equal(view.container.querySelector("[data-batch-panel]"), null);
  openPanel();
  assert.equal(
    (view.container.querySelector("[data-batch-pause]") as HTMLButtonElement).textContent,
    nodeFlowEn.batch.pause,
  );
  view.unmount();
});
