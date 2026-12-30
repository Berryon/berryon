import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { ReviewAnchor, ReviewThread } from "@repo/shared";
import { useState } from "react";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { canvas } from "@/locales/en/canvas";
import { review } from "@/locales/en/review";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
const token = "t".repeat(43);
const projectId = crypto.randomUUID();
let signedIn = true;
let threads: ReviewThread[] = [];
let failure: { status: number } | "network" | null = null;
const sent: { body: string; clientMutationId: string; anchor: ReviewAnchor; token?: string }[] = [];
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (request.url.endsWith("/get-session"))
    return Response.json(
      signedIn ? { user: { id: "me" }, session: { id: "session", userId: "me" } } : null,
    );
  if (request.url.endsWith("/comment-add")) {
    sent.push(await request.json());
    if (failure === "network") throw new TypeError("Failed to fetch");
    if (failure)
      return Response.json(
        { success: false, error: { code: "CONFLICT", message: "no" } },
        { status: failure.status },
      );
    return Response.json({ success: true, data: { threadId: "t", commentId: "c" } });
  }
  return Response.json({
    success: true,
    data: {
      project: { id: projectId, name: "Film", owner: { id: "o", name: "", image: null } },
      viewer: { id: signedIn ? "me" : null, isOwner: false, canComment: signedIn },
      revision: "1",
      presence: [],
      threads,
    },
  });
};

const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { MemoryRouter } = await import("react-router");
const { ReactFlow, ReactFlowProvider } = await import("@xyflow/react");
const { useFlowComments } = await import("./use-flow-comments");
const { FlowCommentsButton, FlowCommentsDrawer, FlowCommentsLayer } = await import(
  "./flow-comments"
);
const { authClient } = await import("@/lib/auth-client");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { review, canvas } } });

beforeEach(() => {
  signedIn = true;
  threads = [];
  failure = null;
  sent.length = 0;
  sessionStorage.clear();
});
afterEach(cleanup);
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

const thread = (id: string, anchor: Partial<ReviewAnchor>, body: string, resolved = false) => ({
  id,
  authorId: "other",
  anchor: { pageId: "flow", x: 10, y: 20, ...anchor },
  resolved,
  createdAt: "",
  comments: [
    {
      id: `${id}-c`,
      author: { id: "other", name: "Vera", image: null },
      body,
      createdAt: "",
      updatedAt: "",
      deleted: false,
    },
  ],
});
const shot = (x: number) => ({
  id: "shot",
  position: { x, y: 100 },
  width: 200,
  height: 100,
  measured: { width: 200, height: 100 },
  data: {},
});

let api: ReturnType<typeof useFlowComments>;
let signIns = 0;
function Page({ nodes, suspended }: { nodes: ReturnType<typeof shot>[]; suspended?: boolean }) {
  const [open, setOpen] = useState(false);
  api = useFlowComments({ projectId, token, nodes, open, onOpenChange: setOpen, suspended });
  return (
    <>
      <ReactFlow nodes={nodes} edges={[]}>
        <FlowCommentsLayer comments={api} />
      </ReactFlow>
      <FlowCommentsButton comments={api} />
      <FlowCommentsDrawer comments={api} onSignIn={() => (signIns += 1)} />
    </>
  );
}
const page = (nodes: ReturnType<typeof shot>[], suspended = false) => (
  <I18nextProvider i18n={i18n}>
    <MemoryRouter>
      <ReactFlowProvider>
        <Page nodes={nodes} suspended={suspended} />
      </ReactFlowProvider>
    </MemoryRouter>
  </I18nextProvider>
);
async function open(nodes = [shot(300)]) {
  authClient.$store.notify("$sessionSignal");
  const view = render(page(nodes));
  await waitFor(() => {
    assert.equal(api.review.connection, "connected");
    assert.equal(api.canComment, signedIn);
  });
  return view;
}
const pin = (count: number) =>
  document.querySelector<HTMLElement>(`[aria-label="Open discussion ${count}"]`);

test("a pin follows its node, and a removed node leaves only the readable thread", async () => {
  threads = [
    thread("a", { shapeId: "shot", localX: 20, localY: 30 }, "too dark here"),
    thread("b", {}, "nice space"),
    thread("c", {}, "done", true),
  ];
  const view = await open();
  assert.equal(pin(1)?.style.left, `${320 - 14}px`);
  assert.equal(pin(2)?.style.left, `${10 - 14}px`);
  assert.equal(pin(3), null);
  view.rerender(page([shot(500)]));
  await waitFor(() => assert.equal(pin(1)?.style.left, `${520 - 14}px`));
  view.rerender(page([]));
  await waitFor(() => assert.equal(pin(1), null));
  assert.ok(pin(2));
  fireEvent.click(view.getByRole("button", { name: "Comments (2)" }));
  const removed = document.querySelector('[data-review-thread="a"]')!;
  assert.match(removed.textContent!, /Node was removed.*too dark here/);
  assert.doesNotMatch(removed.textContent!, /Locate/);
  assert.match(document.querySelector('[data-review-thread="b"]')!.textContent!, /Locate/);
});

