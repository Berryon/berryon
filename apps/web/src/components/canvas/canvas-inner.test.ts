import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function hydrationHarness() {
  const refs: Array<{ current: unknown }> = [];
  let cursor = 0;
  let loads = 0;
  const effects: Array<() => void> = [];
  const editor = { store: {}, history: { clear: () => {} } };
  const module = { exports: {} as { CanvasInner: (props: unknown) => void } };
  const code = ts.transpileModule(
    readFileSync(new URL("./canvas-inner.tsx", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } },
  ).outputText;
  runInNewContext(code, {
    exports: module.exports,
    window: { addEventListener: () => {}, removeEventListener: () => {} },
    require: (name: string) => {
      if (name === "react")
        return {
          useRef: (current: unknown) => {
            const index = cursor++;
            refs[index] ??= { current };
            return refs[index];
          },
          useCallback: (fn: unknown) => fn,
          useEffect: (fn: () => void) => effects.push(fn),
        };
      if (name === "react/jsx-runtime") return { jsx: () => null };
      if (name === "tldraw")
        return {
          useEditor: () => editor,
          loadSnapshot: () => {
            loads++;
          },
        };
      if (name.includes("snapshot-migration"))
        return {
          removeTypographyShapesFromSnapshot: (snapshot: unknown) => ({
            snapshot,
            removedCount: 0,
          }),
        };
      if (name.includes("canvas-migration")) return { migrateVideoShapes: () => {} };
      if (name.includes("canvas-selection")) return { clearCanvasSelection: () => {} };
      if (name.includes("use-agent-store"))
        return { useAgentStore: { getState: () => ({ setSelectedShapeInfo: () => {} }) } };
      return {};
    },
  });
  return {
    render(canvasData: unknown) {
      cursor = 0;
      module.exports.CanvasInner({ canvasData, onStarterSeedReady: () => {} });
      for (const effect of effects.splice(0)) effect();
    },
    loads: () => loads,
  };
}

test("first save of an empty canvas cannot replay an older snapshot over newer local edits", () => {
  const canvas = hydrationHarness();
  canvas.render(null);
  canvas.render({ document: { shapes: ["older saved shape"] } });
  assert.equal(canvas.loads(), 0);
});

test("existing canvas hydrates once and ignores later save response snapshots", () => {
  const canvas = hydrationHarness();
  canvas.render({ document: { shapes: ["initial shape"] } });
  canvas.render({ document: { shapes: ["old save response"] } });
  assert.equal(canvas.loads(), 1);
});
