import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

function hydrationHarness(failLoad = false) {
  const refs: Array<{ current: unknown }> = [];
  let cursor = 0;
  let loads = 0;
  let ready = 0;
  const effects: Array<() => void> = [];
  const editor = { store: {}, history: { clear: () => {} } };
  const module = { exports: {} as { CanvasInner: (props: unknown) => void } };
  const code = transformSync(readFileSync(new URL("./canvas-inner.tsx", import.meta.url), "utf8"), {
    loader: "tsx",
    format: "cjs",
    jsx: "automatic",
    target: "es2022",
  }).code;
  runInNewContext(code, {
    module,
    console: { error: () => {} },
    window: { addEventListener: () => {}, removeEventListener: () => {} },
    require: (name: string) => {
      if (name === "react")
        return {
          useRef: (current: unknown) => {
            const index = cursor++;
            refs[index] ??= { current };
            return refs[index];
          },
          useState: (value: unknown) => {
            const index = cursor++;
            refs[index] ??= { current: value };
            return [
              refs[index].current,
              (next: unknown) => {
                refs[index].current = next;
              },
            ];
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
            if (failLoad) throw new Error("Invalid snapshot");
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
      module.exports.CanvasInner({
        canvasData,
        onStarterSeedReady: () => {
          ready++;
        },
      });
      for (const effect of effects.splice(0)) effect();
    },
    loads: () => loads,
    ready: () => ready,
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

test("invalid snapshots reach the error boundary without allowing generation", () => {
  const canvas = hydrationHarness(true);
  const snapshot = { document: { shapes: ["invalid"] } };
  canvas.render(snapshot);
  assert.equal(canvas.ready(), 0);
  assert.throws(() => canvas.render(snapshot), /Failed to load canvas data/);
  assert.equal(canvas.loads(), 1);
});
