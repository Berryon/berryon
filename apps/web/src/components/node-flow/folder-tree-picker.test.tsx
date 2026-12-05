import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { FolderTreePicker } = await import("./folder-tree-picker");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const folders = [
  { id: "a", name: "Products", parentId: null },
  { id: "b", name: "Shots", parentId: "a" },
  { id: "c", name: "Root two", parentId: null },
];

const changes: (string | null)[] = [];

function ControlledTree({ initial = null }: { initial?: string | null }) {
  const [value, setValue] = React.useState<string | null>(initial);
  React.useEffect(() => setValue(initial), [initial]);
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(FolderTreePicker, {
      folders,
      value,
      onChange: (folderId: string | null) => {
        changes.push(folderId);
        setValue(folderId);
      },
      unfiledLabel: "Unfiled",
    } as never),
  );
}

function renderTree(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(FolderTreePicker, {
        folders,
        value: null,
        onChange: (folderId: string | null) => changes.push(folderId),
        unfiledLabel: "Unfiled",
        ...overrides,
      } as never),
    ),
  );
}

beforeEach(() => {
  changes.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("folder tree shows root folders and hides nested children until expanded", () => {
  renderTree();
  assert.ok(screen.getByRole("button", { name: "Products" }));
  assert.ok(screen.getByRole("button", { name: "Root two" }));
  assert.equal(screen.queryByRole("button", { name: "Products / Shots" }), null);
});

test("expanding a folder reveals its nested path and collapsing hides it", () => {
  renderTree();
  fireEvent.click(screen.getByRole("button", { name: "Expand Products" }));
  assert.equal(
    screen.getByRole("button", { name: "Collapse Products" }).getAttribute("aria-expanded"),
    "true",
  );
  const child = screen.getByRole("button", { name: "Products / Shots" });
  assert.ok(child);
  fireEvent.click(screen.getByRole("button", { name: "Collapse Products" }));
  assert.equal(screen.queryByRole("button", { name: "Products / Shots" }), null);
});

test("selecting a folder reports its id and moves the pressed state", () => {
  render(React.createElement(ControlledTree, { initial: "a" }));
  const folder = screen.getByRole("button", { name: "Products" });
  assert.equal(folder.getAttribute("aria-pressed"), "true");
  fireEvent.click(screen.getByRole("button", { name: "Root two" }));
  assert.deepEqual(changes, ["c"]);
  assert.equal(
    screen.getByRole("button", { name: "Root two" }).getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    screen.getByRole("button", { name: "Products" }).getAttribute("aria-pressed"),
    "false",
  );
});

test("the unfiled row selects null and toggles the pressed state", () => {
  render(React.createElement(ControlledTree, { initial: "a" }));
  const unfiled = screen.getByRole("button", { name: "Unfiled" });
  assert.equal(unfiled.getAttribute("aria-pressed"), "false");
  fireEvent.click(unfiled);
  assert.deepEqual(changes, [null]);
  assert.equal(
    screen.getByRole("button", { name: "Unfiled" }).getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    screen.getByRole("button", { name: "Products" }).getAttribute("aria-pressed"),
    "false",
  );
});

test("disabled disables folders, expansion and the unfiled row", () => {
  renderTree({ disabled: true });
  for (const name of ["Products", "Unfiled"]) {
    assert.equal((screen.getByRole("button", { name }) as HTMLButtonElement).disabled, true, name);
  }
  assert.equal(
    (screen.getByRole("button", { name: "Expand Products" }) as HTMLButtonElement).disabled,
    true,
  );
  fireEvent.click(screen.getByRole("button", { name: "Products" }));
  fireEvent.click(screen.getByRole("button", { name: "Unfiled" }));
  assert.deepEqual(changes, []);
});

test("per-folder disabled ids block only those folders", () => {
  renderTree({ disabledFolderIds: new Set(["c"]) });
  assert.equal(
    (screen.getByRole("button", { name: "Root two" }) as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (screen.getByRole("button", { name: "Products" }) as HTMLButtonElement).disabled,
    false,
  );
});
