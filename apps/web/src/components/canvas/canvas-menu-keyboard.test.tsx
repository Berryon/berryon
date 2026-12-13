import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { useKeyboardShortcuts } = await import("@/hooks/use-keyboard-shortcuts");
const { DialogsProvider, useConfirm } = await import("../common/dialogs");
const { ModelSelect } = await import("./model-select");
const { ToolbarDropdownButton } = await import("./toolbar-dropdown-button");
const { IMAGE_MODELS, VIDEO_MODELS } = await import("@/stores/ai-store-constants");
const { Popover, PopoverContent, PopoverTrigger } = await import("../ui/popover");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { canvas: {}, common: {} } } });
afterEach(cleanup);
after(() => dom.restore());

function noop() {}
function mount(children: React.ReactNode) {
  const calls: string[] = [];
  const editor = {
    getEditingShapeId: () => null,
    menus: { hasAnyOpenMenus: () => false },
    getSelectedShapes: () => [{ id: "shape:test" }],
    deleteShapes: () => calls.push("delete"),
    selectNone: () => calls.push("deselect"),
    setCurrentTool: noop,
  };
  function Canvas() {
    useKeyboardShortcuts(editor as unknown as Editor);
    return null;
  }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <Canvas />
      {children}
    </I18nextProvider>,
  );
  return { ...view, calls };
}

test("the toolbar menu consumes Escape and shields selected shapes from deletion", async () => {
  const v = mount(
    <ToolbarDropdownButton
      icon={null}
      label="Pick"
      options={[{ value: "a", label: "Alpha" }]}
      onSelect={noop}
    />,
  );
  const trigger = v.getByRole("button");
  act(() => trigger.focus());
  fireEvent.pointerDown(trigger, { button: 0 });

  const item = v.getByRole("menuitem", { name: "Alpha" });
  assert.ok(item);
  act(() => item.focus());
  fireEvent.keyDown(item, { key: "Delete" });
  fireEvent.keyDown(item, { key: "Backspace" });
  assert.deepEqual(v.calls, []);
  fireEvent.keyDown(item, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(item.isConnected, false);
  assert.ok(document.activeElement === trigger);
  assert.deepEqual(v.calls, []);
});

test("the model picker closes before the settings popover and returns focus to its own trigger", async () => {
  const v = mount(
    <Popover defaultOpen>
      <PopoverTrigger>Options</PopoverTrigger>
      <PopoverContent>
        <ModelSelect
          hideMediaTabs
          placement="top"
          mediaMode="image"
          currentModel={IMAGE_MODELS[0]}
          currentVideoModel={VIDEO_MODELS[0]}
          onModelChange={noop}
          onMediaModeChange={noop}
          onVideoModelChange={noop}
        />
      </PopoverContent>
    </Popover>,
  );
  const outer = v.getByRole("dialog");
  const trigger = outer.querySelector("button")!;
  fireEvent.click(trigger);
  const item = v
    .getAllByRole("button")
    .find((b) => b.hasAttribute("aria-label") && !outer.contains(b));
  assert.ok(item);
  act(() => item.focus());
  fireEvent.keyDown(item, { key: "Delete" });
  assert.deepEqual(v.calls, []);
  fireEvent.keyDown(item, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(item.isConnected, false);
  assert.equal(outer.isConnected, true);
  assert.ok(document.activeElement === trigger);
  fireEvent.keyDown(trigger, { key: "Escape" });
  await act(() => delay(0));
  assert.equal(outer.isConnected, false);
  assert.deepEqual(v.calls, []);
});

test("a destructive confirmation owns Delete and Backspace even on its cancel button", async () => {
  function Launcher() {
    const confirm = useConfirm();
    return (
      <button
        type="button"
        onClick={() =>
          void confirm({
            title: "Remove?",
            description: "Are you sure?",
            cancelText: "Cancel",
            tone: "destructive",
          })
        }
      >
        Open
      </button>
    );
  }
  const v = mount(
    <DialogsProvider>
      <Launcher />
    </DialogsProvider>,
  );
  fireEvent.click(v.getByText("Open"));
  const cancel = v.getByText("Cancel");
  act(() => cancel.focus());
  fireEvent.keyDown(cancel, { key: "Delete" });
  fireEvent.keyDown(cancel, { key: "Backspace" });
  assert.deepEqual(v.calls, []);
  assert.ok(v.getByRole("alertdialog"));
  fireEvent.click(cancel);
  await act(() => delay(0));
  assert.equal(v.queryByRole("alertdialog"), null);
  fireEvent.keyDown(document.body, { key: "Delete" });
  assert.deepEqual(v.calls, ["delete"]);
});
