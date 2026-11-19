import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { StoryboardRow } from "@/lib/shapes/storyboard-table/storyboard-table-types";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { createShapeId, EditorProvider, PageRecordType, ZERO_INDEX_KEY } = await import("tldraw");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const i18n = createInstance();
await i18n.init({ lng: "cimode" });
const { ScriptShapeComponent } = await import("./script-shape-component");
const { StoryboardTableComponent } = await import("./storyboard-table/storyboard-table-component");

afterEach(cleanup);
after(() => dom.restore());

function renderShape(type: "script" | "storyboard-table", readOnly = false) {
  const updates: { props: { title?: string; rows?: StoryboardRow[] } }[] = [];
  const editor = {
    getIsReadonly: () => readOnly,
    getSelectedShapeIds: () => [],
    updateShape: (update: (typeof updates)[number]) => updates.push(update),
  } as unknown as Editor;
  const row = {
    name: "First",
    timeRange: "",
    shotType: "",
    cameraWork: "",
    soundEffect: "",
    dialogue: "",
    scene: "",
  };
  const shape = {
    typeName: "shape" as const,
    id: createShapeId("test"),
    parentId: PageRecordType.createId("test"),
    index: ZERO_INDEX_KEY,
    x: 0,
    y: 0,
    rotation: 0,
    opacity: 1,
    isLocked: false,
    meta: {},
    props: {
      title: "Draft",
      w: 640,
      h: 400,
      content: "",
      characters: [],
      refImageIds: [],
      rows: [
        { ...row, id: "a" },
        { ...row, id: "b" },
      ],
    },
  };
  render(
    <I18nextProvider i18n={i18n}>
      <EditorProvider editor={editor}>
        {type === "script" ? (
          <ScriptShapeComponent shape={{ ...shape, type }} />
        ) : (
          <StoryboardTableComponent shape={{ ...shape, type }} />
        )}
      </EditorProvider>
    </I18nextProvider>,
  );
  return updates;
}

function imeConfirm(input: HTMLElement) {
  for (const isComposing of [true, false]) {
    fireEvent.keyDown(input, { key: "Enter", isComposing, keyCode: 229 });
    assert.equal(document.activeElement, input);
  }
}

test("script title supports keyboard and double-click editing, preserving IME and focus", () => {
  const updates = renderShape("script");
  const title = screen.getByRole("button", { name: "Draft" });
  fireEvent.click(title, { detail: 1 });
  assert.ok(title.isConnected);
  fireEvent.keyDown(title, { key: "Enter" });
  const input = screen.getByRole("textbox", { name: "shapeMenu.renameDialog.title" });
  fireEvent.change(input, { target: { value: "草稿" } });
  imeConfirm(input);
  assert.equal(updates.length, 0);
  fireEvent.keyDown(input, { key: "Enter" });
  assert.equal(updates[0]?.props.title, "草稿");
  const restored = screen.getByRole("button", { name: "Draft" });
  assert.equal(document.activeElement, restored);
  fireEvent.doubleClick(restored);
  const next = screen.getByRole("textbox", { name: "shapeMenu.renameDialog.title" });
  fireEvent.change(next, { target: { value: "discard" } });
  fireEvent.keyDown(next, { key: "Escape" });
  assert.equal(updates.length, 1);
});

test("storyboard roves one tab stop, edits with keyboard and preserves native editor keys", () => {
  const updates = renderShape("storyboard-table");
  const cells = screen.getAllByRole("gridcell");
  assert.equal(cells.filter((cell) => cell.tabIndex === 0).length, 1);
  act(() => cells[0].focus());
  assert.equal(fireEvent.keyDown(cells[0], { key: "ArrowLeft" }), true);
  fireEvent.keyDown(cells[0], { key: "ArrowDown" });
  assert.equal(document.activeElement, cells[7]);
  fireEvent.keyDown(cells[7], { key: "ArrowRight" });
  assert.equal(document.activeElement, cells[8]);
  assert.deepEqual(
    cells.filter((cell) => cell.tabIndex === 0),
    [cells[8]],
  );
  fireEvent.keyDown(cells[8], { key: "Enter" });
  const input = screen.getByRole("textbox", { name: "storyboardTable.columns.timeRange" });
  fireEvent.change(input, { target: { value: "字幕" } });
  imeConfirm(input);
  assert.equal(updates.length, 0);
  fireEvent.keyDown(input, { key: "Enter" });
  assert.equal(updates[0]?.props.rows?.[1]?.timeRange, "字幕");
  assert.equal(document.activeElement, cells[8]);

  fireEvent.doubleClick(cells[3]);
  const multiline = screen.getByRole("textbox", { name: "storyboardTable.columns.cameraWork" });
  assert.equal(fireEvent.keyDown(multiline, { key: "Enter", shiftKey: true }), true);
  fireEvent.change(multiline, { target: { value: "discard" } });
  fireEvent.keyDown(multiline, { key: "Escape" });
  assert.equal(document.activeElement, cells[3]);
  assert.equal(updates.length, 1);
  fireEvent.keyDown(cells[2], { key: "F2" });
  const select = screen.getByRole("combobox");
  fireEvent.change(select, { target: { value: "wide" } });
  assert.equal(updates[1]?.props.rows?.[0]?.shotType, "wide");
  assert.equal(document.activeElement, cells[2]);
});

test("read-only shapes expose no keyboard or double-click edit entry", () => {
  renderShape("script", true);
  const title = screen.getByRole("button", { name: "Draft" });
  assert.equal((title as HTMLButtonElement).disabled, true);
  fireEvent.doubleClick(title);
  assert.ok(title.isConnected);
  cleanup();
  renderShape("storyboard-table", true);
  const cells = screen.getAllByRole("gridcell");
  assert.equal(
    cells.some((cell) => cell.tabIndex === 0),
    false,
  );
  fireEvent.doubleClick(cells[0]);
  fireEvent.keyDown(cells[0], { key: "Enter" });
  assert.equal(screen.queryByRole("textbox"), null);
});
