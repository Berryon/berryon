import assert from "node:assert/strict";
import { after, afterEach, test } from "node:test";
import { QueryObserver } from "@tanstack/react-query";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { StudioHistoryPage, StudioTask } from "./studio-api";
import type { StudioHistoryData } from "./studio-history-merge";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { queryClient } = await import("@/lib/query-client");
const { STUDIO_HISTORY_POLL_INTERVAL_MS, studioHistoryQueryKey, useStudioHistoryPoll } =
  await import("./use-studio-history-poll");

afterEach(() => {
  cleanup();
  queryClient.clear();
  globalThis.fetch = originalFetch;
});
after(() => dom.restore());

const userId = "11111111-1111-4111-8111-111111111100";
const key = studioHistoryQueryKey(userId);
const cursor = {
  createdAt: "2026-01-01T00:00:00.000Z",
  id: "11111111-1111-4111-8111-111111111111",
};

function task(id: string, status: string, updatedAt = "initial"): StudioTask {
  return { id, status, updatedAt } as unknown as StudioTask;
}

function page(
  tasks: StudioTask[],
  nextCursor: StudioHistoryPage["nextCursor"] = null,
): StudioHistoryPage {
  return { tasks, nextCursor, mediaFacts: {} };
}

function setHistory(pages: StudioHistoryPage[], pageParams: StudioHistoryData["pageParams"]) {
  const data: StudioHistoryData = { pages, pageParams };
  queryClient.setQueryData(key, data);
  return data;
}

async function tick(t: { mock: { timers: { tick: (ms: number) => void } } }) {
  await act(async () => {
    t.mock.timers.tick(STUDIO_HISTORY_POLL_INTERVAL_MS);
    await new Promise<void>((resolve) => setImmediate(resolve));
  });
}

test("polls only active pages, keeps data after a failure and retries next interval", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  setHistory(
    [page([task("active", "running")], cursor), page([task("idle", "succeeded")])],
    [null, cursor],
  );
  const calls: {
    cursor: unknown;
    owner: string | null;
    signal: AbortSignal | undefined;
  }[] = [];
  t.mock.method(globalThis, "fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { cursor?: unknown };
    calls.push({
      cursor: body.cursor ?? null,
      owner: new Headers(init?.headers).get("x-expected-user-id"),
      signal: init?.signal ?? undefined,
    });
    if (calls.length === 1) {
      return Response.json(
        { success: false, error: { message: "temporarily unavailable", code: "TEMP" } },
        { status: 503 },
      );
    }
    return Response.json({
      success: true,
      data: { tasks: [task("active", "succeeded")], mediaFacts: {}, nextCursor: null },
    });
  });

  const { rerender, unmount } = renderHook(() =>
    useStudioHistoryPoll({
      userId,
      data: queryClient.getQueryData<StudioHistoryData>(key),
    }),
  );
  t.after(unmount);

  await tick(t);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.cursor, null);
  assert.equal(calls[0]?.owner, userId);
  assert.ok(calls[0]?.signal instanceof AbortSignal);
  assert.equal(calls[0]?.signal?.aborted, false);
  const afterFailure = queryClient.getQueryData<StudioHistoryData>(key)!;
  assert.equal(afterFailure.pages.length, 2);
  assert.equal(afterFailure.pages[0]?.tasks[0]?.status, "running");
  assert.equal(afterFailure.pages[1]?.tasks[0]?.id, "idle");

  await tick(t);
  assert.equal(calls.length, 2);
  assert.equal(calls[1]?.cursor, null);
  const afterRetry = queryClient.getQueryData<StudioHistoryData>(key)!;
  assert.equal(afterRetry.pages[0]?.tasks[0]?.status, "succeeded");
  assert.equal(afterRetry.pages[1]?.tasks[0]?.id, "idle");
  assert.deepEqual(afterRetry.pageParams, [null, cursor]);

  await act(async () => {
    rerender();
  });
  await tick(t);
  assert.equal(calls.length, 2);
});

