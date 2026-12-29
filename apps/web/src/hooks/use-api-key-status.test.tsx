import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
let requests = 0;
globalThis.fetch = async () => {
  requests += 1;
  return Response.json({
    success: true,
    data: {
      selfHostMode: true,
      byokEnabled: true,
      storageMode: "fs",
      mediaModelProviders: {},
      providers: [
        {
          provider: "fal",
          configuredByUser: false,
          configuredByServer: true,
          keyPreview: null,
          baseUrl: null,
          model: null,
        },
      ],
    },
  });
};
const { cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createElement } = await import("react");
const { useApiKeyStatus } = await import("./use-api-key-status");
after(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  dom.restore();
});

function render(enabled: boolean) {
  const client = new QueryClient();
  return renderHook(() => useApiKeyStatus(enabled), {
    wrapper: ({ children }) => createElement(QueryClientProvider, { client }, children),
  });
}

test("the hosted product never asks for key status", () => {
  assert.equal(render(false).result.current, null);
  assert.equal(requests, 0);
});

test("self-host reports which kind of key is ready", async () => {
  const view = render(true);
  await waitFor(() => assert.deepEqual(view.result.current, { chat: false, media: true }));
});
