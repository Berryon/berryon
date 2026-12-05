import assert from "node:assert/strict";
import { test } from "node:test";
import type { Editor } from "@tiptap/core";
import { focusComposerEditor } from "./composer-focus";

test("composer focus respects a newer focus owner and editor disposal", (t) => {
  const frames: FrameRequestCallback[] = [];
  const original = globalThis.requestAnimationFrame;
  t.after(() => {
    if (original) globalThis.requestAnimationFrame = original;
    else Reflect.deleteProperty(globalThis, "requestAnimationFrame");
  });
  globalThis.requestAnimationFrame = (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  };
  const document = { activeElement: {} };
  let focused = 0;
  let selection = -1;
  const editor = {
    isDestroyed: false,
    view: { dom: { ownerDocument: document }, focus: () => focused++ },
    commands: {
      setTextSelection: (position: number) => {
        selection = position;
      },
    },
    state: { doc: { content: { size: 12 } } },
  };
  const request = () => focusComposerEditor(editor as unknown as Editor, "end");
  const flush = () => frames.shift()?.(0);

  request();
  document.activeElement = {}; // User clicked the canvas before TipTap's next frame.
  flush();
  assert.equal(focused, 0);
  assert.equal(selection, -1);

  request();
  flush();
  assert.equal(focused, 1);
  assert.equal(selection, 12);

  request();
  editor.isDestroyed = true;
  flush();
  assert.equal(focused, 1);
});
