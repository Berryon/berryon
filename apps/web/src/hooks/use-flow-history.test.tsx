import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { createElement } = await import("react");
const { act, cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { flowHistoryKeys, useFlowHistory, useFlowHistoryInvalidation, useGenerationTaskCreatedAt } =
  await import("./use-flow-history");

const originalFetch = globalThis.fetch;
const PROJECT = "11111111-1111-4111-8111-111111111111";

interface BrowseRequest {
  cursor: string | null;
  projectId: string;
}
let requests: BrowseRequest[] = [];
let statusRequests = 0;
/** Resolves each browse call; throwing a Response simulates a failed request. */
let respond: (request: BrowseRequest) => Promise<{ tasks: unknown[]; nextCursor: string | null }>;

function task(id: string, createdAt = "2026-12-14T10:00:00.000Z") {
  return { id, createdAt, status: "succeeded", results: [] } as unknown as GenerationTaskSummary;
}

beforeEach(() => {
  requests = [];
  statusRequests = 0;
  respond = async () => ({ tasks: [task("t1")], nextCursor: null });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith("/generation-tasks/status")) {
      statusRequests += 1;
      return Response.json({
        success: true,
        data: { tasks: [task("lookup", "2026-01-02T03:04:05.000Z")] },
      });
    }
    const body = JSON.parse(String(init?.body ?? (await (input as Request).clone().text())));
    const request = { cursor: body.cursor, projectId: body.projectId } as BrowseRequest;
    requests.push(request);
    try {
      return Response.json({ success: true, data: await respond(request) });
    } catch {
      return Response.json(
        { success: false, error: { code: "INTERNAL", message: "boom" } },
        { status: 500 },
      );
    }
  }) as typeof fetch;
});
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
after(() => dom.restore());

function harness() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return { client, wrapper };
}

test("reopening the panel inside the stale window reuses the cache without a request", async () => {
  const { wrapper } = harness();
  const { result, rerender } = renderHook(
    ({ enabled }: { enabled: boolean }) => useFlowHistory(PROJECT, enabled),
    { wrapper, initialProps: { enabled: true } },
  );
  await waitFor(() => assert.equal(result.current.status, "ready"));
  assert.equal(requests.length, 1);
  assert.deepEqual(
    result.current.tasks.map((item) => item.id),
    ["t1"],
  );

  rerender({ enabled: false });
  rerender({ enabled: true });
  // The list is on screen on the very first render after reopening: no loading flash.
  assert.equal(result.current.status, "ready");
  assert.deepEqual(
    result.current.tasks.map((item) => item.id),
    ["t1"],
  );
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(requests.length, 1);
});

test("a stale cache is revalidated on reopen while the old list stays visible", async () => {
  const { client, wrapper } = harness();
  const { result, rerender } = renderHook(
    ({ enabled }: { enabled: boolean }) => useFlowHistory(PROJECT, enabled),
    { wrapper, initialProps: { enabled: true } },
  );
  await waitFor(() => assert.equal(result.current.status, "ready"));
  rerender({ enabled: false });
  await client.invalidateQueries({ queryKey: flowHistoryKeys.project(PROJECT) });
  assert.equal(requests.length, 1, "a closed panel does not refetch");

  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  respond = async () => {
    await gate;
    return { tasks: [task("t2"), task("t1")], nextCursor: null };
  };
  rerender({ enabled: true });
  await waitFor(() => assert.equal(result.current.refreshing, true));
  assert.equal(result.current.status, "ready");
  assert.deepEqual(
    result.current.tasks.map((item) => item.id),
    ["t1"],
  );
  release();
  await waitFor(() =>
    assert.deepEqual(
      result.current.tasks.map((item) => item.id),
      ["t2", "t1"],
    ),
  );
  assert.equal(requests.length, 2);
  assert.equal(result.current.refreshing, false);
});

