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
const { LibraryFolderTree } = await import("./library-folder-tree");
const { createLibraryFolderRename } = await import("./library-folder-rename");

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
  { id: "b", name: "Beta", parentId: null },
];

const calls: string[] = [];

function makeRename() {
  return createLibraryFolderRename({
    rename: async (folderId, name) => ({ id: folderId, name }),
    onRenamed: () => calls.push("renamed"),
    notify: () => {},
  });
}

function Harness({
  blocked = false,
  disabled = false,
  mutationRecovery = false,
  initialExpanded = [] as string[],
}) {
  const [expanded, setExpanded] = React.useState<string[]>(initialExpanded);
  const [rename] = React.useState(makeRename);
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(LibraryFolderTree, {
      folders,
      expanded,
      setExpanded,
      blocked,
      disabled,
      creatingParentId: null,
      createInput: React.createElement("div", null, "create input"),
      rename,
      onCreate: (parentId: string | null) => calls.push(`create:${parentId}`),
      onRename: (folder: AssetFolderLike) => calls.push(`rename:${folder.id}`),
      onMove: (folder: AssetFolderLike) => calls.push(`move:${folder.id}`),
      onAction: (action: string, folder: AssetFolderLike) => calls.push(`${action}:${folder.id}`),
      mutationRecovery,
      renderItems: (folderId: string | null) => `items:${folderId ?? "unfiled"}`,
    } as never),
  );
}

function renderTree(overrides: Record<string, unknown> = {}) {
  return render(React.createElement(Harness, overrides));
}

function expandButton(name: string) {
  return screen.getByRole("button", {
    name: nodeFlowEn.library.expandFolder.replace("{{name}}", name),
  });
}

function collapseButton(name: string) {
  return screen.getByRole("button", {
    name: nodeFlowEn.library.collapseFolder.replace("{{name}}", name),
  });
}

function actionsButton(name: string) {
  return screen.getByRole("button", {
    name: nodeFlowEn.library.folderActions.replace("{{name}}", name),
  });
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("collapsed folders hide nested folders and their items", () => {
  renderTree({ initialExpanded: [] });
  assert.ok(expandButton("Alpha"));
  assert.equal(screen.queryByText("Nested"), null);
  assert.equal(screen.queryByText("items:a"), null);
  assert.equal(screen.queryByText("items:unfiled"), null);
  fireEvent.click(expandButton("Unfiled"));
  assert.ok(screen.getByText("items:unfiled"));
});

test("expanding a folder reveals nested folders and their items", () => {
  renderTree({ initialExpanded: ["a"] });
  assert.ok(screen.getByText("Nested"));
  assert.ok(screen.getByText("items:a"));
  fireEvent.click(collapseButton("Alpha"));
  assert.equal(screen.queryByText("Nested"), null);
});

test("folder actions dispatch to the matching callbacks", () => {
  renderTree({ initialExpanded: [] });
  fireEvent.pointerDown(actionsButton("Alpha"));
  fireEvent.click(screen.getByRole("menuitem", { name: nodeFlowEn.library.newFolder }));
  fireEvent.pointerDown(actionsButton("Alpha"));
  fireEvent.click(screen.getByRole("menuitem", { name: nodeFlowEn.library.actions.move }));
  fireEvent.pointerDown(actionsButton("Alpha"));
  fireEvent.click(screen.getByRole("menuitem", { name: nodeFlowEn.library.actions.download }));
  fireEvent.pointerDown(actionsButton("Alpha"));
  fireEvent.click(screen.getByRole("menuitem", { name: nodeFlowEn.library.renameFolder }));
  assert.deepEqual(calls, ["create:a", "move:a", "download:a", "rename:a"]);
});

test("mutation recovery disables duplicate and delete actions", () => {
  renderTree({ mutationRecovery: true });
  fireEvent.pointerDown(actionsButton("Alpha"));
  const duplicate = screen.getByRole("menuitem", {
    name: nodeFlowEn.library.actions.duplicate,
  }) as HTMLElement;
  const remove = screen.getByRole("menuitem", {
    name: nodeFlowEn.library.actions.delete,
  }) as HTMLElement;
  assert.equal(duplicate.getAttribute("data-disabled"), "");
  assert.equal(remove.getAttribute("data-disabled"), "");
});

test("blocked folders disable expansion and action menus", () => {
  renderTree({ blocked: true });
  assert.equal((expandButton("Alpha") as HTMLButtonElement).disabled, true);
  assert.equal((actionsButton("Alpha") as HTMLButtonElement).disabled, true);
});
