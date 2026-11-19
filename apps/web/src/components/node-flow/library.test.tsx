import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowLibraryAsset } from "./library-types";

const dom = installDomTestGlobals();
const requests: string[] = [];
let foldersMode: "folders" | "pending" | "error" = "folders";
let assetItems: NodeFlowLibraryAsset[] = [];

globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  requests.push(url);
  const json = (data: unknown) =>
    new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  if (url.includes("folders/initialize")) {
    if (foldersMode === "pending") return new Promise<Response>(() => {});
    if (foldersMode === "error")
      return new Response(JSON.stringify({ success: false, error: { message: "boom" } }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    return json([{ id: "f1", name: "Campaigns", parentId: null }]);
  }
  if (url.includes("assets/copy-to-canvas"))
    return json({
      id: "copy-1",
      mediaType: "image",
      r2Url: "https://media.berryon.ai/copy-1.png",
      width: 64,
      height: 64,
    });
  if (url.includes("assets/list")) return json({ items: assetItems, nextCursor: null });
  return json({});
}) as typeof fetch;

const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowLibrary } = await import("./library");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];
const asset: NodeFlowLibraryAsset = {
  id: "a1",
  title: "Sunset",
  type: "image",
  r2Url: "https://media.berryon.ai/a1.png",
  folderId: null,
  isFavorite: false,
  width: 64,
  height: 64,
  createdAt: "2026-10-01T00:00:00.000Z",
};

function renderLibrary(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowLibrary, {
          open: true,
          ownerId: "u1",
          projectId: "p1",
          disabled: false,
          onClose: () => calls.push("close"),
          onInsert: (type: string, media: Record<string, unknown>, title: string) => {
            calls.push(
              `insert:${type}:${String(media.id)}:${String(media.url)}:${String(media.width)}x${String(media.height)}:${title}`,
            );
            return true;
          },
          ...overrides,
        } as never),
      ),
    ),
  );
}

beforeEach(() => {
  requests.length = 0;
  calls.length = 0;
  foldersMode = "folders";
  assetItems = [];
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("a closed library renders nothing", () => {
  const { container } = renderLibrary({ open: false });
  assert.equal(container.querySelector(".nf-library"), null);
});

test("renders the library shell with an enabled team tab and close", () => {
  const { container } = renderLibrary();
  assert.equal(
    container.querySelector(".nf-library")?.getAttribute("aria-label"),
    nodeFlowEn.library.title,
  );
  assert.ok(screen.getAllByText(nodeFlowEn.library.title).length > 0);
  const teamTab = screen.getByRole("tab", { name: new RegExp(`^${nodeFlowEn.library.team}`) });
  assert.equal((teamTab as HTMLButtonElement).disabled, false);
  // The Team tab content is covered by library-team.test.tsx; Radix tab switching needs
  // pointer events that happy-dom does not deliver reliably.
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.back }));
  assert.deepEqual(calls, ["close"]);
});

test("shows folder loading and then the folder tree", async () => {
  foldersMode = "pending";
  const view = renderLibrary();
  await waitFor(() => assert.ok(view.container.querySelector("[role='status']")));
  cleanup();
  foldersMode = "folders";
  renderLibrary();
  await waitFor(() => assert.ok(screen.getByText("Campaigns")));
});

test("a failed folders load shows retry that recovers", async () => {
  foldersMode = "error";
  renderLibrary();
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.loadFailed)));
  foldersMode = "folders";
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.retry }));
  await waitFor(() => assert.ok(screen.getByText("Campaigns")));
});

test("search Escape preserves IME drafts, then clears the query before closing", () => {
  renderLibrary();
  const input = screen.getByRole<HTMLInputElement>("textbox", { name: nodeFlowEn.library.search });
  fireEvent.change(input, { target: { value: "草稿" } });
  for (const isComposing of [true, false]) {
    fireEvent.keyDown(input, { key: "Escape", isComposing, keyCode: 229 });
    assert.equal(input.value, "草稿");
    assert.deepEqual(calls, []);
  }
  fireEvent.keyDown(input, { key: "Escape" });
  assert.equal(input.value, "");
  assert.deepEqual(calls, []);
  fireEvent.keyDown(input, { key: "Escape" });
  assert.deepEqual(calls, ["close"]);
});

test("searching lists matching assets and inserting reports the media", async () => {
  assetItems = [asset];
  renderLibrary();
  fireEvent.change(screen.getByRole("textbox", { name: nodeFlowEn.library.search }), {
    target: { value: "sun" },
  });
  const insert = await waitFor(() =>
    screen.getByRole("button", {
      name: nodeFlowEn.library.insertAsset.replace("{{title}}", "Sunset"),
    }),
  );
  fireEvent.click(insert);
  await waitFor(() => assert.ok(requests.some((url) => url.includes("assets/copy-to-canvas"))));
  await waitFor(() =>
    assert.ok(
      calls.includes("insert:image:copy-1:https://media.berryon.ai/copy-1.png:64x64:Sunset"),
    ),
  );
});

test("the favorites view shows its empty state", async () => {
  renderLibrary();
  await waitFor(() => assert.ok(screen.getByText("Campaigns")));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.favorites }));
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.favoritesEmpty)));
});