test("a pin opens its thread in the list, also after the list showed resolved ones", async () => {
  threads = [thread("a", { shapeId: "shot" }, "too dark here"), thread("c", {}, "done", true)];
  const view = await open();
  fireEvent.click(view.getByRole("button", { name: "Comments (1)" }));
  act(() => api.setTab("resolved"));
  assert.equal(document.querySelector('[data-review-thread="a"]'), null);
  fireEvent.click(pin(1)!);
  await waitFor(() =>
    assert.equal(document.activeElement?.getAttribute("data-review-thread"), "a"),
  );
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  assert.equal(document.querySelector("[data-canvas-right-drawer]"), null);
});

test("the comment tool places a comment on the node or the empty point that was clicked", async () => {
  await open();
  act(() => api.togglePicking());
  const surface = document.querySelector<HTMLElement>("[data-canvas-comment-surface]")!;
  assert.equal(document.activeElement, surface);
  const click = (clientX: number, clientY: number) => {
    fireEvent.pointerDown(surface, { clientX, clientY });
    fireEvent.click(surface, { clientX, clientY, detail: 1 });
  };
  click(320, 130);
  assert.deepEqual(api.anchor, {
    pageId: "flow",
    x: 320,
    y: 130,
    shapeId: "shot",
    localX: 20,
    localY: 30,
  });
  click(20, 30);
  assert.deepEqual(api.anchor, { pageId: "flow", x: 20, y: 30 });
  fireEvent.keyDown(document.querySelector("textarea")!, { key: "Escape" });
  assert.equal(document.querySelector("textarea"), null);
  assert.equal(document.activeElement, surface);
  click(20, 30);
  const input = document.querySelector("textarea")!;
  fireEvent.change(input, { target: { value: "too dark here" } });
  await act(async () => {
    fireEvent.submit(input.closest("form")!);
  });
  assert.equal(sent[0].body, "too dark here");
  assert.equal(sent[0].token, token);
  assert.deepEqual(sent[0].anchor, { pageId: "flow", x: 20, y: 30 });
  assert.equal(document.querySelector("textarea"), null);
  fireEvent.keyDown(window, { key: "Escape" });
  assert.equal(document.querySelector("[data-canvas-comment-surface]"), null);
});

test("a drag on the comment surface does not leave a comment", async () => {
  await open();
  act(() => api.togglePicking());
  const surface = document.querySelector<HTMLElement>("[data-canvas-comment-surface]")!;
  fireEvent.pointerDown(surface, { clientX: 10, clientY: 10 });
  fireEvent.click(surface, { clientX: 90, clientY: 10, detail: 1 });
  assert.equal(api.anchor, null);
});

test("text survives closing the form, and an unclear failure retries the same comment", async () => {
  await open();
  act(() => api.commentOnNode("shot"));
  fireEvent.change(document.querySelector("textarea")!, { target: { value: "make it night" } });
  fireEvent.pointerDown(document.body);
  assert.equal(document.querySelector("textarea"), null);
  act(() => api.commentOnNode("shot"));
  const input = document.querySelector("textarea")!;
  assert.equal(input.value, "make it night");
  failure = "network";
  const submit = () =>
    act(async () => {
      fireEvent.submit(input.closest("form")!);
    });
  await submit();
  await waitFor(() => assert.equal(input.readOnly, true));
  failure = null;
  await submit();
  assert.equal(sent.length, 2);
  assert.equal(sent[1].clientMutationId, sent[0].clientMutationId);
  assert.equal(document.querySelector("textarea"), null);
});

test("a refused comment stays editable and says the node is gone", async () => {
  await open();
  act(() => api.commentOnNode("shot"));
  const input = document.querySelector("textarea")!;
  fireEvent.change(input, { target: { value: "too dark" } });
  failure = { status: 409 };
  await act(async () => {
    fireEvent.submit(input.closest("form")!);
  });
  await waitFor(() =>
    assert.equal(document.querySelector('[role="alert"]')?.textContent, "Node was removed"),
  );
  assert.equal(input.readOnly, false);
  assert.equal(input.value, "too dark");
});

test("signed-out viewers read comments and are asked to sign in", async () => {
  signedIn = false;
  threads = [thread("a", { shapeId: "shot" }, "too dark here")];
  const view = await open();
  act(() => api.togglePicking());
  assert.equal(api.picking, false);
  fireEvent.click(view.getByRole("button", { name: "Comments (1)" }));
  assert.match(document.querySelector("aside")!.textContent!, /too dark here/);
  fireEvent.click(view.getByRole("button", { name: "Sign in to comment" }));
  assert.equal(signIns, 1);
});

test("picking a reference or opening the film ends commenting", async () => {
  const view = await open();
  act(() => api.togglePicking());
  view.rerender(page([shot(300)], true));
  assert.equal(document.querySelector("[data-canvas-comment-surface]"), null);
});
