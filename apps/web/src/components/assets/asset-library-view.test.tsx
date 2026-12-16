import assert from "node:assert/strict";
import test, { after, afterEach, type TestContext } from "node:test";
import type { ReactNode } from "react";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
// Better Auth captures fetch when the client module loads. Give the library a local owner.
const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const path = new URL(input instanceof Request ? input.url : String(input)).pathname;
  assert.ok(path.endsWith("/get-session"));
  return Response.json({
    user: { id: "library-owner" },
    session: { id: "local", userId: "library-owner" },
  });
}) as typeof fetch;
await import("@/lib/auth-client");
globalThis.fetch = originalFetch;
const { cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { DialogsProvider } = await import("@/components/common/dialogs");
const { AssetsPage } = await import("@/pages/assets");
const { AssetPickerDialog } = await import("@/pages/moodboards/detail-dialogs");
const { AssetDialog } = await import("./asset-dialog");
const { useAssetStore } = await import("@/stores/use-asset-store");

const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { assets: {}, canvas: {}, common: {} } } });

afterEach(() => {
  cleanup();
  useAssetStore.setState(useAssetStore.getInitialState());
});
after(() => dom.restore());

type Request = { cursor?: string; search?: string; type?: string };
const image = { id: "image-id", title: "Poster", type: "image" };
function renderLibrary(
  t: TestContext,
  children: ReactNode,
  list: (body: Request) => unknown = () => ({ items: [image] }),
) {
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get("x-expected-user-id"), "library-owner");
    if (url.endsWith("/assets/list")) {
      const data = list(JSON.parse(String(init.body)));
      return Response.json({ success: true, data });
    }
    assert.match(url, /\/assets\/(folders\/list|usage)$/);
    return Response.json({ success: true, data: [] });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  t.after(() => client.clear());
  return render(children, {
    wrapper: ({ children }) => (
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <DialogsProvider>{children}</DialogsProvider>
        </QueryClientProvider>
      </I18nextProvider>
    ),
  });
}

for (const mode of ["page", "dialog"]) {
  test(`${mode}: Escape dismisses only the top bulk action before clearing selection`, async (t) => {
    if (mode === "dialog") useAssetStore.getState().openDialog();
    const view = renderLibrary(t, mode === "dialog" ? <AssetDialog /> : <AssetsPage />);
    fireEvent.click(view.getByText("selection.enter"));
    assert.equal((view.getByTitle("bulk.delete") as HTMLButtonElement).disabled, true);
    const selection = await view.findByRole("checkbox");
    fireEvent.keyDown(selection, { key: "Enter", keyCode: 229 });
    fireEvent.keyDown(selection, { key: "Enter", repeat: true });
    assert.equal((selection as HTMLInputElement).checked, false);
    fireEvent.keyDown(selection, { key: "Enter" });
    assert.equal((selection as HTMLInputElement).checked, true);
    fireEvent.click(selection);
    assert.equal((selection as HTMLInputElement).checked, false);
    fireEvent.click(selection);
    for (const [action, role] of [
      ["bulk.moveToFolder", "dialog"],
      ["bulk.delete", "alertdialog"],
    ]) {
      fireEvent.click(view.getByTitle(action));
      const overlay = view.getAllByRole(role).at(-1);
      assert.ok(overlay);
      fireEvent.keyDown(overlay, { key: "Escape" });
      await waitFor(() => assert.equal(overlay.isConnected, false));
      assert.equal((view.getByRole("checkbox") as HTMLInputElement).checked, true);
    }
    fireEvent.keyDown(view.getByRole("checkbox"), { key: "Escape", keyCode: 229 });
    fireEvent.keyDown(view.getByRole("checkbox"), { key: "Escape", repeat: true });
    assert.equal((view.getByRole("checkbox") as HTMLInputElement).checked, true);
    fireEvent.keyDown(view.getByRole("checkbox"), { key: "Escape" });
    assert.ok(view.getByText("selection.enter"));
    assert.equal(useAssetStore.getState().selectedAssetIds.size, 0);
  });
}

test("returning to Assets clears the old filter along with its input", async (t) => {
  const view = renderLibrary(t, <AssetsPage />, ({ search }) => ({ items: search ? [] : [image] }));
  await view.findByText("Poster");
  fireEvent.change(view.getByPlaceholderText("dialog.search"), { target: { value: "missing" } });
  await view.findByText("empty.noMatches");
  view.rerender(null);
  view.rerender(<AssetsPage />);
  assert.equal((view.getByPlaceholderText("dialog.search") as HTMLInputElement).value, "");
  await view.findByText("Poster");
});

test("moodboard picker can page past existing images and search the server without losing selection", async (t) => {
  const requests: Request[] = [];
  let submitted: string[] = [];
  const view = renderLibrary(
    t,
    <AssetPickerDialog
      open
      existingAssetIds={new Set([image.id])}
      pending={false}
      t={(key) => key}
      onClose={() => {}}
      onSubmit={async (ids) => {
        submitted = ids;
      }}
    />,
    (body) => {
      requests.push(body);
      if (body.search) return { items: [{ ...image, id: "old", title: "Older" }] };
      if (body.cursor) return { items: [{ ...image, id: "next", title: "Second" }] };
      return { items: [image], nextCursor: "page-two" };
    },
  );
  fireEvent.click(await view.findByText("moodboards.detail.assetDialogLoadMore"));
  assert.equal(view.queryByText("Poster"), null);
  fireEvent.click(await view.findByText("Second"));
  fireEvent.change(view.getByRole("textbox"), { target: { value: " Older " } });
  fireEvent.click(await view.findByText("Older"));
  fireEvent.click(view.getByText("moodboards.detail.assetDialogAddCount"));
  assert.deepEqual(requests, [
    { type: "image" },
    { type: "image", cursor: "page-two" },
    { type: "image", search: "Older" },
  ]);
  assert.deepEqual(submitted, ["next", "old"]);
});

test("retrying a failed moodboard page keeps earlier images selected and respects the batch limit", async (t) => {
  let attempts = 0;
  const items = Array.from({ length: 50 }, (_, n) => ({
    ...image,
    id: String(n),
    title: `Item ${n}`,
  }));
  const view = renderLibrary(
    t,
    <AssetPickerDialog
      open
      existingAssetIds={new Set()}
      pending={false}
      t={(key) => key}
      onClose={() => {}}
      onSubmit={async () => {}}
    />,
    ({ cursor }) => {
      if (!cursor) return { items, nextCursor: "more" };
      if (++attempts === 1) throw new Error("temporary failure");
      return { items: [image] };
    },
  );
  await view.findByText("Item 0");
  const cards =
    view.container.ownerDocument.querySelectorAll<HTMLButtonElement>("button[aria-pressed]");
  assert.equal(cards.length, 50);
  for (const card of cards) fireEvent.click(card);
  fireEvent.click(view.getByText("moodboards.detail.assetDialogLoadMore"));
  fireEvent.click(await view.findByText("common:actions.retry"));
  const poster = (await view.findByText("Poster")).closest("button");
  assert.equal(poster?.disabled, true);
  assert.equal(cards[0].getAttribute("aria-pressed"), "true");
  fireEvent.click(cards[0]);
  assert.equal(poster?.disabled, false);
});
