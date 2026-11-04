import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { Subject } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const requests: string[] = [];
let listMode: "items" | "empty" | "pending" | "error" = "empty";
const hero: Subject = {
  id: "sub1",
  name: "Hero",
  description: "hero desc",
  refs: [{ mediaId: "m1", url: "https://media.berryon.art/hero.png", mediaType: "image" }],
} as never;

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
  if (url.includes("subjects/list")) {
    if (listMode === "pending") return new Promise<Response>(() => {});
    if (listMode === "error")
      return new Response(JSON.stringify({ success: false, error: { message: "boom" } }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    return new Response(
      JSON.stringify({ success: true, data: { items: listMode === "items" ? [hero] : [] } }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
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
const { NodeFlowSubjectsDialog } = await import("./subjects");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

function renderSubjects(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowSubjectsDialog, {
          open: true,
          onOpenChange: () => {},
          canvasRefs: [],
          createIntent: null,
          ...overrides,
        } as never),
      ),
    ),
  );
}

beforeEach(() => {
  requests.length = 0;
  listMode = "empty";
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("a closed subjects dialog renders no dialog", () => {
  renderSubjects({ open: false });
  assert.equal(screen.queryByRole("dialog"), null);
});

test("shows the loading line while the subjects list is pending", async () => {
  listMode = "pending";
  renderSubjects();
  await waitFor(() => assert.ok(screen.getAllByText(nodeFlowEn.library.loading).length > 0));
});

test("shows the empty subject state", async () => {
  renderSubjects();
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.subject.empty)));
  assert.ok(requests.some((url) => url.includes("subjects/list")));
});

test("renders subject rows with refs count and description", async () => {
  listMode = "items";
  renderSubjects();
  await waitFor(() => assert.ok(screen.getByText("Hero")));
  const rowText = screen.getByText(/hero desc/).textContent ?? "";
  assert.match(rowText, /1 references/);
  assert.match(rowText, /hero desc/);
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.subject.edit }));
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.subject.delete }));
});

test("search filters the subject rows", async () => {
  listMode = "items";
  renderSubjects();
  await waitFor(() => assert.ok(screen.getByText("Hero")));
  fireEvent.change(screen.getByRole("textbox", { name: nodeFlowEn.subject.searchPlaceholder }), {
    target: { value: "zzz" },
  });
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.noResults)));
});

test("a create intent prefills the subject form", async () => {
  renderSubjects({ createIntent: { name: "New Hero", nonce: 1 } });
  const name = (await waitFor(() =>
    screen.getByRole("textbox", { name: nodeFlowEn.subject.name }),
  )) as HTMLInputElement;
  assert.equal(name.value, "New Hero");
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.subject.save }) as HTMLButtonElement).disabled,
    false,
  );
});

test("a failed subjects list shows retry and recovers", async () => {
  listMode = "error";
  renderSubjects();
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.loadFailed)));
  listMode = "items";
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.retry }));
  await waitFor(() => assert.ok(screen.getByText("Hero")));
});
