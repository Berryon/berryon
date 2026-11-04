import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowLibraryAsset } from "./library-types";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { LibraryItems } = await import("./library-items");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const originalFetch = globalThis.fetch;
const asset = (
  id: string,
  title: string,
  extra: Partial<NodeFlowLibraryAsset> = {},
): NodeFlowLibraryAsset => ({
  id,
  title,
  type: "image",
  r2Url: `https://media.berryon.art/${id}.png`,
  folderId: null,
  isFavorite: false,
  width: 64,
  height: 64,
  createdAt: "2026-10-01T00:00:00.000Z",
  ...extra,
});

const calls: string[] = [];
const requests: Record<string, unknown>[] = [];
let pages: unknown[][] = [[]];
let fail = false;

function stubFetch() {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("/assets/list")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      requests.push(body);
      if (fail) {
        return new Response(JSON.stringify({ success: false, error: { message: "boom" } }), {
          status: 500,
          headers: { "content-type": "application/json" },
        });
      }
      const pageIndex = body.cursor ? 1 : 0;
      const items = pages[pageIndex] ?? [];
      return new Response(
        JSON.stringify({
          success: true,
          data: { items, nextCursor: pages[pageIndex + 1] ? `c${pageIndex + 1}` : null },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ success: true, data: {} }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

function fakeFavorites(overrides: Record<string, unknown> = {}) {
  return {
    pendingIds: [],
    failed: null,
    toggle: async (target: NodeFlowLibraryAsset) => {
      calls.push(`favorite:${target.id}`);
      return true;
    },
    retry: async () => true,
    ...overrides,
  };
}

function renderItems(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(LibraryItems, {
          ownerId: "dev-user-00000000-0000-0000-0000-000000000000",
          scopeKey: "scope-1",
          folderId: null,
          search: "",
          favoriteOnly: false,
          disabled: false,
          pendingId: null,
          favorites: fakeFavorites(),
          onInsert: (target: NodeFlowLibraryAsset) => calls.push(`insert:${target.id}`),
          actions: { state: null, begin: () => true, submit: async () => {}, cancel: () => {} },
          ...overrides,
        } as never),
      ),
    ),
  );
}

beforeEach(() => {
  calls.length = 0;
  requests.length = 0;
  pages = [[]];
  fail = false;
  stubFetch();
  cleanup();
});
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
after(() => dom.restore());

test("shows the loading status while the first page is pending", async () => {
  pages = [[]];
  const view = renderItems();
  // A pending query renders the loading paragraph before the empty state.
  assert.ok(view.container.querySelector("[role='status']"));
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.empty)));
});

test("shows the empty state for an empty library", async () => {
  renderItems();
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.empty)));
  assert.deepEqual(requests[0]?.folderId, null);
  assert.equal(requests[0]?.limit, 50);
});

test("shows the no-results state after the search debounce", async () => {
  renderItems({ search: "nope", folderId: undefined });
  // The query is disabled until the 300ms search debounce settles, so no request yet.
  assert.equal(requests.length, 0);
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.noResults)), { timeout: 2000 });
  assert.equal(requests.length, 1);
  assert.equal(requests[0]?.search, "nope");
});

test("shows the favorites-empty state", async () => {
  renderItems({ favoriteOnly: true, folderId: undefined });
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.favoritesEmpty)));
});

test("renders asset rows and inserts on click", async () => {
  pages = [[asset("a1", "Sunset"), asset("a2", "Lake")]];
  renderItems();
  const insertSunset = nodeFlowEn.library.insertAsset.replace("{{title}}", "Sunset");
  await waitFor(() => assert.ok(screen.getByRole("button", { name: insertSunset })));
  fireEvent.click(screen.getByRole("button", { name: insertSunset }));
  assert.deepEqual(calls, ["insert:a1"]);
});

test("favorite buttons toggle and show pending state", async () => {
  pages = [[asset("a1", "Sunset")]];
  const view = renderItems();
  const favorite = await waitFor(() =>
    screen.getByRole("button", { name: `${nodeFlowEn.library.favoriteAdd} Sunset` }),
  );
  fireEvent.click(favorite);
  assert.deepEqual(calls, ["favorite:a1"]);
  cleanup();
  pages = [[asset("a1", "Sunset")]];
  const pending = renderItems({ favorites: fakeFavorites({ pendingIds: ["a1"] }) });
  await waitFor(() =>
    assert.equal(
      (pending.container.querySelector(".nf-library-favorite") as HTMLButtonElement).disabled,
      true,
    ),
  );
  // A pending favorite cannot be toggled again.
  fireEvent.click(pending.container.querySelector(".nf-library-favorite") as HTMLButtonElement);
  assert.deepEqual(calls, ["favorite:a1"]);
  assert.ok(view);
});

test("loads the next page when Load more is clicked", async () => {
  pages = [[asset("a1", "Sunset")], [asset("a2", "Lake")]];
  renderItems();
  const more = await waitFor(() =>
    screen.getByRole("button", { name: nodeFlowEn.library.loadMore }),
  );
  fireEvent.click(more);
  await waitFor(() =>
    assert.ok(
      screen.getByRole("button", {
        name: nodeFlowEn.library.insertAsset.replace("{{title}}", "Lake"),
      }),
    ),
  );
  assert.equal(requests.length, 2);
  assert.equal(requests[1]?.cursor, "c1");
});

test("a failed page shows the error state and retries", async () => {
  fail = true;
  renderItems();
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.loadFailed)));
  fail = false;
  const before = requests.length;
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.retry }));
  await waitFor(() => assert.ok(requests.length > before));
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.empty)));
});
