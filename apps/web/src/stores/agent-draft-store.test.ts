import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, render } = await import("@testing-library/react");
const { createElement } = await import("react");
const { processSSEEvent } = await import("@/lib/agent/agent-sse-events");
const { MessageBubble } = await import("@/components/canvas/agent-message-bubble");
const { FlowAgentMessage } = await import("@/components/node-flow/flow-agent-message");
const { getAgentDraft } = await import("./agent-draft-store");
const { useAgentStore } = await import("./use-agent-store");

const projectId = "00000000-0000-4000-8000-000000000001";
const runId = "00000000-0000-4000-8000-000000000002";
const fakeEditor = {} as Parameters<typeof processSSEEvent>[1];

let activeRequest = "";
const emit = (event: string, data: unknown, requestId = activeRequest) =>
  processSSEEvent(`event: ${event}\ndata: ${JSON.stringify(data)}`, fakeEditor, {
    request: { projectId, requestId },
  });
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const assistant = () =>
  useAgentStore.getState().chatHistory.find((message) => message.role === "assistant")!;

function Bubble() {
  const message = useAgentStore((state) =>
    state.chatHistory.find((item) => item.role === "assistant"),
  );
  const isWorking = useAgentStore((state) => state.isWorking);
  return message ? createElement(MessageBubble, { message, isWorking }) : null;
}
const visible = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-agent-message-text]")].map((node) => node.textContent);

beforeEach(async () => {
  cleanup();
  useAgentStore.setState({
    chatHistory: [],
    activeProjectId: null,
    activeRequestId: null,
    activeRunId: null,
    abortController: null,
    isWorking: false,
  });
  const store = useAgentStore.getState();
  activeRequest = crypto.randomUUID();
  store.beginRequest(projectId, activeRequest, new AbortController());
  store.addMessage("assistant", "");
  await emit("run_started", { runId });
});

test("batches chunks into one frame and keeps them out of chat history", async () => {
  const before = useAgentStore.getState().chatHistory;
  await emit("message_draft", { text: "First line." });
  await emit("message_draft", { text: "\nSecond line." });
  assert.notEqual(getAgentDraft().requestId, activeRequest);
  await frame();
  assert.equal(getAgentDraft().text, "First line.\nSecond line.");
  assert.equal(useAgentStore.getState().chatHistory, before);
});

test("the final text replaces the draft in place, exactly once", async () => {
  const { container } = render(createElement(Bubble));
  await act(async () => {
    await emit("message_draft", { text: "First line." });
    await frame();
  });
  const node = container.querySelector("[data-agent-message-text]")!;
  assert.deepEqual(visible(container), ["First line."]);
  const indicator = container.querySelector(".text-shimmer")!;
  assert.ok(node.compareDocumentPosition(indicator) & Node.DOCUMENT_POSITION_FOLLOWING);

  await act(async () => {
    await emit("text_segment_start", {});
  });
  assert.deepEqual(visible(container), ["First line."]);
  await act(async () => {
    await emit("message_delta", { text: "First line. Then the rest." });
  });
  assert.deepEqual(visible(container), ["First line. Then the rest."]);
  assert.equal(container.querySelector("[data-agent-message-text]"), node);
  assert.deepEqual(assistant().segments, [{ type: "text", content: "First line. Then the rest." }]);
});

test("text kept before a later step stays in place as its own part of the reply", async () => {
  const { container } = render(createElement(Bubble));
  await act(async () => {
    await emit("message_draft", { text: "The plan." });
    await frame();
  });
  const node = container.querySelector("[data-agent-message-text]");
  await act(async () => {
    await emit("text_segment_start", {});
    await emit("message_delta", { text: "The plan. In full." });
    await emit("text_segment_end", {});
  });
  assert.deepEqual(visible(container), ["The plan. In full."]);
  assert.equal(container.querySelector("[data-agent-message-text]"), node);
  await act(async () => {
    await emit("text_segment_start", {});
    await emit("message_delta", { text: "Done." });
    await emit("text_segment_end", {});
  });
  assert.deepEqual(visible(container), ["The plan. In full.", "Done."]);
  assert.equal(container.querySelector("[data-agent-message-text]"), node);
});

test("a reset drops shown and queued text, and can carry a replacement", async () => {
  await emit("message_draft", { text: "Old." });
  await emit("message_draft", { reset: true });
  await frame();
  assert.equal(getAgentDraft().text, "");
  await emit("message_draft", { text: "Old." });
  await frame();
  await emit("message_draft", { reset: true, text: "New." });
  await frame();
  assert.equal(getAgentDraft().text, "New.");
});

for (const [name, end] of [
  ["error", () => emit("error", { message: "Failed" })],
  ["done", () => emit("done", { runId, status: "completed" })],
  ["stop", async () => useAgentStore.getState().interrupt()],
  ["disconnect", async () => useAgentStore.getState().finishRequest(activeRequest)],
  ["project switch", async () => useAgentStore.getState().setActiveProject("other")],
] as const) {
  test(`the draft disappears on ${name}`, async () => {
    const { container } = render(createElement(Bubble));
    await act(async () => {
      await emit("message_draft", { text: "Draft text." });
      await frame();
    });
    assert.deepEqual(visible(container), ["Draft text."]);
    await act(async () => {
      await emit("message_draft", { text: " Still queued." });
      await end();
      await frame();
    });
    assert.deepEqual(visible(container), []);
    assert.doesNotMatch(JSON.stringify(useAgentStore.getState().chatHistory), /Draft text/);
  });
}

test("a draft from an earlier request is ignored", async () => {
  await emit("message_draft", { text: "Stale." }, "earlier");
  await frame();
  assert.notEqual(getAgentDraft().requestId, activeRequest);
});

test("the node canvas Agent shows the same draft", async () => {
  const message = assistant();
  const { container } = render(
    createElement(FlowAgentMessage, { message, onLocate: () => {}, working: true }),
  );
  await act(async () => {
    await emit("message_draft", { text: "Draft text." });
    await frame();
  });
  assert.deepEqual(visible(container), ["Draft text."]);
});

test.after(() => {
  cleanup();
  dom.restore();
});
