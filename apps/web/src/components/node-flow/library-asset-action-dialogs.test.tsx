import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { AssetFolderLike } from "@/lib/asset-folder-tree";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowLibraryAssetActionDialogs } = await import("./library-asset-action-dialogs");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const folders: AssetFolderLike[] = [{ id: "a", name: "Alpha", parentId: null }];
const asset = {
  id: "asset-1",
  title: "Sunset still",
  type: "image",
  url: "https://media.berryon.art/one.png",
  createdAt: "2026-10-01T00:00:00.000Z",
};
const submits: unknown[] = [];
const cancels: number[] = [];

function fakeActions(state: Record<string, unknown> | null) {
  return {
    state,
    begin: () => true,
    submit: async (input?: unknown) => {
      submits.push(input);
    },
    cancel: () => cancels.push(1),
  };
}

function renderDialogs(state: Record<string, unknown> | null) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowLibraryAssetActionDialogs, {
        actions: fakeActions(state),
        folders,
        foldersLoading: false,
        foldersFailed: false,
        onRetryFolders: () => {},
        onCreateFolder: async (name: string) => ({ id: "new", name }),
      } as never),
    ),
  );
}

function state(action: string, overrides: Record<string, unknown> = {}) {
  return { id: "s1", action, asset, pending: false, message: null, uncertain: false, ...overrides };
}

beforeEach(() => {
  submits.length = 0;
  cancels.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("no action state renders nothing", () => {
  const { container } = renderDialogs(null);
  assert.equal(container.textContent, "");
});

test("rename shows its message and can be cancelled", () => {
  renderDialogs(state("rename", { message: "library.loadFailed" }));
  assert.ok(screen.getByRole("alert"));
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.library.cancel }) as HTMLButtonElement).disabled,
    false,
  );
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.cancel }));
  assert.deepEqual(cancels, [1]);
});

test("a pending rename disables cancel", () => {
  renderDialogs(state("rename", { pending: true }));
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.library.cancel }) as HTMLButtonElement).disabled,
    true,
  );
});

test("move opens the folder dialog and submits the chosen folder", () => {
  renderDialogs(state("move"));
  assert.ok(screen.getByText(nodeFlowEn.library.chooseMoveFolder));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.unfiled }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.confirm }));
  assert.deepEqual(submits, [{ folderId: null }]);
});

test("duplicate opens the copy folder dialog", () => {
  renderDialogs(state("duplicate"));
  assert.ok(screen.getByText(nodeFlowEn.library.chooseCopyFolder));
});

test("delete asks for confirmation and submits", () => {
  renderDialogs(state("delete"));
  assert.ok(screen.getByText(nodeFlowEn.library.actions.deleteTitle));
  // Assert the interpolated description separately so the title match cannot satisfy both.
  assert.ok(
    screen.getByText(
      nodeFlowEn.library.actions.deleteDescription.replace("{{title}}", "Sunset still"),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.actions.delete }));
  assert.deepEqual(submits, [undefined]);
});

test("a pending delete shows the pending label and disables actions", () => {
  renderDialogs(state("delete", { pending: true }));
  assert.ok(screen.getByText(nodeFlowEn.library.actions.pending));
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.library.actions.pending }) as HTMLButtonElement)
      .disabled,
    true,
  );
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.library.cancel }) as HTMLButtonElement).disabled,
    true,
  );
});

test("download with a message offers retry and cancel", () => {
  renderDialogs(state("download", { message: "library.loadFailed" }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.retry }));
  assert.deepEqual(submits, [undefined]);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.cancel }));
  assert.deepEqual(cancels, [1]);
});

test("download without a message renders nothing", () => {
  const { container } = renderDialogs(state("download"));
  assert.equal(container.textContent, "");
});
