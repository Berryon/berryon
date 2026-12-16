import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { useAIStore } = await import("@/stores/use-ai-store");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { sendAgentMessageDetailed } = await import("./agent-client");

const projectId = "00000000-0000-4000-8000-000000000001";
const editor = {
  getViewportPageBounds: () => ({ x: 0, y: 0, w: 100, h: 100 }),
  getSelectedShapeIds: () => [],
  getCurrentPageShapes: () => [],
} as unknown as Editor;
const content = (text: string) => [{ type: "text" as const, content: text }];
const encoder = new TextEncoder();
const originalFetch = globalThis.fetch;

let chatBodies: Array<{ clientSubmissionId: string }> = [];
let respond: () => Response = () => new Response(null, { status: 500 });

function sse(events: Array<[string, object]>, close: boolean | Error = true) {
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const [event, data] of events)
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        if (close === true) controller.close();
        else if (close instanceof Error) setTimeout(() => controller.error(close), 5);
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}
const runId = "00000000-0000-4000-8000-0000000000aa";
const started: [string, object] = ["run_started", { runId }];
const done = (status: string): [string, object] => ["done", { runId, status }];

beforeEach(() => {
  localStorage.clear();
  useAIStore.setState({ projectId });
  useAgentStore.setState({
    activeProjectId: projectId,
    activeRequestId: null,
    activeRunId: null,
    abortController: null,
    isWorking: false,
    chatHistory: [],
    chatComposerMode: "agent",
    selectedSkillId: null,
  });
  chatBodies = [];
  globalThis.fetch = async (url, init) => {
    if (!String(url).endsWith("/agent/chat")) return Response.json({ success: true, data: {} });
    chatBodies.push(JSON.parse(String(init?.body)));
    return respond();
  };
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});
after(() => dom.restore());

const send = (text: string) =>
  sendAgentMessageDetailed({ editor, projectId, content: content(text) });

test("a double submit of the same content sends one request", async () => {
  respond = () => sse([started, done("completed")]);
  const first = send("Make a poster");
  const second = await send("Make a poster");
  assert.equal(second.accepted, false);
  assert.equal((await first).accepted, true);
  assert.equal(chatBodies.length, 1);
});

test("malformed start frames cannot hide a later acknowledgement or interrupt a run", async () => {
  const accepted: string[] = [];
  const broken = "event: run_started\ndata: {";
  respond = () =>
    new Response(
      [
        broken,
        `event: run_started\ndata: ${JSON.stringify({ runId })}`,
        'event: message_delta\ndata: {"text":"Visible reply"}',
        `event: done\ndata: ${JSON.stringify({ runId, status: "completed" })}`,
        broken,
      ].join("\n\n"),
      { headers: { "Content-Type": "text/event-stream" } },
    );
  const result = await sendAgentMessageDetailed({
    editor,
    projectId,
    content: content("Show the reply"),
    onAccepted: (id) => accepted.push(id),
  });
  assert.deepEqual(accepted, [runId]);
  assert.equal(result.status, "completed");
  assert.match(JSON.stringify(useAgentStore.getState().chatHistory), /Visible reply/);
});

test("a retry after a dropped stream reuses the submission id", async () => {
  respond = () => sse([started], new Error("network lost"));
  const interrupted = await send("Make a poster");
  assert.equal(interrupted.accepted, true);
  assert.equal(interrupted.status, "interrupted");
  respond = () =>
    Response.json({ success: true, data: { runId, duplicate: true, status: "running" } });
  const retried = await send("Make a poster");
  assert.equal(retried.accepted, true);
  assert.equal(chatBodies.length, 2);
  assert.equal(chatBodies[1].clientSubmissionId, chatBodies[0].clientSubmissionId);
});

test("a server-settled duplicate releases the id for the next deliberate retry", async () => {
  respond = () => sse([started], new Error("network lost"));
  await send("Make a poster");
  respond = () =>
    Response.json({ success: true, data: { runId, duplicate: true, status: "failed" } });
  await send("Make a poster");
  respond = () => sse([started, done("completed")]);
  await send("Make a poster");
  assert.notEqual(chatBodies[2].clientSubmissionId, chatBodies[0].clientSubmissionId);
});

test("different text and a completed run both get a fresh submission id", async () => {
  respond = () => sse([started], new Error("network lost"));
  await send("Make a poster");
  respond = () => sse([started, done("completed")]);
  await send("Make a poster in blue");
  assert.notEqual(chatBodies[1].clientSubmissionId, chatBodies[0].clientSubmissionId);
  await send("Make a poster in blue");
  assert.notEqual(chatBodies[2].clientSubmissionId, chatBodies[1].clientSubmissionId);
});

test("a 5xx keeps the id while a 4xx rejection releases it", async () => {
  respond = () => new Response("boom", { status: 503 });
  await send("Make a poster");
  await send("Make a poster");
  assert.equal(chatBodies[1].clientSubmissionId, chatBodies[0].clientSubmissionId);
  respond = () =>
    Response.json({ success: false, error: { message: "bad", code: "BAD" } }, { status: 400 });
  await send("Make a poster");
  assert.equal(chatBodies[2].clientSubmissionId, chatBodies[0].clientSubmissionId);
  await send("Make a poster");
  assert.notEqual(chatBodies[3].clientSubmissionId, chatBodies[2].clientSubmissionId);
});