test("pages follow the cursor, dedupe overlaps, and stop when the cursor runs out", async () => {
  respond = async ({ cursor }) =>
    cursor === null
      ? { tasks: [task("a"), task("b")], nextCursor: "c1" }
      : { tasks: [task("b"), task("c")], nextCursor: null };
  const { wrapper } = harness();
  const { result } = renderHook(() => useFlowHistory(PROJECT, true), { wrapper });
  await waitFor(() => assert.equal(result.current.status, "ready"));
  assert.equal(result.current.hasMore, true);

  act(() => result.current.loadMore());
  await waitFor(() => assert.equal(result.current.hasMore, false));
  assert.deepEqual(
    requests.map((request) => request.cursor),
    [null, "c1"],
  );
  assert.deepEqual(
    result.current.tasks.map((item) => item.id),
    ["a", "b", "c"],
  );
});

test("a failed next page keeps the list, waits for an explicit retry, then recovers", async () => {
  let fail = true;
  respond = async ({ cursor }) => {
    if (cursor === null) return { tasks: [task("a")], nextCursor: "c1" };
    if (fail) throw new Error("boom");
    return { tasks: [task("b")], nextCursor: null };
  };
  const { wrapper } = harness();
  const { result } = renderHook(() => useFlowHistory(PROJECT, true), { wrapper });
  await waitFor(() => assert.equal(result.current.status, "ready"));
  act(() => result.current.loadMore());
  await waitFor(() => assert.equal(result.current.loadMoreFailed, true));
  assert.equal(result.current.status, "ready");
  assert.deepEqual(
    result.current.tasks.map((item) => item.id),
    ["a"],
  );

  const before = requests.length;
  act(() => result.current.loadMore());
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(requests.length, before, "scrolling does not hammer a failing page");

  fail = false;
  act(() => result.current.retryLoadMore());
  await waitFor(() => assert.equal(result.current.loadMoreFailed, false));
  assert.deepEqual(
    result.current.tasks.map((item) => item.id),
    ["a", "b"],
  );
});

test("a failed first page is an error state that reload can recover from", async () => {
  respond = async () => {
    throw new Error("boom");
  };
  const { wrapper } = harness();
  const { result } = renderHook(() => useFlowHistory(PROJECT, true), { wrapper });
  await waitFor(() => assert.equal(result.current.status, "error"));
  assert.equal(result.current.tasks.length, 0);

  respond = async () => ({ tasks: [], nextCursor: null });
  act(() => result.current.reload());
  await waitFor(() => assert.equal(result.current.status, "ready"));
  assert.equal(result.current.tasks.length, 0);
});

test("a finishing generation refreshes the open list; the first observation does not", async () => {
  const { wrapper } = harness();
  type Runs = { id: string; status: "queued" | "running" | "succeeded" }[];
  const { result, rerender } = renderHook(
    ({ runs }: { runs: Runs }) => {
      useFlowHistoryInvalidation(PROJECT, runs);
      return useFlowHistory(PROJECT, true);
    },
    { wrapper, initialProps: { runs: [{ id: "r1", status: "running" }] as Runs } },
  );
  await waitFor(() => assert.equal(result.current.status, "ready"));
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(requests.length, 1, "the initial runs are a baseline, not a change");

  respond = async () => ({ tasks: [task("t2"), task("t1")], nextCursor: null });
  rerender({ runs: [{ id: "r1", status: "succeeded" }] });
  await waitFor(() =>
    assert.deepEqual(
      result.current.tasks.map((item) => item.id),
      ["t2", "t1"],
    ),
  );
  assert.equal(requests.length, 2);

  rerender({ runs: [{ id: "r1", status: "succeeded" }] });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(requests.length, 2, "an unchanged run does not refetch");
});

test("a task's creation time comes from cached history, else one lookup", async () => {
  const { client, wrapper } = harness();
  client.setQueryData(flowHistoryKeys.project(PROJECT), {
    pages: [{ tasks: [task("cached", "2026-12-01T00:00:00.000Z")], nextCursor: null }],
    pageParams: [null],
  });
  const cached = renderHook(() => useGenerationTaskCreatedAt("cached"), { wrapper });
  assert.equal(cached.result.current, "2026-12-01T00:00:00.000Z");
  assert.equal(statusRequests, 0);

  const lookup = renderHook(() => useGenerationTaskCreatedAt("lookup"), { wrapper });
  await waitFor(() => assert.equal(lookup.result.current, "2026-01-02T03:04:05.000Z"));
  assert.equal(statusRequests, 1);

  const none = renderHook(() => useGenerationTaskCreatedAt(null), { wrapper });
  assert.equal(none.result.current, null);
});
