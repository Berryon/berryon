import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import { updateNodeFlowTimelineShot } from "@/lib/node-flow-timeline";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const { createMemoryRouter, RouterProvider } = await import("react-router");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { canvas } = await import("@/locales/en/canvas");
const { common } = await import("@/locales/en/common");
const { env } = await import("@/env");
const { getCurrentUserId } = await import("@/lib/auth-client");
const { DialogsProvider } = await import("@/components/common/dialogs");
const { projectKeys } = await import("@/hooks/use-projects");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { NodeFlowPage } = await import("./index");
await i18n.init({
  lng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { canvas, common, nodeFlow } },
});

Object.assign(env, { VITE_DEV_MOCK_SESSION: true });
const ownerId = getCurrentUserId()!;
const projectId = "11111111-1111-4111-8111-111111111111";
const originalFetch = globalThis.fetch;
const originalWidth = window.innerWidth;

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAgentStore.setState({ activeProjectId: null, activeUserId: null, chatHistory: [] });
});
after(() => {
  globalThis.fetch = originalFetch;
  Object.assign(window, { innerWidth: originalWidth });
  dom.restore();
});

test("the page docks the film beside the same Agent panel and quiets the canvas", async () => {
  Object.assign(window, { innerWidth: 1440 });
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const { pathname } = new URL(
      input instanceof Request ? input.url : String(input),
      "http://localhost",
    );
    if (pathname === "/api/user/me")
      return Response.json({ success: true, data: { id: ownerId, balanceMicroUsd: 5_000_000 } });
    if (pathname === "/api/agent/messages")
      return Response.json({
        success: true,
        data: { messages: [], nextCursor: null, hasMore: false },
      });
    return Response.json({ success: false, error: { message: "offline" } }, { status: 404 });
  }) as typeof fetch;
  let document = createNodeFlowDocument();
  for (const [index, id] of ["a", "b"].entries())
    document.nodes.push(
      createNodeFlowNode(
        "video",
        { x: index * 400, y: 0 },
        { id, title: id, media: { id, url: `https://cdn.test/${id}.mp4`, duration: 4 } },
      ),
    );
  document = updateNodeFlowTimelineShot(document, "a", { narration: "Hello" });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(projectKeys(ownerId).detail(projectId), {
    id: projectId,
    userId: ownerId,
    name: "Coffee",
    canvasData: document,
  });
  const router = createMemoryRouter([{ path: "/flows/:id", element: <NodeFlowPage /> }], {
    initialEntries: [`/flows/${projectId}`],
  });
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <DialogsProvider>
          <RouterProvider router={router} />
        </DialogsProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  const find = (selector: string) => window.document.querySelector<HTMLElement>(selector);
  await waitFor(() => assert.ok(find('[data-agent-composer-input][contenteditable="true"]')));
  const drawer = find("[data-flow-agent-drawer]");
  const composer = find("[data-agent-composer-input]");
  assert.ok(drawer);
  const film = find('[data-canvas-top-bar-actions] button[aria-label="Film"]');
  assert.ok(film);
  await act(async () => {
    film.focus();
    fireEvent.click(film);
  });
  assert.ok(find("[data-film-layer]"));
  assert.equal(find("[data-flow-agent-drawer]"), drawer);
  assert.equal(find("[data-agent-composer-input]"), composer);
  assert.ok(find(".node-flow-canvas")?.hasAttribute("inert"));
  assert.equal(film.closest(".invisible") !== null, true);
  assert.match(drawer.textContent ?? "", /What should change\?/);
  assert.equal(find("[data-film-layer]")?.closest("[inert]"), null);

  await act(async () => {
    fireEvent.click(find("[data-film-back]")!);
  });
  assert.equal(find("[data-film-layer]"), null);
  assert.equal(find("[data-flow-agent-drawer]"), drawer);
  assert.equal(find("[data-agent-composer-input]"), composer);
  assert.equal(find(".node-flow-canvas")?.hasAttribute("inert"), false);
  assert.equal(window.document.activeElement, film);
});
