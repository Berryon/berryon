import assert from "node:assert/strict";
import test from "node:test";
import type { Editor } from "tldraw";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { toggleCanvasCommentTool } from "./canvas-comment-tool";

test("enabling comments clears selection once and disabling preserves the new selection", (t) => {
  const original = useCanvasRailStore.getState().commentToolActive;
  t.after(() => useCanvasRailStore.setState({ commentToolActive: original }));
  useCanvasRailStore.setState({ commentToolActive: false });
  const calls: string[] = [];
  const editor = {
    setCurrentTool: (name: string) => calls.push(name),
    selectNone: () => calls.push("clear"),
  } as unknown as Editor;
  toggleCanvasCommentTool(editor);
  assert.equal(useCanvasRailStore.getState().commentToolActive, true);
  toggleCanvasCommentTool(editor);
  assert.equal(useCanvasRailStore.getState().commentToolActive, false);
  assert.deepEqual(calls, ["select", "clear"]);
});
