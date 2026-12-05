import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const requests: string[] = [];
let listMode: "items" | "empty" | "pending" | "error" = "empty";
let publicMode: "items" | "error" = "error";
const summary = {
  id: "tpl1",
  name: "My product template",
  description: "two nodes",
  nodeCount: 2,
  updatedAt: "2026-10-01T10:00:00.000Z",
};

// The auth client captures fetch at import time, so install the stub before importing components.
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  requests.push(url);
  if (url.includes("get-session")) {
    return new Response(
      JSON.stringify({ user: { id: "u1" }, session: { id: "s1", userId: "u1" } }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }
  if (url.includes("flow-templates/list")) {
    if (listMode === "pending") return new Promise<Response>(() => {});
    if (listMode === "error")
      return new Response(JSON.stringify({ success: false, error: { message: "boom" } }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    return new Response(
      JSON.stringify({
        success: true,
        data: { items: listMode === "items" ? [summary] : [] },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }
  if (url.includes("flow-templates/public")) {
    if (publicMode === "error")
      return new Response(JSON.stringify({ success: false, error: { message: "boom" } }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    return new Response(JSON.stringify({ success: true, data: { items: [] } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  return new Response(JSON.stringify({ success: true, data: {} }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}) as typeof fetch;

const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowTemplatesDialog } = await import("./templates");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

function renderTemplates(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowTemplatesDialog, {
          open: true,
          onOpenChange: () => {},
          document: createNodeFlowDocument(),
          editor: { selectedIds: [] },
          createIntent: null,
          ...overrides,
        } as never),
      ),
    ),
  );
}

const applyButtons = () => screen.queryAllByRole("button", { name: nodeFlowEn.template.apply });

beforeEach(() => {
  requests.length = 0;
  listMode = "empty";
  publicMode = "error";
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("a closed templates dialog renders no dialog", () => {
  renderTemplates({ open: false });
  assert.equal(screen.queryByRole("dialog"), null);
});

test("shows the local public templates fallback and three apply actions", async () => {
  renderTemplates();
  await waitFor(() => assert.equal(applyButtons().length, 3));
  assert.ok(requests.some((url) => url.includes("flow-templates/public")));
  // The fallback must expose the three curated templates, not just any three buttons.
  assert.ok(screen.getByText(nodeFlowEn.template.builtinProductName));
  assert.ok(screen.getByText(nodeFlowEn.template.builtinPosterName));
  assert.ok(screen.getByText(nodeFlowEn.template.builtinReferenceName));
});

test("shows the empty my-templates state", async () => {
  renderTemplates();
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.template.empty)));
});

test("shows the my-templates loading line", async () => {
  listMode = "pending";
  renderTemplates();
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.template.loading)));
});

test("renders a saved template row with node count and actions", async () => {
  listMode = "items";
  renderTemplates();
  await waitFor(() => assert.ok(screen.getByText("My product template")));
  const meta = screen.getByText(/two nodes/).textContent ?? "";
  assert.match(meta, /^2 nodes · two nodes/);
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.template.rename }));
});

test("public category chips filter the fallback templates", async () => {
  renderTemplates();
  await waitFor(() => assert.equal(applyButtons().length, 3));
  const product = screen.getByRole("button", { name: nodeFlowEn.template.categoryProduct });
  fireEvent.click(product);
  await waitFor(() => assert.equal(applyButtons().length, 1));
  assert.equal(product.getAttribute("aria-pressed"), "true");
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.template.allCategories }));
  await waitFor(() => assert.equal(applyButtons().length, 3));
});

test("a failed my-templates list shows retry and recovers", async () => {
  listMode = "error";
  renderTemplates();
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.template.loadFailed)));
  listMode = "items";
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.template.retry }));
  await waitFor(() => assert.ok(screen.getByText("My product template")));
});
