import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
const projectId = crypto.randomUUID();
const requests: { includeDocument?: boolean; knownRevision?: string; connectionId: string }[] = [];
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (request.url.endsWith("/get-session")) {
    return Response.json({ user: { id: "owner" }, session: { id: "session", userId: "owner" } });
  }
  assert.ok(request.url.endsWith("/api/project-review/sync"));
  const body = (await request.json()) as (typeof requests)[number];
  requests.push(body);
  if (requests.length === 2) throw new TypeError("Failed to fetch");
  return Response.json({
    success: true,
    data: {
      revision: requests.length === 1 ? "1" : "2",
      presence: [],
      threads: [],
      viewer: { id: "owner", isOwner: true, canComment: true },
      ...(body.includeDocument === false ? {} : { document: { store: {}, schema: {} } }),
    },
  });
};

const { cleanup, renderHook, waitFor, act } = await import("@testing-library/react");
const { useProjectReview } = await import("./use-project-review");
after(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  dom.restore();
});

test("owner sync retries without a document and starts a fresh revision on the review page", async () => {
  const getCamera = () => undefined;
  const { result, rerender } = renderHook(
    (editor: boolean) =>
      useProjectReview(editor ? { projectId, includeDocument: false } : { projectId }, getCamera),
    { initialProps: true },
  );
  await waitFor(() => assert.equal(result.current.connection, "connected"));
  assert.equal(requests[0].includeDocument, false);
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
  });
  await waitFor(() => assert.equal(result.current.connection, "disconnected"));
  await act(async () => {
    window.dispatchEvent(new Event("online"));
  });
  await waitFor(() => assert.equal(result.current.data?.revision, "2"));
  assert.equal(result.current.connection, "connected");
  assert.equal(result.current.data?.document, undefined);
  assert.equal(requests.length, 3);
  for (const request of requests.slice(1)) {
    assert.equal(request.includeDocument, false);
    assert.equal(request.knownRevision, "1");
    assert.equal(request.connectionId, requests[0].connectionId);
  }

  rerender(false);
  await waitFor(() => assert.ok(result.current.data?.document));
  const page = requests.at(-1)!;
  assert.equal(page.includeDocument, undefined);
  assert.equal(page.knownRevision, undefined);
  assert.notEqual(page.connectionId, requests[0].connectionId);
});
