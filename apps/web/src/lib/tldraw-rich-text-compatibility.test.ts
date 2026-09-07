import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

test("tldraw and app editors share ProseMirror without duplicate selection registration", () => {
  const web = createRequire(import.meta.url);
  const drawing = createRequire(web.resolve("tldraw"));
  const appEditor = createRequire(web.resolve("@tiptap/pm/state"));
  const drawingEditor = createRequire(drawing.resolve("@tiptap/pm/state"));
  for (const name of ["model", "state", "view", "transform", "gapcursor"]) {
    const dependency = `prosemirror-${name}`;
    assert.equal(appEditor.resolve(dependency), drawingEditor.resolve(dependency), dependency);
    assert.equal(appEditor(dependency), drawingEditor(dependency));
  }
  assert.doesNotThrow(() => {
    web("tldraw");
    web("@tiptap/starter-kit");
  });
});
