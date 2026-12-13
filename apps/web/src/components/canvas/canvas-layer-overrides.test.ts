import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLUiActionsContextType, TLUiToolsContextType } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { canvasLayerOverrides } from "./canvas-layer-overrides";

test("tldraw leaves Berryon-owned shortcuts to the canvas without removing the original actions", (t) => {
  const dom = installDomTestGlobals();
  t.after(() => dom.restore());
  const action = (id: string, kbd?: string) => ({ id, kbd, label: id, onSelect: () => {} });
  let baseSelectCalls = 0;
  const select = {
    id: "select",
    kbd: "v",
    label: "select",
    onSelect: () => {
      baseSelectCalls++;
    },
  };
  const arrow = action("arrow", "a");
  const lock = action("toggle-lock", "shift+l");
  const tools = {
    select,
    arrow,
    text: action("text", "t"),
    hand: action("hand", "h"),
  } as unknown as TLUiToolsContextType;
  const resultTools = canvasLayerOverrides.tools?.({} as Editor, tools, {} as never);
  assert.equal(resultTools?.select.kbd, undefined);
  assert.equal(resultTools?.arrow.kbd, undefined);
  assert.equal(resultTools?.arrow.onSelect, arrow.onSelect);
  assert.equal(resultTools?.hand.kbd, "h");

  useCanvasRailStore.setState({ commentToolActive: true });
  resultTools?.select.onSelect("toolbar");
  assert.equal(baseSelectCalls, 1);
  assert.equal(useCanvasRailStore.getState().commentToolActive, false);

  const calls: string[] = [];
  const fakeEditor = {
    getIsReadonly: () => false,
    getSelectedShapeIds: () => ["shape:1"],
    getSelectedShapes: () => [{ id: "shape:1", type: "image", isLocked: false, meta: {} }],
    isShapeOrAncestorLocked: () => false,
    markHistoryStoppingPoint: () => "stop",
    updateShapes: () => calls.push("updateShapes"),
    duplicateShapes: (_ids: unknown, offset: unknown) =>
      calls.push(`duplicate:${JSON.stringify(offset)}`),
  } as unknown as Editor;

  const actions = {
    "bring-to-front": action("bring-to-front"),
    "bring-forward": action("bring-forward"),
    "send-backward": action("send-backward"),
    "send-to-back": action("send-to-back"),
    group: action("group", "$g"),
    ungroup: action("ungroup", "$!g"),
    "toggle-lock": lock,
    "toggle-dark-mode": action("toggle-dark-mode", "cmd+/,ctrl+/"),
    "flip-horizontal": action("flip-horizontal", "shift+h"),
    "flip-vertical": action("flip-vertical", "shift+v"),
    duplicate: action("duplicate", "$d"),
    delete: action("delete", "del,backspace"),
  } as unknown as TLUiActionsContextType;
  const result = canvasLayerOverrides.actions?.(fakeEditor, actions, {} as never);
  assert.equal(result?.["toggle-lock"].kbd, undefined);
  assert.equal(result?.["toggle-lock"].onSelect, lock.onSelect);
  assert.equal(result?.["toggle-dark-mode"]?.kbd, undefined);
  assert.equal(result?.["flip-horizontal"]?.kbd, undefined);
  assert.equal(result?.["flip-vertical"]?.kbd, undefined);
  assert.equal(result?.duplicate?.kbd, undefined);
  assert.equal(result?.delete?.kbd, undefined);
  assert.equal(result?.group?.kbd, "$g");

  result?.["flip-horizontal"]?.onSelect("menu");
  result?.duplicate?.onSelect("menu");
  assert.deepEqual(calls, ["updateShapes", 'duplicate:{"x":24,"y":24}']);
});
