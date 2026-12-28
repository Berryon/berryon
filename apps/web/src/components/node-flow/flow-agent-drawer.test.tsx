import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import {
  createNodeFlowDocument,
  type FlowAgentChatRequest,
  type NodeFlowDocument,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import { createNodeFlowHistory } from "@/lib/node-flow-history";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent, waitFor, act } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlowAi } = await import("@/locales/en/node-flow-ai");
const { env } = await import("@/env");
const { getCurrentUserId } = await import("@/lib/auth-client");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { NodeFlowAgentDrawer } = await import("./flow-agent-drawer");
await i18n.init({
  lng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: { ...nodeFlowAi, media: { video: "Video" } } } },
});

const projectId = "11111111-1111-4111-8111-111111111111";
const runId = "22222222-2222-4222-8222-222222222222";
Object.assign(env, { VITE_DEV_MOCK_SESSION: true });
const ownerId = getCurrentUserId()!;
const originalFetch = globalThis.fetch;

const run = {
  request: null,
  report: null,
  autoBudgetMicroUsd: null,
  billingEnabled: true,
  takeReport: () => {},
  awaitingNodeIds: () => new Set(),
} as unknown as FlowAgentRunController;

type Call = { path: string; body: unknown };
let calls: Call[] = [];
let respond: (call: Call) => Response | Promise<Response>;

beforeEach(() => {
  calls = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
    const call = {
      path: url.pathname,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    if (call.path === "/api/agent/messages")
      return Response.json({
        success: true,
        data: { messages: [], nextCursor: null, hasMore: false },
      });
    if (call.path === "/api/agent/actions/ack") return Response.json({ success: true });
    return respond(call);
  }) as typeof fetch;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  useAgentStore.setState({ activeProjectId: null, activeUserId: null, chatHistory: [] });
});
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

function sse(...events: Array<[string, unknown]>) {
  return new Response(
    events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join(""),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}

function setup() {
  let document: NodeFlowDocument = createNodeFlowDocument();
  document.nodes.push(
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "shot", title: "Shot 1", prompt: "Day" }),
  );
  const history = createNodeFlowHistory();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = () => (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <NodeFlowAgentDrawer
          projectId={projectId}
          ownerId={ownerId}
          nodeCount={document.nodes.length}
          readDocument={() => document}
          run={run}
          open
          onClose={() => {}}
          editor={{
            commit: (update, group) => {
              const next = update(document);
              if (next === document) return false;
              history.record(document, next, group);
              document = next;
              return true;
            },
            undo: () => {
              document = history.undo(document);
            },
            undoGroup: history.currentGroup(),
            canUndo: history.canUndo(),
            selectedIds: ["shot"],
            getNewNodeDraft: () => ({}),
            graph: { fitView: async () => true } as never,
          }}
        />
      </I18nextProvider>
    </QueryClientProvider>
  );
  const result = render(view());
  return { ...result, read: () => document, refresh: () => result.rerender(view()) };
}

const type = (container: HTMLElement, value: string) => {
  const input = container.querySelector("textarea")!;
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
  return input;
};

test("an Agent edit lands on the canvas, is acknowledged and undoes in one click", async () => {
  respond = ({ body }) => {
    const { graph } = body as FlowAgentChatRequest;
    return sse(
      ["run_started", { runId }],
      [
        "action",
        {
          _type: "edit_flow",
          runId,
          projectId,
          toolCallId: "edit",
          expectedRevisions: { shot: graph.nodes[0]!.revision },
          operations: [
            { type: "update_node", nodeId: "shot", prompt: "Night" },
            { type: "add_node", refId: "clip", nodeType: "video", prompt: "Push in" },
            { type: "connect", source: "shot", target: "clip" },
          ],
        },
      ],
      ["message_delta", { text: "Shot 1 is at night now." }],
      ["done", { runId, status: "completed" }],
    );
  };
  const { container, read, refresh, getByRole, findByText } = setup();
  type(container, "Make it night");
  await findByText("Shot 1 is at night now.");
  await waitFor(() => assert.equal(useAgentStore.getState().isWorking, false));

  const chat = calls.find((call) => call.path === "/api/agent/flow/chat")!;
  assert.deepEqual((chat.body as FlowAgentChatRequest).graph.selectedNodeIds, ["shot"]);
  assert.equal(read().nodes.length, 2);
  assert.equal(read().edges.length, 1);
  assert.equal(read().nodes[0]?.draft.prompt, "Night");
  const ack = calls.find((call) => call.path === "/api/agent/actions/ack")!.body as {
    success: boolean;
    flowResult: { created: Record<string, string>; graph: { nodes: unknown[] } };
  };
  assert.equal(ack.success, true);
  assert.equal(ack.flowResult.created.clip, read().nodes[1]?.id);
  assert.equal(ack.flowResult.graph.nodes.length, 2);

  refresh();
  fireEvent.click(getByRole("button", { name: "Undo these changes" }));
  assert.equal(read().nodes.length, 1);
  assert.equal(read().nodes[0]?.draft.prompt, "Day");
});

test("a rejected request gives the draft back and explains why", async () => {
  respond = () =>
    Response.json(
      { success: false, error: { message: "Too many requests", code: "RATE_LIMITED" } },
      { status: 429 },
    );
  const { container, findByRole } = setup();
  const input = type(container, "Build a storyboard");
  assert.equal((await findByRole("alert")).textContent, "Too many requests");
  assert.equal(input.value, "Build a storyboard");
  assert.equal(container.querySelectorAll(".nf-flow-agent-msg").length, 0);
});

test("Stop ends the turn and ignores edits that arrive afterwards", async () => {
  let push: (event: string, data: unknown) => void = () => {};
  respond = () =>
    new Response(
      new ReadableStream({
        start(controller) {
          push = (event, data) =>
            controller.enqueue(
              new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
            );
          push("run_started", { runId });
        },
      }),
      { headers: { "Content-Type": "text/event-stream" } },
    );
  const { container, read, findByRole, findByText } = setup();
  type(container, "Build a storyboard");
  await waitFor(() => assert.equal(useAgentStore.getState().activeRunId, runId));
  fireEvent.click(await findByRole("button", { name: "Stop" }));
  await act(async () => {
    push("action", {
      _type: "edit_flow",
      runId,
      projectId,
      toolCallId: "late",
      expectedRevisions: {},
      operations: [{ type: "add_node", refId: "late", nodeType: "text" }],
    });
  });
  await findByText("Stopped");
  assert.equal(read().nodes.length, 1);
});
