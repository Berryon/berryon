import assert from "node:assert/strict";
import { after, test } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { MarketingToolTaskSummary } from "../../lib/marketing-tools-api";

const dom = installDomTestGlobals();
after(() => dom.restore());

const { act, renderHook } = await import("@testing-library/react");
const { QueryClient, InfiniteQueryObserver } = await import("@tanstack/react-query");
const { ApiError } = await import("@/lib/api");
const { marketingHistoryReadOptions, useMarketingTaskPolling, useOwnedMarketingTask } =
  await import("./useMarketingTaskPolling");

test("an expired session pauses an accepted task until an explicit status retry", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const requests: string[] = [];
  let authorized = false;
  let refreshes = 0;
  let status: string | undefined;
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push(new URL(String(url), "https://test.invalid").pathname);
    assert.deepEqual(JSON.parse(String(init?.body)), { taskIds: ["accepted"] });
    if (!authorized) {
      return Response.json({ success: false, error: { code: "UNAUTHORIZED" } }, { status: 401 });
    }
    return Response.json({
      success: true,
      data: { tasks: [{ id: "accepted", status: "succeeded" }] },
    });
  });
  const { result, rerender, unmount } = renderHook(
    ({ signedIn }) =>
      useMarketingTaskPolling({
        taskId: "accepted",
        signedIn,
        onTask: (task) => {
          status = task.status;
        },
        onError: (err) => assert.fail(String(err)),
        onUnauthorized: () => {
          refreshes++;
        },
      }),
    { initialProps: { signedIn: true } },
  );
  t.after(unmount);
  const tick = () =>
    act(async () => {
      t.mock.timers.tick(2500);
      await new Promise<void>((done) => setImmediate(done));
    });
  await tick();
  assert.equal(result.current.paused, true);
  assert.equal(refreshes, 1);
  rerender({ signedIn: false });
  await tick();
  authorized = true;
  rerender({ signedIn: true });
  await tick();
  assert.deepEqual(requests, ["/api/marketing-tools/status"]);
  act(() => result.current.resume());
  await tick();
  await tick();
  assert.equal(status, "succeeded");
  assert.deepEqual(requests, ["/api/marketing-tools/status", "/api/marketing-tools/status"]);
});

test("unauthorized history with a cached active task ignores timers, focus and invalidation until retry", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const client = new QueryClient();
  const key = ["marketing-history", "fixture-user"];
  const page = { tasks: [{ status: "running" }] };
  client.setQueryData(key, { pages: [page], pageParams: [null] });
  let authorized = false;
  let reads = 0;
  const observer = new InfiniteQueryObserver(client, {
    ...marketingHistoryReadOptions(true),
    queryKey: key,
    queryFn: async () => {
      reads++;
      if (!authorized) throw new ApiError("Unauthorized", "UNAUTHORIZED", undefined, 401);
      return page;
    },
    initialPageParam: null,
    getNextPageParam: () => undefined,
    refetchOnMount: false,
    refetchInterval: 5000,
    refetchOnWindowFocus: true,
  });
  const unsubscribe = observer.subscribe(() => {});
  t.after(() => {
    unsubscribe();
    client.clear();
  });
  await observer.refetch();
  assert.equal(observer.getCurrentResult().isError, true);
  assert.equal(reads, 1);
  t.mock.timers.tick(30000);
  client.getQueryCache().onFocus();
  await client.invalidateQueries({ queryKey: key });
  assert.equal(reads, 1);
  authorized = true;
  assert.equal((await observer.refetch()).isSuccess, true);
  assert.equal(reads, 2);
  t.mock.timers.tick(5000);
  await Promise.resolve();
  assert.equal(reads, 3);
});

test("signed-out and switched users cannot view or replace the returning owner's active task", (t) => {
  const initialProps: { userId?: string } = { userId: "A" };
  const { result, rerender, unmount } = renderHook(({ userId }) => useOwnedMarketingTask(userId), {
    initialProps,
  });
  t.after(unmount);
  const task = { id: "accepted", status: "running" } as MarketingToolTaskSummary;
  act(() => result.current.setTask(task));
  rerender({ userId: undefined });
  assert.equal(result.current.task, null);
  assert.equal(result.current.signedOutTaskId, "accepted");
  rerender({ userId: "B" });
  assert.equal(result.current.task, null);
  assert.equal(result.current.signedOutTaskId, null);
  act(() => result.current.updateTask({ ...task, id: "other", status: "succeeded" }));
  rerender({ userId: "A" });
  assert.equal(result.current.task, task);
});

test("only an authorized restore migrates a legacy ID and other accounts keep their own storage", async (t) => {
  const { useRestoreMarketingTask } = await import("./useRestoreMarketingTask");
  const storage = window.localStorage;
  const legacyKey = "test-legacy";
  storage.setItem(legacyKey, "original-A");
  let authorized = false;
  const reads: string[] = [];
  const restored: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    const [id] = JSON.parse(String(init?.body)).taskIds;
    reads.push(id);
    return Response.json({
      success: true,
      data: { tasks: authorized ? [{ id, status: "running" }] : [] },
    });
  });
  const { rerender, unmount } = renderHook(
    ({ ownerKey }) =>
      useRestoreMarketingTask({
        ready: true,
        ownerKey,
        legacyKey,
        canRestore: () => true,
        onRestore: (task) => restored.push(task.id),
      }),
    { initialProps: { ownerKey: "test-B" } },
  );
  t.after(unmount);
  const flush = () =>
    act(async () => {
      await new Promise<void>((done) => setImmediate(done));
    });
  await flush();
  assert.equal(storage.getItem(legacyKey), "original-A");
  assert.equal(storage.getItem("test-B"), null);
  assert.deepEqual(restored, []);
  authorized = true;
  rerender({ ownerKey: "test-A" });
  await flush();
  assert.equal(storage.getItem("test-A"), "original-A");
  assert.equal(storage.getItem(legacyKey), null);
  assert.deepEqual(restored, ["original-A"]);
  rerender({ ownerKey: "test-B" });
  await flush();
  assert.deepEqual(reads, ["original-A", "original-A"]);
  assert.equal(storage.getItem("test-A"), "original-A");
  rerender({ ownerKey: "test-A" });
  await flush();
  assert.deepEqual(restored, ["original-A", "original-A"]);
});
