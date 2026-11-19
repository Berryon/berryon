import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { AssetLibraryItem } from "./types";

const dom = installDomTestGlobals();
const { render, fireEvent, screen, act, cleanup, waitFor, within } = await import(
  "@testing-library/react"
);
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { DialogsProvider } = await import("@/components/common/dialogs");
const { AssetCard } = await import("./asset-card");
const { AssetPreviewModal } = await import("./asset-preview-modal");
const { i18n, i18nReady } = await import("@/i18n");
const { toast } = await import("sonner");

await i18nReady;
await i18n.changeLanguage("en");
await i18n.loadNamespaces(["assets", "common"]);
const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
client.setQueryData(["asset-folders"], []);
afterEach(cleanup);
after(() => {
  client.clear();
  dom.restore();
});

function renderPreview(asset: AssetLibraryItem) {
  let added = 0;
  let closed = 0;
  render(
    <QueryClientProvider client={client}>
      <DialogsProvider>
        <AssetPreviewModal
          asset={asset}
          onAddAssetToCanvas={async () => {
            added++;
          }}
          onClose={() => {
            closed++;
          }}
        />
      </DialogsProvider>
    </QueryClientProvider>,
  );
  return {
    dialog: screen.getByRole("dialog", { name: "Asset preview" }),
    added: () => added,
    closed: () => closed,
  };
}

const file = { id: "image-1", type: "image", title: "Reference", r2Url: "/test.webp" };
const prompt = { id: "prompt-1", type: "prompt", title: "Draft", content: "Some prompt" };

test("only plain Enter on the focused preview adds a file, exactly once", async () => {
  const preview = renderPreview(file);
  const close = screen.getByRole("button", { name: "Close" });
  fireEvent.keyDown(close, { key: "Enter" });
  fireEvent.keyDown(preview.dialog, { key: "Enter", isComposing: true });
  fireEvent.keyDown(preview.dialog, { key: "Enter", keyCode: 229 });
  fireEvent.keyDown(preview.dialog, { key: "Enter", repeat: true });
  assert.equal(preview.added(), 0);

  await act(async () => {
    fireEvent.keyDown(preview.dialog, { key: "Enter" });
  });
  assert.equal(preview.added(), 1);
  assert.equal(preview.closed(), 1);
});

test("Enter and Escape inside Rename leave the parent preview alone", async () => {
  const preview = renderPreview(file);
  fireEvent.keyDown(screen.getByRole("button", { name: "More" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Rename" }));
  const input = await screen.findByRole<HTMLInputElement>("textbox");
  fireEvent.change(input, { target: { value: "素材草稿" } });
  for (const ime of [{ isComposing: true }, { isComposing: false, keyCode: 229 }]) {
    fireEvent.keyDown(input, { key: "Escape", ...ime });
    assert.ok(input.isConnected, "canceling an IME candidate must keep Rename open");
    assert.equal(input.value, "素材草稿");
  }
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.keyDown(input, { key: "Escape" });
  assert.equal(preview.added(), 0);
  assert.equal(preview.closed(), 0);
  assert.equal(screen.queryByRole("textbox"), null);
  fireEvent.keyDown(preview.dialog, { key: "Escape" });
  assert.equal(preview.closed(), 1);
});

test("closing Rename and Preview restores each original trigger", async () => {
  render(
    <QueryClientProvider client={client}>
      <DialogsProvider>
        <AssetCard asset={prompt} />
      </DialogsProvider>
    </QueryClientProvider>,
  );
  const opener = screen.getByRole("button", { name: "Preview" });
  opener.focus();
  fireEvent.click(opener);
  const preview = await screen.findByRole("dialog", { name: "Asset preview" });
  const more = within(preview).getByRole("button", { name: "More" });
  more.focus();
  fireEvent.keyDown(more, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Rename" }));
  const input = await screen.findByRole("textbox");
  await waitFor(() => assert.ok(document.activeElement === input));
  fireEvent.keyDown(input, { key: "Escape" });
  await waitFor(() => assert.ok(document.activeElement === more, "focus must return to More"));
  fireEvent.keyDown(more, { key: "Escape" });
  await waitFor(() => assert.ok(document.activeElement === opener, "focus must return to Preview"));
});

test("copy shortcut preserves a selection and copies the full unselected prompt", async (t) => {
  const preview = renderPreview(prompt);
  const write = t.mock.method(navigator.clipboard, "writeText", async () => {});
  const success = t.mock.method(toast, "success", () => "success");
  const selection = window.getSelection();
  assert.ok(selection);
  const range = document.createRange();
  range.selectNodeContents(screen.getByText("Some prompt"));
  selection.addRange(range);
  const key = { key: "c", metaKey: true };
  assert.equal(fireEvent.keyDown(preview.dialog, key), true);
  assert.equal(write.mock.callCount(), 0);
  selection.removeAllRanges();

  await act(async () => {
    fireEvent.keyDown(preview.dialog, key);
  });
  assert.deepEqual(write.mock.calls[0]?.arguments, [prompt.content]);
  assert.equal(success.mock.callCount(), 1);
});

for (const fallback of ["succeeds", "returns false", "throws"] as const) {
  test(`copy fallback that ${fallback} reports the actual result and removes its field`, async (t) => {
    renderPreview(prompt);
    t.mock.method(navigator.clipboard, "writeText", async () => {
      throw new Error("Denied");
    });
    const success = t.mock.method(toast, "success", () => "success");
    const failure = t.mock.method(toast, "error", () => "failure");
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value(command: string) {
        assert.equal(command, "copy");
        assert.equal(document.querySelector("textarea")?.value, prompt.content);
        if (fallback === "throws") throw new Error("Unavailable");
        return fallback === "succeeds";
      },
    });
    t.after(() => {
      Reflect.deleteProperty(document, "execCommand");
    });
    const button = screen.getByRole("button", { name: "Copy prompt" });
    button.focus();
    await act(async () => {
      fireEvent.click(button);
    });
    assert.equal(success.mock.callCount(), fallback === "succeeds" ? 1 : 0);
    assert.equal(failure.mock.callCount(), fallback === "succeeds" ? 0 : 1);
    assert.equal(document.querySelector("textarea"), null);
    assert.equal(document.activeElement, button);
  });
}
