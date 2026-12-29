import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import {
  createNodeFlowDocument,
  type FlowAgentChatRequest,
  flowNodeToken,
  type NodeFlowDocument,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import { createNodeFlowHistory } from "@/lib/node-flow-history";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";
import type { NodeFlowAgentDrawerProps } from "./flow-agent-drawer";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent, waitFor, act } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlowAi } = await import("@/locales/en/node-flow-ai");
const { canvas } = await import("@/locales/en/canvas");
const { env } = await import("@/env");
const { getCurrentUserId } = await import("@/lib/auth-client");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { NodeFlowAgentDrawer } = await import("./flow-agent-drawer");
await i18n.init({
  lng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { canvas, nodeFlow: { ...nodeFlowAi, media: { video: "Video" } } } },
});

const projectId = "11111111-1111-4111-8111-111111111111";
const runId = "22222222-2222-4222-8222-222222222222";
Object.assign(env, { VITE_DEV_MOCK_SESSION: true });
const ownerId = getCurrentUserId()!;
const originalFetch = globalThis.fetch;

const run = {
  request: null,
  report: null,
  mode: "manual",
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

function setup(
  controller: () => FlowAgentRunController = () => run,
  empty = false,
  props: Partial<NodeFlowAgentDrawerProps> = {},
  start: NodeFlowDocument = createNodeFlowDocument(),
) {
  let document = start;
  if (!empty)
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
          run={controller()}
          open
          onClose={() => {}}
          {...props}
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
            selectedEdges: [],
            nodes: [],
            addNode: () => undefined,
            onNodesChange: () => {},
            onEdgesChange: () => {},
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

const type = async (container: HTMLElement, value: string) => {
  const input = await waitFor(() => {
    const element = container.querySelector<HTMLElement>("[data-agent-composer-input]");
    assert.equal(element?.getAttribute("contenteditable"), "true");
    return element!;
  });
  act(() => useAgentStore.getState().setComposerDraft(value));
  await waitFor(() => assert.equal(input.textContent, value));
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
  await type(container, "Make it night");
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
  const input = await type(container, "Build a storyboard");
  assert.match((await findByRole("alert")).textContent ?? "", /Too many requests/);
  assert.equal(input.textContent, "Build a storyboard");
  assert.equal(container.querySelectorAll("[data-chat-message-role]").length, 0);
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
  await type(container, "Build a storyboard");
  await waitFor(() => assert.equal(useAgentStore.getState().activeRunId, runId));
  fireEvent.click(await findByRole("button", { name: canvas.chat.stopGeneration }));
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
  await findByText(canvas.agentEvents.process.cancelled);
  assert.equal(read().nodes.length, 1);
});

test("the approval appears only after the Agent finished, and can be pressed at once", async () => {
  let request: { id: string; nodeIds: string[] } | null = null;
  let approvals = 0;
  const { refresh, queryByRole, getByRole, container } = setup(
    () =>
      ({
        ...run,
        request,
        running: false,
        plan: {
          canRun: true,
          totalMicroUsd: 318_000,
          steps: [{ nodeId: "shot", title: "Shot 1", microUsd: 318_000, runStatus: "idle" }],
        },
        view: { phase: "idle", activeNodeIds: [], failedNodeIds: [], blockedNodeIds: [] },
        approve: () => approvals++,
      }) as unknown as FlowAgentRunController,
  );
  await waitFor(() => assert.ok(container.querySelector('[contenteditable="true"]')));
  act(() => {
    useAgentStore.getState().beginRequest(projectId, "turn", new AbortController());
    useAgentStore.getState().addMessage("assistant", "");
  });
  request = { id: "new", nodeIds: ["shot"] };
  refresh();
  assert.equal(queryByRole("button", { name: /^Generate/ }), null);
  assert.equal(queryByRole("region", { name: "Ready to generate" }), null);
  act(() => useAgentStore.getState().finishRequest("turn"));
  const button = getByRole("button", { name: "Generate $0.318" }) as HTMLButtonElement;
  assert.equal(button.disabled, false);
  fireEvent.click(button);
  assert.equal(approvals, 1);
});

test("a starting idea fills the composer without sending it", async () => {
  respond = () => assert.fail("nothing may be sent");
  const { container, findByRole } = setup(() => run, true);
  fireEvent.click(await findByRole("button", { name: /Food ad/ }));
  await waitFor(() =>
    assert.equal(
      container.querySelector("[data-agent-composer-input]")?.textContent,
      nodeFlowAi.flowAgent.starters.foodAd.prompt,
    ),
  );
  assert.equal(
    calls.some(({ path }) => path === "/api/agent/flow/chat"),
    false,
  );
});

test("a message queued during a turn waits for the approval, then sends once", async () => {
  let request: { id: string; nodeIds: string[] } | null = null;
  const { refresh, findByText, getByRole, container } = setup(
    () =>
      ({
        ...run,
        request,
        running: false,
        plan: {
          canRun: true,
          totalMicroUsd: 1,
          steps: [{ nodeId: "shot", title: "Shot 1", microUsd: 1, runStatus: "idle" }],
        },
        view: { phase: "idle", activeNodeIds: [], failedNodeIds: [], blockedNodeIds: [] },
      }) as unknown as FlowAgentRunController,
  );
  respond = () =>
    sse(
      ["run_started", { runId }],
      ["message_delta", { text: "Slower now." }],
      ["done", { runId, status: "completed" }],
    );
  const sent = () => calls.filter(({ path }) => path === "/api/agent/flow/chat");
  await waitFor(() => assert.ok(container.querySelector('[contenteditable="true"]')));
  act(() => {
    useAgentStore.getState().beginRequest(projectId, "turn", new AbortController());
    useAgentStore.getState().addMessage("assistant", "");
    useAgentStore.getState().updateRequestRun("turn", { runId: "turn", status: "completed" });
  });
  await type(container, "Then slow it down");
  assert.equal(sent().length, 0);
  request = { id: "new", nodeIds: ["shot"] };
  refresh();
  act(() => useAgentStore.getState().finishRequest("turn"));
  await findByText(nodeFlowAi.flowAgent.queueWaiting);
  assert.equal(sent().length, 0);
  fireEvent.click(getByRole("button", { name: canvas.chat.append.resume }));
  await findByText("Slower now.");
  assert.deepEqual(
    sent().map(({ body }) => (body as FlowAgentChatRequest).message),
    ["Then slow it down"],
  );
});

test("a removed selection is left out of that message only", async () => {
  respond = () => sse(["run_started", { runId }], ["done", { runId, status: "completed" }]);
  const { container, getByRole } = setup();
  await waitFor(() => assert.ok(container.querySelector('[contenteditable="true"]')));
  fireEvent.click(getByRole("button", { name: nodeFlowAi.flowAgent.removeSelection }));
  const selections = () =>
    calls
      .filter(({ path }) => path === "/api/agent/flow/chat")
      .map(({ body }) => (body as FlowAgentChatRequest).graph.selectedNodeIds);
  await type(container, "First");
  await waitFor(() => assert.deepEqual(selections(), [[]]));
  await waitFor(() => assert.equal(useAgentStore.getState().isWorking, false));
  await type(container, "Second");
  await waitFor(() => assert.deepEqual(selections(), [[], ["shot"]]));
});

test("history shows a referenced node as a chip and a deleted one as muted", async () => {
  const { container } = setup();
  await waitFor(() => assert.ok(container.querySelector('[contenteditable="true"]')));
  act(() => {
    useAgentStore
      .getState()
      .addMessage(
        "user",
        `Darken ${flowNodeToken("shot", "Old")} like ${flowNodeToken("gone", "Lost shot")}`,
      );
  });
  const chips = [...container.querySelectorAll("[data-flow-agent-mention]")];
  assert.deepEqual(
    chips.map((chip) => [chip.getAttribute("data-flow-agent-mention"), chip.textContent]),
    [
      ["node", "Shot 1"],
      ["deleted", "Lost shot"],
    ],
  );
  assert.doesNotMatch(container.textContent ?? "", /node:/);
});

test("an unsent draft with a reference comes back after a reload", async () => {
  const draft = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Darken " },
          { type: "composerReference", attrs: { id: "shot", label: "Shot 1" } },
        ],
      },
    ],
  };
  localStorage.setItem(`berryon-chat-draft:${projectId}`, JSON.stringify(draft));
  const { container } = setup();
  await waitFor(() =>
    assert.equal(
      container.querySelector("[data-composer-reference]")?.getAttribute("data-composer-reference"),
      "shot",
    ),
  );
  assert.ok(localStorage.getItem(`berryon-chat-draft:${projectId}`));
});

