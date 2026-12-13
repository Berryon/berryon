import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLUiActionsContextType, TLUiToolsContextType } from "tldraw";
import { canvasLayerOverrides } from "./canvas-layer-overrides";

test("tldraw leaves A, ⇧L and ⌘/ to the canvas without removing the original actions", () => {
  const action = (id: string, kbd?: string) => ({ id, kbd, label: id, onSelect: () => {} });
  const arrow = action("arrow", "a");
  const lock = action("toggle-lock", "shift+l");
  const tools = {
    arrow,
    text: action("text", "t"),
    hand: action("hand", "h"),
  } as unknown as TLUiToolsContextType;
  const resultTools = canvasLayerOverrides.tools?.({} as Editor, tools, {} as never);
  assert.equal(resultTools?.arrow.kbd, undefined);
  assert.equal(resultTools?.arrow.onSelect, arrow.onSelect);
  assert.equal(resultTools?.hand.kbd, "h");
  const actions = {
    "bring-to-front": action("bring-to-front"),
    "bring-forward": action("bring-forward"),
    "send-backward": action("send-backward"),
    "send-to-back": action("send-to-back"),
    group: action("group", "$g"),
    ungroup: action("ungroup", "$!g"),
    "toggle-lock": lock,
    "toggle-dark-mode": action("toggle-dark-mode", "cmd+/,ctrl+/"),
  } as unknown as TLUiActionsContextType;
  const result = canvasLayerOverrides.actions?.({} as Editor, actions, {} as never);
  assert.equal(result?.["toggle-lock"].kbd, undefined);
  assert.equal(result?.["toggle-lock"].onSelect, lock.onSelect);
  assert.equal(result?.["toggle-dark-mode"]?.kbd, undefined);
  assert.equal(result?.group?.kbd, "$g");
});
