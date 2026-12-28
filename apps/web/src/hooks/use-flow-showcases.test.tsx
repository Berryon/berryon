import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
const fetchCapturedByAuthClient: typeof fetch = async () => Response.json(null);
globalThis.fetch = fetchCapturedByAuthClient;
const { createElement } = await import("react");
const { renderHook, cleanup, waitFor, act } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { env } = await import("@/env");
const { projectKeys } = await import("@/hooks/use-projects");
const { flowShowcaseKeys } = await import("@/lib/flow-showcase-api");
const {
  useCloneFlowShowcase,
  useDeleteFlowShowcase,
  useFlowShowcases,
  usePublishFlowShowcase,
  useUpdateFlowShowcase,
} = await import("./use-flow-showcases");

const originalMockSession = env.VITE_DEV_MOCK_SESSION;
const MOCK_USER_ID = "dev-user-00000000-0000-0000-0000-000000000000";
let paths: string[] = [];

beforeEach(() => {
  paths = [];
  env.VITE_DEV_MOCK_SESSION = true;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    paths.push(url.pathname);
    if (url.pathname.includes("/get-session")) return Response.json(null);
    return Response.json({ success: true, data: [] });
  }) as typeof fetch;
});
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  env.VITE_DEV_MOCK_SESSION = originalMockSession;
});
after(() => dom.restore());

function harness() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidated: unknown[][] = [];
  const original = client.invalidateQueries.bind(client);
  client.invalidateQueries = ((filters?: { queryKey?: readonly unknown[] }) => {
    invalidated.push([...(filters?.queryKey ?? [])]);
    return original(filters as never);
  }) as typeof client.invalidateQueries;
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return { client, invalidated, wrapper };
}

test("the list query runs for the signed-in user under their scoped key", async () => {
  const { client, wrapper } = harness();
  const { result } = renderHook(() => useFlowShowcases(), { wrapper });
  await waitFor(() => assert.equal(result.current.isSuccess, true));
  assert.ok(paths.includes("/api/flow-showcases/list"));
  assert.ok(client.getQueryState(flowShowcaseKeys.list(MOCK_USER_ID)));
});

test("the list query stays disabled without a session user or when switched off", async () => {
  const { wrapper } = harness();
  env.VITE_DEV_MOCK_SESSION = false;
  const signedOut = renderHook(() => useFlowShowcases(), { wrapper });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(signedOut.result.current.fetchStatus, "idle");
  assert.equal(signedOut.result.current.isSuccess, false);

  env.VITE_DEV_MOCK_SESSION = true;
  const off = renderHook(() => useFlowShowcases(false), { wrapper });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(off.result.current.fetchStatus, "idle");
  assert.equal(paths.includes("/api/flow-showcases/list"), false);
});

test("cloning refreshes project lists, not showcases", async () => {
  const { invalidated, wrapper } = harness();
  const { result } = renderHook(() => useCloneFlowShowcase(), { wrapper });
  await act(async () => {
    await result.current.mutateAsync("show-1");
  });
  assert.ok(paths.includes("/api/flow-showcases/use"));
  assert.deepEqual(invalidated, [[...projectKeys(MOCK_USER_ID).lists()]]);
});

for (const [name, useHook, path, input] of [
  ["publishing", usePublishFlowShowcase, "publish", { projectId: "p-1" }],
  ["updating", useUpdateFlowShowcase, "update", { id: "show-1" }],
  ["deleting", useDeleteFlowShowcase, "delete", "show-1"],
] as const) {
  test(`${name} refreshes every showcase query`, async () => {
    const { invalidated, wrapper } = harness();
    const { result } = renderHook(() => useHook(), { wrapper });
    await act(async () => {
      await (result.current.mutateAsync as (value: never) => Promise<unknown>)(input as never);
    });
    assert.ok(paths.includes(`/api/flow-showcases/${path}`));
    assert.deepEqual(invalidated, [[...flowShowcaseKeys.all]]);
  });
}