test("a canvas with content offers changes to it, with a real reference and no idea pictures", async () => {
  respond = () => assert.fail("nothing may be sent");
  const { container, findByRole, queryByRole } = setup();
  const night = await findByRole("button", { name: "Turn “Shot 1” into a night scene" });
  assert.equal(queryByRole("button", { name: /Food ad/ }), null);
  await waitFor(() => assert.ok(container.querySelector('[contenteditable="true"]')));
  fireEvent.click(night);
  const input = container.querySelector("[data-agent-composer-input]")!;
  await waitFor(() =>
    assert.equal(
      input.querySelector("[data-composer-reference]")?.getAttribute("data-composer-reference"),
      "shot",
    ),
  );
  assert.match(input.textContent ?? "", /^Turn .*Shot 1.* into a night scene$/);
  assert.doesNotMatch(useAgentStore.getState().composerDraft, /node:/);
});

test("the composer has two generation modes and hides them without billing", async () => {
  let mode: FlowAgentRunController["mode"] = "manual";
  let billingEnabled = true;
  const ui = setup(() => ({
    ...run,
    mode,
    billingEnabled,
    setMode: (value) => {
      if (typeof value === "string") mode = value;
    },
  }));
  fireEvent.click(ui.getByRole("button", { name: "Generation mode, Manual" }));
  const manual = await ui.findByRole("button", { name: /Manual Ask me before each generation/ });
  assert.equal(manual.getAttribute("aria-pressed"), "true");
  const automatic = ui.getByRole("button", {
    name: /Automatic Generate without asking, charged to your balance/,
  });
  assert.equal(automatic.getAttribute("aria-pressed"), "false");
  assert.equal(automatic.parentElement?.querySelectorAll("button").length, 2);
  assert.doesNotMatch(automatic.parentElement?.textContent ?? "", /\$/);
  fireEvent.click(automatic);
  ui.refresh();
  assert.ok(ui.getByRole("button", { name: "Generation mode, Automatic" }));
  billingEnabled = false;
  ui.refresh();
  assert.equal(ui.queryByRole("button", { name: /Generation mode/ }), null);
});

