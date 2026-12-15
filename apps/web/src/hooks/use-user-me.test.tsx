import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { renderHook, cleanup, waitFor, act } = await import("@testing-library/react");
const { QueryClient } = await import("@tanstack/react-query");
const { env } = await import("@/env");
const { useUserMe } = await import("./use-user-me");

after(() => dom.restore());

test("a late admin profile cannot populate another login or a signed-out view", async () => {
  const originalFetch = globalThis.fetch;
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
  globalThis.fetch = (async (input: RequestInfo | URL) => {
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
    globalThis.fetch = originalFetch;
    env.VITE_DEV_MOCK_SESSION = originalMockSession;
  }
});
