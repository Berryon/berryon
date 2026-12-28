import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { useFlowAgentChat } = await import("./use-flow-agent-chat");

const originalFetch = globalThis.fetch;
let historyRequests: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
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
  useAgentStore.setState({ activeProjectId: null, activeUserId: null, chatHistory: [] });
});
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

function renderChat(open: boolean) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(
    (props: { projectId: string; open: boolean }) =>
      useFlowAgentChat({
        ...props,
        ownerId: "user",
        editor: { commit: () => false, graph: {} as never, selectedIds: [] },
        readDocument: createNodeFlowDocument,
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
