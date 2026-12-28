import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type FlowAgentRunReport } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { useFlowAgentChat } = await import("./use-flow-agent-chat");

const originalFetch = globalThis.fetch;
let historyRequests: string[] = [];
let reports: unknown[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
  if (url.pathname.endsWith("/flow/chat")) {
    const { runReport, continueRunId } = JSON.parse(String(init?.body));
    reports.push(runReport ?? continueRunId);
    return Response.json({ success: true, data: { runId: "run", duplicate: true } });
  }
  historyRequests.push(url.searchParams.get("projectId") ?? "");
  return Response.json({
    success: true,
    data: {
      messages: [
        {
          id: "saved",
          role: "user",
          content: [{ type: "text", content: "Earlier request" }],
          createdAt: "2026-12-27T00:00:00.000Z",
        },
      ],
      nextCursor: null,
      hasMore: false,
    },
  });
}) as typeof fetch;
afterEach(() => {
  cleanup();
  historyRequests = [];
  reports = [];
  useAgentStore.setState({ activeProjectId: null, activeUserId: null, chatHistory: [] });
});
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

const report: FlowAgentRunReport = {
  type: "flow_run",
  nodes: [{ nodeId: "a", title: "Shot 1", result: "failed", error: "Blocked" }],
};

function renderChat(
  open: boolean,
  pending: FlowAgentRunReport | null = null,
  server: () => object = () => ({}),
) {
  let taken = false;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(
    (props: { projectId: string; open: boolean }) =>
      useFlowAgentChat({
        ...props,
        ownerId: "user",
        editor: {
          commit: () => false,
          graph: {} as never,
          selectedIds: [],
          getNewNodeDraft: () => ({}),
        },
        readDocument: createNodeFlowDocument,
        run: {
          submit: () => ({ error: "unused" }),
          awaitingNodeIds: () => new Set<string>(),
          report: taken ? null : pending,
          takeReport: () => {
            taken = true;
          },
          ...server(),
        },
      }),
    {
      initialProps: { projectId: "one", open },
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    },
  );
}

test("history loads on first open and shows only this project's messages", async () => {
  const { result, rerender } = renderChat(false);
  assert.deepEqual(historyRequests, []);
  rerender({ projectId: "one", open: true });
  await waitFor(() => assert.equal(result.current.messages.length, 1));
  useAgentStore.getState().setActiveProject("another", "user");
  await waitFor(() => assert.deepEqual(result.current.messages, []));
  assert.deepEqual(historyRequests, ["one"]);
});

test("leaving the canvas stops the running turn", async () => {
  const { unmount } = renderChat(false);
  const controller = new AbortController();
  useAgentStore.getState().beginRequest("one", "request", controller);
  unmount();
  assert.equal(controller.signal.aborted, true);
  assert.equal(useAgentStore.getState().isWorking, false);
});

test("a finished run is reported to the Agent once", async () => {
  renderChat(false, report);
  await waitFor(() => assert.equal(reports.length, 1));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(reports, [report]);
});

test("a server run started here carries on once with its planned next step", async () => {
  const run = (id: string, fields: object = {}) => ({
    id,
    groupId: `key-${id}`,
    status: "completed",
    agent: { titles: {}, followUp: "Make the videos", continued: false },
    ...fields,
  });
  let server = {
    waiting: true,
    startedHere: (key: string) => key !== "key-elsewhere",
    serverRuns: [
      run("elsewhere"),
      run("running", { status: "active" }),
      run("stopped", { status: "stopped" }),
      run("used", { agent: { titles: {}, followUp: "x", continued: true } }),
      run("clean", { agent: { titles: {}, continued: false } }),
      run("mine"),
    ],
  };
  const { rerender } = renderChat(true, null, () => server);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  await settle();
  assert.deepEqual(reports, []);
  server = { ...server, waiting: false };
  rerender({ projectId: "one", open: true });
  await waitFor(() => assert.deepEqual(reports, ["mine"]));
  rerender({ projectId: "one", open: true });
  await settle();
  assert.deepEqual(reports, ["mine"]);
});

test("a run that needs no reply stays in the conversation as one result", async () => {
  let finished: FlowAgentRunReport | null = {
    type: "flow_run",
    nodes: [{ nodeId: "a", title: "Shot 1", result: "succeeded" }],
  };
  const { result, rerender } = renderChat(true, null, () => ({
    finished,
    takeFinished: () => {
      finished = null;
    },
  }));
  await waitFor(() => assert.equal(result.current.messages.length, 2));
  rerender({ projectId: "one", open: true });
  assert.deepEqual(
    result.current.messages.map(({ segments }) => segments[0]?.type),
    ["text", "flow_run"],
  );
  assert.deepEqual(reports, []);
});
