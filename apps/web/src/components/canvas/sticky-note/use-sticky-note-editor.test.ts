import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

interface FakeEditor {
  isEditable: boolean;
  storage: { markdown: { getMarkdown: () => string } };
  setEditable: (editable: boolean) => void;
  commands: { setContent: (content: string, options?: { emitUpdate?: boolean }) => void };
}

test("consecutive remote sticky-note updates do not become internal echoes", () => {
  const module = {
    exports: {} as {
      useStickyNoteEditor: (options: {
        content: string;
        editable: boolean;
        onUpdate: (markdown: string) => void;
      }) => unknown;
    },
  };
  const refs: Array<{ current: unknown }> = [];
  let refIndex = 0;
  let effects: Array<() => void> = [];
  let markdown = "A";
  let editorOptions: { onUpdate: ({ editor }: { editor: FakeEditor }) => void } | undefined;
  const updates: Array<{ content: string; emitUpdate: boolean | undefined }> = [];
  const editor: FakeEditor = {
    isEditable: false,
    storage: { markdown: { getMarkdown: () => markdown } },
    setEditable: (editable: boolean) => {
      editor.isEditable = editable;
    },
    commands: {
      setContent: (content: string, options?: { emitUpdate?: boolean }) => {
        markdown = content;
        updates.push({ content, emitUpdate: options?.emitUpdate });
        if (options?.emitUpdate !== false) editorOptions?.onUpdate({ editor });
      },
    },
  };

  runInNewContext(
    transformSync(readFileSync(new URL("./use-sticky-note-editor.ts", import.meta.url), "utf8"), {
      loader: "ts",
      format: "cjs",
      target: "es2022",
    }).code,
    {
      module,
      require: (name: string) => {
        if (name === "react") {
          return {
            useRef: (initial: unknown) => {
              const index = refIndex++;
              refs[index] ??= { current: initial };
              return refs[index];
            },
            useEffect: (effect: () => void) => effects.push(effect),
          };
        }
        if (name === "@tiptap/react") {
          return {
            useEditor: (options: typeof editorOptions) => {
              editorOptions = options;
              return editor;
            },
          };
        }
        if (name === "@tiptap/extension-text-align") return { configure: () => ({}) };
        if (name === "@tiptap/starter-kit") return {};
        if (name === "tiptap-markdown") return { Markdown: {} };
        throw new Error(`Unexpected dependency: ${name}`);
      },
    },
  );

  const render = (content: string) => {
    refIndex = 0;
    effects = [];
    module.exports.useStickyNoteEditor({ content, editable: false, onUpdate: () => {} });
    for (const effect of effects) effect();
  };

  render("A");
  render("B");
  render("C");

  assert.equal(markdown, "C");
  assert.deepEqual(updates, [
    { content: "B", emitUpdate: false },
    { content: "C", emitUpdate: false },
  ]);
});
