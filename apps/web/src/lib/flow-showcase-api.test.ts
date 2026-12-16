import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import {
  cloneFlowShowcase,
  deleteFlowShowcase,
  flowShowcaseKeys,
  listFlowShowcases,
  publishFlowShowcase,
  updateFlowShowcase,
} from "./flow-showcase-api";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function stubFetch(data: unknown) {
  const calls: Array<{ path: string; method?: string; body: unknown; owner: string | null }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request?.url ?? String(input));
    const raw = request ? await request.text() : init?.body;
    calls.push({
      path: url.pathname,
      owner: new Headers(request?.headers ?? init?.headers).get("X-Expected-User-Id"),
      method: request?.method ?? init?.method,
      body: typeof raw === "string" && raw ? JSON.parse(raw) : undefined,
    });
    return Response.json({ success: true, data });
  }) as typeof fetch;
  return calls;
}

test("showcase query keys share a root and are scoped to the signed-in user", () => {
  assert.deepEqual(flowShowcaseKeys.list("user-1"), ["flow-showcases", "list", "user-1"]);
  assert.notDeepEqual(flowShowcaseKeys.list("user-1"), flowShowcaseKeys.list("user-2"));
  assert.deepEqual(flowShowcaseKeys.list(undefined), flowShowcaseKeys.list(null));
  assert.deepEqual(
    flowShowcaseKeys.list("user-1").slice(0, flowShowcaseKeys.all.length),
    flowShowcaseKeys.all,
  );
});

test("each call posts to its showcase endpoint with the matching JSON body", async () => {
  const calls = stubFetch({ ok: true });

  await listFlowShowcases("user-1");
  await cloneFlowShowcase("show-1", "user-1");
  assert.deepEqual(
    calls.map(({ owner }) => owner),
    ["user-1", "user-1"],
  );
  await publishFlowShowcase({ projectId: "p-1" } as never);
  await updateFlowShowcase({ id: "show-1", title: "New" } as never);
  await deleteFlowShowcase("show-2");

  assert.deepEqual(
    calls.map((call) => [call.method, call.path, call.body]),
    [
      ["POST", "/api/flow-showcases/list", {}],
      ["POST", "/api/flow-showcases/use", { id: "show-1" }],
      ["POST", "/api/flow-showcases/publish", { projectId: "p-1" }],
      ["POST", "/api/flow-showcases/update", { id: "show-1", title: "New" }],
      ["POST", "/api/flow-showcases/delete", { id: "show-2" }],
    ],
  );
});

test("listing and copying templates require a confirmed owner before sending", () => {
  const calls = stubFetch({});
  assert.throws(() => listFlowShowcases(undefined), /Account unavailable/);
  assert.throws(() => cloneFlowShowcase("show-1", undefined), /Account unavailable/);
  assert.equal(calls.length, 0);
});

test("calls resolve to the unwrapped response data", async () => {
  stubFetch({ id: "show-1" });
  assert.deepEqual(await cloneFlowShowcase("show-1", "user-1"), { id: "show-1" });
});

test("an API failure envelope rejects instead of resolving", async () => {
  globalThis.fetch = (async () =>
    Response.json(
      { success: false, error: { message: "Nope", code: "FORBIDDEN" } },
      { status: 403 },
    )) as typeof fetch;
  await assert.rejects(deleteFlowShowcase("show-1"));
});
