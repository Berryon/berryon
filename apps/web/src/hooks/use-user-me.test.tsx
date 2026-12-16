import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { renderHook, cleanup, waitFor, act } = await import("@testing-library/react");
const { MutationCache, QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { env } = await import("@/env");
// Better Auth captures fetch when its client is created. Dispatch to the current offline fixture.
const nativeFetch = globalThis.fetch;
let fixture: typeof fetch;
globalThis.fetch = ((...args: Parameters<typeof fetch>) => fixture(...args)) as typeof fetch;
const { useSession } = await import("@/lib/auth-client");
const { useUpdateProfile } = await import("./use-profile");
const { canWriteAccount, useUserMe } = await import("./use-user-me");

after(() => {
  globalThis.fetch = nativeFetch;
  dom.restore();
});

test("a late admin profile cannot populate another login or a signed-out view", async () => {
  const originalMockSession = env.VITE_DEV_MOCK_SESSION;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const owner = "dev-user-00000000-0000-0000-0000-000000000000";
  const key = ["user", "me", owner, "dev-session-00000000-0000-0000-0000-000000000000"];
  const admin = { id: "previous", isAdmin: true };
  client.setQueryData(["user", "me"], admin);
  client.setQueryData(["user", "me", owner, "old-session"], { id: owner, isAdmin: true });
  let profile = admin;
  env.VITE_DEV_MOCK_SESSION = true;
  fixture = (async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith("/get-session")) return Response.json(null);
    assert.equal(url.pathname, "/api/user/me");
    return Response.json({ success: true, data: profile });
  }) as typeof fetch;
  try {
    const { result, rerender } = renderHook(() => useUserMe({}, client));
    assert.equal(result.current.data, undefined);
    await waitFor(() => assert.ok(result.current.isError));
    assert.equal(client.getQueryData(key), undefined);
    profile = { id: owner, isAdmin: false };
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => assert.deepEqual(result.current.data, profile));
    assert.deepEqual(client.getQueryData(key), profile);
    env.VITE_DEV_MOCK_SESSION = false;
    rerender();
    assert.equal(result.current.data, undefined);
    assert.equal(result.current.isFetching, false);
  } finally {
    cleanup();
    client.clear();
    env.VITE_DEV_MOCK_SESSION = originalMockSession;
  }
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("queued profile writes recheck the live session before dispatch", async () => {
  const queued = deferred();
  const checking = deferred();
  const client = new QueryClient({
    mutationCache: new MutationCache({ onMutate: () => queued.promise }),
  });
  const user = { id: "first", name: "First" };
  const writes: string[] = [];
  let holdSession = false;
  fixture = (async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input)).pathname;
    if (path.endsWith("/get-session")) {
      if (holdSession) await checking.promise;
      return Response.json({ user, session: { id: "login", userId: user.id } });
    }
    if (path !== "/api/user/me") writes.push(path);
    return Response.json({ success: true, data: user });
  }) as typeof fetch;
  try {
    const { result } = renderHook(
      () => ({ session: useSession(), me: useUserMe(), save: useUpdateProfile() }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await act(async () => {
      await result.current.session.refetch();
    });
    await waitFor(() => assert.equal(result.current.me.data?.id, user.id));
    assert.ok(canWriteAccount(client, result.current.session.data));
    act(() => result.current.save.mutate({ bio: "Draft" }));
    await waitFor(() => assert.ok(result.current.save.isPending));
    holdSession = true;
    act(() => {
      void result.current.session.refetch();
    });
    await waitFor(() => assert.ok(result.current.session.isRefetching));
    assert.equal(result.current.session.data?.user.id, user.id);
    queued.resolve();
    await waitFor(() => assert.ok(result.current.save.isError));
    assert.deepEqual(writes, []);
    checking.resolve();
    await waitFor(() => assert.equal(result.current.session.isRefetching, false));
  } finally {
    queued.resolve();
    checking.resolve();
    cleanup();
    client.clear();
  }
});

test("a session recheck cancels asset reads and discards a late result across a 503", async () => {
  const { useAssetList } = await import("./use-assets");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = { id: "first", name: "First" };
  const pending = deferred();
  const checking = deferred();
  let fail = false;
  const requests: { owner: string | null; signal?: AbortSignal | null }[] = [];
  fixture = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(input instanceof Request ? input.url : String(input)).pathname;
    if (path.endsWith("/get-session")) {
      if (fail) {
        await checking.promise;
        return Response.json({ message: "Unavailable" }, { status: 503 });
      }
      return Response.json({ user, session: { id: "login", userId: user.id } });
    }
    assert.equal(path, "/api/assets/list");
    requests.push({
      owner: new Headers(init?.headers).get("x-expected-user-id"),
      signal: init?.signal,
    });
    if (requests.length === 1) {
      await pending.promise;
      return Response.json({ success: true, data: { items: [{ title: "Stale" }] } });
    }
    return Response.json({ success: true, data: { items: [{ title: "Fresh" }] } });
  }) as typeof fetch;
  try {
    const { result, rerender } = renderHook(
      (enabled: boolean) => ({ session: useSession(), assets: useAssetList({ enabled }) }),
      {
        initialProps: false,
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await act(async () => {
      await result.current.session.refetch();
    });
    rerender(true);
    await waitFor(() => assert.equal(requests.length, 1));
    assert.equal(requests[0].owner, user.id);
    fail = true;
    act(() => {
      void result.current.session.refetch();
    });
    await waitFor(() => assert.equal(requests[0].signal?.aborted, true));
    pending.resolve();
    checking.resolve();
    await waitFor(() => assert.equal(result.current.session.error?.status, 503));
    assert.equal(result.current.assets.data, undefined);
    assert.equal(requests.length, 1);
    assert.ok(
      client.getQueriesData({ queryKey: ["assets"] }).every(([, data]) => data === undefined),
    );
    fail = false;
    await act(async () => {
      await result.current.session.refetch();
    });
    await waitFor(() => assert.equal(result.current.assets.data?.items[0].title, "Fresh"));
    assert.equal(requests.length, 2);
  } finally {
    checking.resolve();
    pending.resolve();
    cleanup();
    client.clear();
  }
});
