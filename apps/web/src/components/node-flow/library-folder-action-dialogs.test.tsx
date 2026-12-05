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
const { LibraryFolderActionDialogs, LibraryFolderRecovery } = await import(
  "./library-folder-action-dialogs"
);

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const folders: AssetFolderLike[] = [
  { id: "a", name: "Alpha", parentId: null },
  { id: "b", name: "Beta", parentId: null },
];
const moves: unknown[] = [];
const cancels: number[] = [];

function fakeActions(
  state: Record<string, unknown> | null,
  receipt: Record<string, unknown> | null = null,
) {
  return {
    state,
    receipt,
    begin: () => true,
    submit: async (...args: unknown[]) => {
      moves.push(args);
    },
    cancel: () => cancels.push(1),
    resume: () => {},
  };
}

function wrap(children: React.ReactNode) {
  return React.createElement(I18nextProvider, { i18n }, children);
}

function renderDialogs(
  state: Record<string, unknown> | null,
  receipt: Record<string, unknown> | null = null,
  overrides: Record<string, unknown> = {},
) {
  return render(
    wrap(
      React.createElement(LibraryFolderActionDialogs, {
        actions: fakeActions(state, receipt),
        folders,
        loading: false,
        failed: false,
        disabled: false,
        onRetryFolders: () => {},
        onCreateFolder: async (name: string) => ({ id: "new", name, parentId: null }),
        ...overrides,
      } as never),
    ),
  );
}

const folderA = { id: "a", name: "Alpha", parentId: null };
function state(action: string, overrides: Record<string, unknown> = {}) {
  return {
    id: "s1",
    action,
    folder: folderA,
    pending: false,
    uncertain: false,
    message: null,
    ...overrides,
  };
}

beforeEach(() => {
  moves.length = 0;
  cancels.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("no folder action renders nothing", () => {
  const { container } = renderDialogs(null);
  assert.equal(container.textContent, "");
});

test("a copied-result-deleted message shows a status with cancel", () => {
  renderDialogs(state("copy", { message: "library.folderOperations.copyResultDeleted" }));
  assert.ok(screen.getByText(nodeFlowEn.library.folderOperations.copyResultDeleted));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.cancel }));
  assert.deepEqual(cancels, [1]);
});

test("copy with a receipt fixes the destination and submits it", () => {
  renderDialogs(state("copy"), { action: "copy", parentId: "a", folder: folderA });
  assert.ok(screen.getByText(nodeFlowEn.library.chooseCopyFolder));
  // fixed folder keeps the picker disabled while confirm submits the receipt parent.
  assert.equal((screen.getByRole("button", { name: "Alpha" }) as HTMLButtonElement).disabled, true);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.confirm }));
  assert.deepEqual(moves, [["a", folders]]);
});

test("copy without a receipt requires choosing a destination", () => {
  renderDialogs(state("copy"));
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.library.confirm }) as HTMLButtonElement)
      .disabled,
    true,
  );
  fireEvent.click(screen.getByRole("button", { name: "Beta" }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.confirm }));
  assert.deepEqual(moves, [["b", folders]]);
});

test("delete asks for confirmation with the folder name and submits", () => {
  renderDialogs(state("delete"));
  assert.ok(screen.getByText(nodeFlowEn.library.folderOperations.deleteTitle));
  assert.ok(
    screen.getByText(
      nodeFlowEn.library.folderOperations.deleteDescription.replace("{{name}}", "Alpha"),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.actions.delete }));
  assert.deepEqual(moves, [[]]);
});

test("a disabled delete keeps both actions disabled", () => {
  renderDialogs(state("delete"), null, { disabled: true });
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.library.actions.delete }) as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("a pending download status hides retry until it settles", () => {
  const view = renderDialogs(state("download", { pending: true }));
  assert.ok(screen.getByText(nodeFlowEn.library.folderOperations.downloading));
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.library.retry }), null);
  assert.ok(screen.getByRole("status"));
  // Settling the pending state reveals retry and drops the progress line.
  view.rerender(
    wrap(
      React.createElement(LibraryFolderActionDialogs, {
        actions: fakeActions(state("download", { message: "library.folderOperations.empty" })),
        folders,
        loading: false,
        failed: false,
        disabled: false,
        onRetryFolders: () => {},
        onCreateFolder: async (name: string) => ({ id: "new", name, parentId: null }),
      } as never),
    ),
  );
  assert.equal(screen.queryByText(nodeFlowEn.library.folderOperations.downloading), null);
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.library.retry }));
});

test("a finished download status offers retry and cancel", () => {
  renderDialogs(state("download", { message: "library.folderOperations.empty" }));
  assert.equal(screen.getByRole("status").textContent, nodeFlowEn.library.folderOperations.empty);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.retry }));
  assert.deepEqual(moves, [[]]);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.cancel }));
  assert.deepEqual(cancels, [1]);
});

test("the recovery banner resumes a saved receipt only when idle", () => {
  const { container, rerender } = render(
    wrap(
      React.createElement(LibraryFolderRecovery, {
        actions: fakeActions(null, { action: "copy", parentId: "a", folder: folderA }),
        disabled: false,
        onResume: () => moves.push(["resume"]),
      } as never),
    ),
  );
  assert.ok(screen.getByText(nodeFlowEn.library.folderOperations.recoveryAvailable));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.folderOperations.resume }));
  assert.deepEqual(moves, [["resume"]]);
  rerender(
    wrap(
      React.createElement(LibraryFolderRecovery, {
        actions: fakeActions(null, { action: "copy", parentId: "a", folder: folderA }),
        disabled: true,
        onResume: () => {},
      } as never),
    ),
  );
  assert.equal(
    (
      screen.getByRole("button", {
        name: nodeFlowEn.library.folderOperations.resume,
      }) as HTMLButtonElement
    ).disabled,
    true,
  );
  rerender(
    wrap(
      React.createElement(LibraryFolderRecovery, {
        actions: fakeActions(state("copy"), { action: "copy", parentId: "a", folder: folderA }),
        disabled: false,
        onResume: () => {},
      } as never),
    ),
  );
  assert.equal(container.textContent, "");
});
