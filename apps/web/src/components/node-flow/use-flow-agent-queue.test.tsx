import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { serializeComposerDocument } = await import("@/components/canvas/chat-composer-document");
const { useFlowAgentQueue } = await import("./use-flow-agent-queue");
afterEach(cleanup);
after(() => dom.restore());

const draft = (text: string) => ({
  document: serializeComposerDocument({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  }),
  withoutSelection: false,
});

function setup(result: () => boolean = () => true) {
  const sent: string[] = [];
  const initialProps = {
    scope: "one",
    working: true,
    lastStatus: "completed" as "completed" | "cancelled" | "failed",
    automatic: false,
    approvalWaiting: false,
  };
  const hook = renderHook(
    (props: typeof initialProps) =>
      useFlowAgentQueue({
        ...props,
        send: async ({ document }) => {
          sent.push(document.text);
          return result();
        },
      }),
    { initialProps },
  );
  return { ...hook, sent, props: initialProps };
}
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 10)));

test("messages leave in order after the turn, never while it runs", async () => {
  const { result, rerender, sent, props } = setup();
  act(() => void result.current.enqueue(draft("a")));
  act(() => void result.current.enqueue(draft("b")));
  await settle();
  assert.deepEqual(sent, []);
  rerender({ ...props, working: false });
  await waitFor(() => assert.deepEqual(sent, ["a", "b"]));
});

test("an approval or an automatic follow-up goes first", async () => {
  const { result, rerender, sent, props } = setup();
  act(() => void result.current.enqueue(draft("a")));
  rerender({ ...props, working: false, automatic: true });
  await settle();
  rerender({ ...props, working: false, approvalWaiting: true });
  await settle();
  assert.deepEqual(sent, []);
  assert.equal(result.current.waitingForApproval, true);
  rerender({ ...props, working: false });
  await waitFor(() => assert.deepEqual(sent, ["a"]));
});

test("stopping or failing pauses the queue and keeps the message", async () => {
  const { result, rerender, sent, props } = setup(() => sent.length > 1);
  act(() => void result.current.enqueue(draft("a")));
  rerender({ ...props, working: false, lastStatus: "cancelled" });
  await settle();
  assert.equal(result.current.controller.pauseReason, "stopped");
  assert.deepEqual(sent, []);
  await act(() => result.current.controller.resume());
  await waitFor(() => assert.equal(result.current.controller.pauseReason, "failed"));
  assert.equal(result.current.controller.items.length, 1);
  await act(() => result.current.controller.resume());
  await waitFor(() => assert.equal(result.current.controller.items.length, 0));
  assert.deepEqual(sent, ["a", "a"]);
});

test("a message can be edited or removed, and never follows to another project", async () => {
  const { result, rerender, sent, props } = setup();
  for (const text of ["a", "b", "c"]) act(() => void result.current.enqueue(draft(text)));
  assert.equal(result.current.enqueue(draft("d")), false);
  const [first, second] = result.current.controller.items;
  act(() => {
    result.current.controller.editItem(first!.id, draft("edited").document);
    result.current.controller.deleteItem(second!.id);
  });
  assert.deepEqual(
    result.current.controller.items.map(({ snapshot }) => snapshot.document.text),
    ["edited", "c"],
  );
  rerender({ ...props, scope: "two", working: false });
  await settle();
  assert.deepEqual(result.current.controller.items, []);
  assert.deepEqual(sent, []);
});
