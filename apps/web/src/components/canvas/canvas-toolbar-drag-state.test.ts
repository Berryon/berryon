import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

type Selection = { type: string };
type HookState = { selection: Selection; isDragging: boolean };
type Shape = { id: string; type: "image"; props: { assetId: string }; meta: object };

function compile(source: string, loader: "ts" | "tsx") {
  return transformSync(source, {
    loader,
    format: "cjs",
    jsx: "automatic",
    target: "es2022",
  }).code;
}

function selectionHarness() {
  const shapes: Shape[] = ["one", "two"].map((id) => ({
    id: `shape:${id}`,
    type: "image",
    props: { assetId: `asset:${id}` },
    meta: {},
  }));
  let selected = [shapes[0]];
  let timer: (() => void) | null = null;
  let listener: (() => void) | null = null;
  let cursor = 0;
  let mounted = false;
  const values: unknown[] = [];
  const effects: Array<() => () => void> = [];
  const cleanups: Array<() => void> = [];
  const editor = {
    inputs: { isDragging: false },
    getSelectedShapes: () => selected,
    getAsset: (id: string) => ({ type: "image", props: { src: `${id}.png` } }),
    getShapePageBounds: (id: string) => ({
      x: id === shapes[0].id ? 0 : 120,
      y: 0,
      w: 100,
      h: 100,
    }),
    pageToScreen: (point: { x: number; y: number }) => point,
    store: {
      listen(callback: () => void) {
        listener = callback;
        return () => {
          listener = null;
        };
      },
    },
  };
  const module = { exports: {} as { useSelectionState: () => HookState } };
  const source = readFileSync(
    new URL("../../hooks/use-selection-state.ts", import.meta.url),
    "utf8",
  );
  runInNewContext(compile(source, "ts"), {
    module,
    require(name: string) {
      if (name === "react")
        return {
          useState<T>(initial: T) {
            const index = cursor++;
            if (!(index in values)) values[index] = initial;
            return [values[index], (next: T) => (values[index] = next)];
          },
          useCallback: (callback: unknown) => callback,
          useEffect: (effect: () => () => void) => {
            if (!mounted) effects.push(effect);
          },
        };
      if (name === "tldraw") return { useEditor: () => editor };
      if (name.includes("storyboard-table-types"))
        return { STORYBOARD_TABLE_TYPE: "storyboard-table" };
      return {};
    },
    setInterval(callback: () => void) {
      timer = callback;
      return 1;
    },
    clearInterval() {
      timer = null;
    },
  });
  const current = () => {
    cursor = 0;
    return module.exports.useSelectionState();
  };
  current();
  mounted = true;
  for (const effect of effects) cleanups.push(effect());

  return {
    current,
    selectBoth() {
      selected = shapes;
      assert.ok(listener);
      listener();
    },
    selectOne() {
      selected = [shapes[0]];
      assert.ok(listener);
      listener();
    },
    drag(value: boolean) {
      editor.inputs.isDragging = value;
      assert.ok(timer);
      timer();
    },
    dispose() {
      for (const cleanup of cleanups) cleanup();
      assert.equal(timer, null);
      assert.equal(listener, null);
    },
  };
}

function canvasToolsHarness(selection: () => HookState, source: string) {
  const Toolbar = () => null;
  const ActionBar = () => null;
  const module = {
    exports: {} as { CropAwareCanvasTools: (props: { projectId?: string }) => unknown },
  };
  const captured: {
    toolbar?: { isDragging?: boolean };
    actionBar?: { isDragging?: boolean; selection: Selection };
  } = {};
  const jsx = (type: unknown, props: object) => {
    if (type === Toolbar) captured.toolbar = props as typeof captured.toolbar;
    if (type === ActionBar) captured.actionBar = props as typeof captured.actionBar;
    return null;
  };
  runInNewContext(compile(source, "tsx"), {
    module,
    require(name: string) {
      if (name === "react")
        return {
          useState: (initial: unknown) => [initial, () => {}],
          useEffect: () => {},
          useLayoutEffect: () => {},
          useCallback: (fn: unknown) => fn,
        };
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: Symbol("fragment") };
      if (name === "tldraw") return { useEditor: () => ({}) };
      if (name === "@/hooks/use-selection-state") return { useSelectionState: selection };
      if (name === "@/stores/use-composer-pins")
        return {
          useComposerPins: (select: (state: { pinModeShapeId: null }) => unknown) =>
            select({ pinModeShapeId: null }),
        };
      if (name === "./canvas-media-preview") return { useCanvasMediaPreview: () => null };
      if (name === "./floating-toolbar") return { FloatingToolbar: Toolbar };
      if (name === "./floating-action-bar") return { FloatingActionBar: ActionBar };
      if (name === "./floating-action-bar-utils")
        return { getSelectionKey: (state: Selection) => state.type };
      if (name === "./use-canvas-remix-session")
        return { useCanvasRemixSession: () => ({ status: "idle", activate: () => {} }) };
      return {};
    },
  });
  const takeCapture = () => {
    assert.ok(captured.toolbar);
    assert.ok(captured.actionBar);
    return { toolbar: captured.toolbar, actionBar: captured.actionBar };
  };
  return () => {
    delete captured.toolbar;
    delete captured.actionBar;
    module.exports.CropAwareCanvasTools({});
    return takeCapture();
  };
}

test("canvas toolbar and action bar follow polled drag state across single and multi selection", () => {
  const selection = selectionHarness();
  const source = readFileSync(new URL("./crop-aware-canvas-tools.tsx", import.meta.url), "utf8");
  const render = canvasToolsHarness(selection.current, source);
  try {
    for (const [kind, dragging] of [
      ["single-image", false],
      ["single-image", true],
      ["single-image", false],
      ["multi-image", false],
      ["multi-image", true],
      ["multi-image", false],
      ["single-image", false],
      ["single-image", true],
      ["single-image", false],
    ] as const) {
      if (kind === "multi-image" && selection.current().selection.type !== kind)
        selection.selectBoth();
      if (kind === "single-image" && selection.current().selection.type !== kind)
        selection.selectOne();
      if (selection.current().isDragging !== dragging) selection.drag(dragging);
      const { toolbar, actionBar } = render();
      assert.equal(selection.current().selection.type, kind);
      assert.equal(toolbar.isDragging, dragging);
      assert.equal(actionBar.isDragging, dragging);
      assert.equal(actionBar.selection.type, kind);
    }
  } finally {
    selection.dispose();
  }
});
