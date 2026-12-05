import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

test("tldraw and app editors share ProseMirror without duplicate selection registration", () => {
  const web = createRequire(import.meta.url);
  const drawing = createRequire(web.resolve("tldraw"));
  const appEditor = createRequire(web.resolve("@tiptap/pm/state"));
  const drawingEditor = createRequire(drawing.resolve("@tiptap/pm/state"));
  for (const name of [
    "model",
    "state",
    "view",
    "transform",
    "gapcursor",
    "dropcursor",
    "history",
    "commands",
    "keymap",
    "inputrules",
    "markdown",
    "schema-list",
    "tables",
    "changeset",
  ]) {
    const dependency = `prosemirror-${name}`;
    assert.equal(appEditor.resolve(dependency), drawingEditor.resolve(dependency), dependency);
    assert.equal(appEditor(dependency), drawingEditor(dependency));
  }
  assert.doesNotThrow(() => {
    web("tldraw");
    web("@tiptap/starter-kit");
  });
});

test("tldraw and app UI share React and Radix focus/dismissal state", () => {
  const web = createRequire(import.meta.url);
  const drawing = createRequire(web.resolve("tldraw"));
  const drawingUi = createRequire(drawing.resolve("radix-ui"));
  for (const dependency of ["react", "react-dom", "react/jsx-runtime"]) {
    assert.equal(drawing.resolve(dependency), web.resolve(dependency), dependency);
  }
  const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  for (const dependency of Object.keys(manifest.dependencies).filter((name) =>
    name.startsWith("@radix-ui/"),
  )) {
    assert.equal(drawingUi.resolve(dependency), web.resolve(dependency), dependency);
  }
});