const clips = () => {
  const document = createNodeFlowDocument();
  for (const [index, id] of ["one", "two"].entries())
    document.nodes.push(
      createNodeFlowNode(
        "video",
        { x: index * 600, y: 0 },
        { id, title: `Clip ${id}`, media: { id, url: `https://cdn.test/${id}.mp4`, duration: 5 } },
      ),
    );
  return document;
};

test("film edits in one turn become one free row and one undo step", async () => {
  respond = ({ body }) => {
    const { film } = (body as FlowAgentChatRequest).graph;
    return sse(
      ["run_started", { runId }],
      [
        "action",
        {
          _type: "edit_film",
          runId,
          projectId,
          toolCallId: "cut",
          expectedRevision: film!.revision,
          edit: { shots: [{ nodeId: "one", trimEnd: 3 }, { nodeId: "two" }] },
        },
      ],
      [
        "action",
        {
          _type: "edit_film",
          runId,
          projectId,
          toolCallId: "stale",
          expectedRevision: film!.revision,
          edit: { captions: false },
        },
      ],
      ["message_delta", { text: "Clip one is shorter." }],
      ["done", { runId, status: "completed" }],
    );
  };
  const { container, read, refresh, findByText, getByText, getAllByRole, queryByText } = setup(
    undefined,
    true,
    {},
    clips(),
  );
  await type(container, "Shorter");
  await findByText("Clip one is shorter.");
  await waitFor(() => assert.equal(useAgentStore.getState().isWorking, false));
  const acks = calls
    .filter((call) => call.path === "/api/agent/actions/ack")
    .map(({ body }) => body as { success: boolean; error?: string; flowResult: unknown });
  assert.deepEqual(
    acks.map(({ success }) => success),
    [true, false],
  );
  assert.match(acks[1].error ?? "", /changed the film/);
  assert.equal(read().timeline?.shots[0].trimEnd, 3);
  assert.equal(read().timeline?.captions, undefined);
  refresh();
  assert.ok(getByText("Clip one"));
  assert.ok(getByText("Free"));
  const undo = getAllByRole("button", { name: "Undo these changes" });
  assert.equal(undo.length, 1);
  fireEvent.click(undo[0]);
  assert.equal(read().timeline, undefined);
  assert.equal(queryByText("Free"), null);
});

test("inside the film the chat sends the chosen shot and never the hidden canvas selection", async () => {
  respond = () => sse(["run_started", { runId }], ["done", { runId, status: "completed" }]);
  const { container, getByText, getByRole } = setup(
    undefined,
    true,
    { film: { selectedShotId: "two" } },
    clips(),
  );
  await type(container, "Shorter");
  const sent = () =>
    calls
      .filter((call) => call.path === "/api/agent/flow/chat")
      .map(({ body }) => (body as FlowAgentChatRequest).graph);
  await waitFor(() => assert.equal(sent().length, 1));
  assert.deepEqual(sent()[0].selectedNodeIds, []);
  assert.equal(sent()[0].film?.selectedNodeId, "two");
  await waitFor(() => assert.equal(useAgentStore.getState().isWorking, false));
  assert.ok(getByText("Clip two"));
  fireEvent.click(getByRole("button", { name: "Leave the selection out of this message" }));
  await type(container, "Everything");
  await waitFor(() => assert.equal(sent().length, 2));
  assert.equal(sent()[1].film?.selectedNodeId, undefined);
});

test("a custom run summary is visible before the user sends a message", async () => {
  const { container } = setup(undefined, false, {
    intro: <div>Preparing clips</div>,
    summarizedIds: ["audio"],
    filmAudio: {
      activeRun: { id: "audio" },
      records: [],
      activeItems: [],
      continuable: [],
    } as unknown as NodeFlowAgentDrawerProps["filmAudio"],
  });
  await waitFor(() => assert.match(container.textContent ?? "", /Preparing clips/));
  assert.ok(container.querySelector("[data-agent-composer-input]"));
});
