import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLUiActionsContextType } from "tldraw";
import { canvasLayerOverrides } from "./canvas-layer-overrides";

test("frees ⌘/ from tldraw's dark-mode toggle so it can open the Agent panel", () => {
  const action = (id: string, kbd?: string) => ({ id, kbd, label: id, onSelect: () => {} });
  const actions = {
    "bring-to-front": action("bring-to-front"),
    "bring-forward": action("bring-forward"),
    "send-backward": action("send-backward"),
    "send-to-back": action("send-to-back"),
    group: action("group", "$g"),
    ungroup: action("ungroup", "$!g"),
    "toggle-dark-mode": action("toggle-dark-mode", "cmd+/,ctrl+/"),
  } as unknown as TLUiActionsContextType;
  const result = canvasLayerOverrides.actions?.({} as Editor, actions, {} as never);
  assert.equal(result?.["toggle-dark-mode"]?.kbd, undefined);
  assert.equal(result?.group?.kbd, "$g");
});
