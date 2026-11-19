import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { AssetFolderLike } from "@/lib/asset-folder-tree";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowLibraryUploadFolderDialog } = await import("./library-upload-folder-dialog");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const folders: AssetFolderLike[] = [
  { id: "a", name: "Alpha", parentId: null },
  { id: "a1", name: "Nested", parentId: "a" },
];
const calls: string[] = [];
const created: string[] = [];

function renderDialog(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowLibraryUploadFolderDialog, {
        folders,
        disabled: false,
        loading: false,
        failed: false,
        onRetry: () => calls.push("retry"),
        onCancel: () => calls.push("cancel"),
        onConfirm: (folderId: string | null) => calls.push(`confirm:${folderId ?? "unfiled"}`),
        onCreateFolder: async (name: string) => {
          created.push(name);
          return { id: "new", name };
        },
        ...overrides,
      } as never),
    ),
  );
}

function confirmButton() {
  return screen.getByRole("button", { name: nodeFlowEn.library.confirm });
}

beforeEach(() => {
  calls.length = 0;
  created.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("the dialog renders its title, disabled team tab and disabled confirm", () => {
  renderDialog();
  assert.ok(screen.getByText(nodeFlowEn.library.chooseUploadFolder));
  assert.ok(screen.getByRole("tab", { name: nodeFlowEn.library.personal }));
  assert.equal((screen.getByRole("tab", { name: /^Team/ }) as HTMLButtonElement).disabled, true);
  assert.equal((confirmButton() as HTMLButtonElement).disabled, true);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.cancel }));
  assert.deepEqual(calls, ["cancel"]);
});

test("choosing unfiled enables confirm and reports null", () => {
  renderDialog();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.unfiled }));
  assert.equal((confirmButton() as HTMLButtonElement).disabled, false);
  fireEvent.click(confirmButton());
  assert.deepEqual(calls, ["confirm:unfiled"]);
});

test("choosing a folder enables confirm and reports its id", () => {
  renderDialog();
  fireEvent.click(screen.getByRole("button", { name: "Alpha" }));
  fireEvent.click(confirmButton());
  assert.deepEqual(calls, ["confirm:a"]);
});

test("failed loading shows an alert with retry and keeps confirm disabled", () => {
  renderDialog({ failed: true });
  assert.ok(screen.getByText(nodeFlowEn.library.loadFailed));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.retry }));
  assert.deepEqual(calls, ["retry"]);
  assert.equal((confirmButton() as HTMLButtonElement).disabled, true);
});

test("the loading state shows a status and disables confirm", () => {
  renderDialog({ loading: true });
  assert.equal(screen.getByRole("status").textContent, nodeFlowEn.library.loading);
  assert.equal((confirmButton() as HTMLButtonElement).disabled, true);
});

test("creating a folder submits the trimmed name", async () => {
  renderDialog();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.newFolder }));
  const input = screen.getByRole("textbox", { name: nodeFlowEn.library.folderName });
  fireEvent.change(input, { target: { value: "  New folder  " } });
  for (const isComposing of [true, false]) {
    fireEvent.keyDown(input, { key: "Enter", isComposing, keyCode: 229 });
    assert.deepEqual(created, []);
    assert.ok(input.isConnected);
  }
  await act(async () => {
    fireEvent.keyDown(input, { key: "Enter" });
    await Promise.resolve();
  });
  await waitFor(() => assert.deepEqual(created, ["New folder"]));
  assert.equal(screen.queryByRole("textbox", { name: nodeFlowEn.library.folderName }), null);
});

test("IME Escape keeps the folder draft; ordinary Escape cancels the draft before the dialog", async () => {
  renderDialog();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.newFolder }));
  const input = screen.getByRole<HTMLInputElement>("textbox", {
    name: nodeFlowEn.library.folderName,
  });
  fireEvent.change(input, { target: { value: "草稿" } });
  for (const isComposing of [true, false]) {
    fireEvent.keyDown(input, { key: "Escape", isComposing, keyCode: 229 });
    assert.equal(input.value, "草稿");
    assert.ok(input.isConnected);
    assert.deepEqual(calls, []);
  }
  fireEvent.keyDown(input, { key: "Escape" });
  assert.ok(!input.isConnected);
  assert.deepEqual(calls, []);
  const trigger = screen.getByRole("button", { name: nodeFlowEn.library.newFolder });
  await waitFor(() => assert.ok(document.activeElement === trigger));
  fireEvent.keyDown(trigger, { key: "Escape" });
  assert.deepEqual(calls, ["cancel"]);
});

test("a fixed folder confirms immediately and disables selection", () => {
  renderDialog({ fixedFolderId: "a" });
  assert.equal((confirmButton() as HTMLButtonElement).disabled, false);
  // fixedFolderId disables the picker, so the fixed destination cannot be overridden.
  assert.equal((screen.getByRole("button", { name: "Alpha" }) as HTMLButtonElement).disabled, true);
  fireEvent.click(confirmButton());
  assert.deepEqual(calls, ["confirm:a"]);
});

test("a failed folder creation keeps the input and shows an alert", async () => {
  renderDialog({ onCreateFolder: async () => null });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.newFolder }));
  const input = screen.getByRole("textbox", { name: nodeFlowEn.library.folderName });
  fireEvent.change(input, { target: { value: "Nope" } });
  await act(async () => {
    fireEvent.keyDown(input, { key: "Enter" });
    await Promise.resolve();
  });
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.createFailed)));
  assert.ok(screen.getByRole("textbox", { name: nodeFlowEn.library.folderName }));
});
