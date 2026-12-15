import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow } = await import("@/locales/en/node-flow");
const { formatHistoryDateTime } = await import("@/lib/node-flow-history-insert");
const { setTestSessionUser } = await import("@/hooks/flow-history-test-session");
const { NodeFlowTaskCreatedAt } = await import("./media-preview");

const originalFetch = globalThis.fetch;
const TASK = "22222222-2222-4222-8222-222222222222";
const CREATED_AT = "2026-03-04T05:06:07.000Z";
let requests: string[] = [];

beforeEach(() => {
  requests = [];
  setTestSessionUser("user-a");
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requests.push(new URL(input instanceof Request ? input.url : String(input)).pathname);
    return Response.json({
      success: true,
      data: { tasks: [{ id: TASK, createdAt: CREATED_AT, status: "succeeded", results: [] }] },
    });
  }) as typeof fetch;
});
afterEach(() => {
  cleanup();
  setTestSessionUser(null);
  globalThis.fetch = originalFetch;
});
after(() => dom.restore());

async function mount(taskId: string | null | undefined) {
  const i18n = i18next.createInstance();
  await i18n.init({
    lng: "en",
    defaultNS: "nodeFlow",
    resources: { en: { nodeFlow } },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          "dd",
          { "data-testid": "date" },
          React.createElement(NodeFlowTaskCreatedAt, { taskId }),
        ),
      ),
    ),
  );
}

test("the preview date renders the generation's creation time", async () => {
  const view = await mount(TASK);
  const expected = formatHistoryDateTime(CREATED_AT, "en");
  assert.ok(expected.length > 0);
  await waitFor(() => assert.equal(view.getByTestId("date").textContent, expected));
  assert.equal(requests.length, 1);
});

test("a node without a generation task renders nothing and makes no request", async () => {
  for (const taskId of [null, undefined]) {
    const view = await mount(taskId);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(view.getByTestId("date").textContent, "");
    view.unmount();
  }
  assert.deepEqual(requests, []);
});