test("ignores an in-flight poll after a full refetch and aborts on unmount", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  setHistory([page([task("active", "running", "before")], cursor)], [null]);
  let resolveFetch: ((response: Response) => void) | undefined;
  let signal: AbortSignal | undefined;
  t.mock.method(globalThis, "fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
    signal = init?.signal ?? undefined;
    return new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
  });

  const { rerender, unmount } = renderHook(() =>
    useStudioHistoryPoll({
      userId,
      data: queryClient.getQueryData<StudioHistoryData>(key),
    }),
  );
  t.after(unmount);
  await tick(t);
  assert.ok(signal);
  assert.equal(signal.aborted, false);

  setHistory([page([task("active", "running", "server-refetch")], cursor)], [null]);
  await act(async () => {
    rerender();
  });
  await act(async () => {
    resolveFetch?.(
      Response.json({
        success: true,
        data: {
          tasks: [task("active", "succeeded", "stale-poll")],
          mediaFacts: {},
          nextCursor: null,
        },
      }),
    );
    await new Promise<void>((resolve) => setImmediate(resolve));
  });

  const cached = queryClient.getQueryData<StudioHistoryData>(key)!;
  assert.equal(cached.pages[0]?.tasks[0]?.updatedAt, "server-refetch");
  assert.equal(cached.pages[0]?.tasks[0]?.status, "running");

  await tick(t);
  assert.equal(signal.aborted, false);
  unmount();
  assert.equal(signal.aborted, true);
});

test("does not poll in a hidden tab and resumes when visible", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  setHistory([page([task("active", "running")], cursor)], [null]);
  let visibility: DocumentVisibilityState = "hidden";
  const descriptor = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState");
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(Document.prototype, "visibilityState", descriptor);
    else delete (document as { visibilityState?: unknown }).visibilityState;
  });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    return Response.json({
      success: true,
      data: { tasks: [task("active", "running")], mediaFacts: {}, nextCursor: null },
    });
  });

  const { unmount } = renderHook(() =>
    useStudioHistoryPoll({
      userId,
      data: queryClient.getQueryData<StudioHistoryData>(key),
    }),
  );
  t.after(unmount);

  await tick(t);
  assert.equal(calls, 0);
  visibility = "visible";
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await tick(t);
  assert.equal(calls, 1);
});

test("a running task that its page no longer returns triggers one full refetch", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const loadedAt = Date.now() - 45_000;
  queryClient.setQueryData<StudioHistoryData>(
    key,
    { pages: [page([task("old", "running")], cursor)], pageParams: [null] },
    { updatedAt: loadedAt },
  );
  let polled = [task("old", "running"), task("new", "running")];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: true, data: { tasks: polled, mediaFacts: {}, nextCursor: null } }),
  );
  let fullReads = 0;
  const observer = new QueryObserver<StudioHistoryData>(queryClient, {
    queryKey: key,
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: async () => {
      fullReads += 1;
      return {
        pages: [page([task("new", "running")]), page([task("old", "succeeded")])],
        pageParams: [null, cursor],
      };
    },
  });
  t.after(observer.subscribe(() => {}));
  const { unmount } = renderHook(() =>
    useStudioHistoryPoll({ userId, data: queryClient.getQueryData<StudioHistoryData>(key) }),
  );
  t.after(unmount);

  await tick(t);
  assert.equal(fullReads, 0);
  assert.equal(queryClient.getQueryState(key)?.dataUpdatedAt, loadedAt);

  polled = [task("new", "running")];
  await tick(t);
  assert.equal(fullReads, 1);
  const cached = queryClient.getQueryData<StudioHistoryData>(key)!;
  assert.equal(cached.pages[1]?.tasks[0]?.status, "succeeded");

  await tick(t);
  assert.equal(fullReads, 1);
});
