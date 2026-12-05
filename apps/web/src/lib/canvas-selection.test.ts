import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { clearCanvasSelection, removeShapeFromCanvasSelection } from "./canvas-selection";

test("clearCanvasSelection leaves an empty selection alone", () => {
  let selectNoneCalls = 0;

  const didClear = clearCanvasSelection({
    getSelectedShapeIds: () => [],
    selectNone: () => {
      selectNoneCalls += 1;
      return {} as never;
    },
  });

  assert.equal(didClear, false);
  assert.equal(selectNoneCalls, 0);
});

test("clearCanvasSelection clears existing tldraw selection", () => {
  let selectNoneCalls = 0;

  const didClear = clearCanvasSelection({
    getSelectedShapeIds: () => ["shape:one" as never],
    selectNone: () => {
      selectNoneCalls += 1;
      return {} as never;
    },
  });

  assert.equal(didClear, true);
  assert.equal(selectNoneCalls, 1);
});

test("removeShapeFromCanvasSelection removes one selected shape and keeps the rest selected", () => {
  let selectedIds = ["shape:one", "shape:two", "shape:three"];
  let selectNoneCalls = 0;

  const didRemove = removeShapeFromCanvasSelection(
    {
      getSelectedShapeIds: () => selectedIds as never[],
      select: (...ids: never[]) => {
        selectedIds = ids as string[];
        return {} as never;
      },
      selectNone: () => {
        selectNoneCalls += 1;
        selectedIds = [];
        return {} as never;
      },
    },
    "shape:two",
  );

  assert.equal(didRemove, true);
  assert.deepEqual(selectedIds, ["shape:one", "shape:three"]);
  assert.equal(selectNoneCalls, 0);
});

test("removeShapeFromCanvasSelection clears selection when removing the last selected shape", () => {
  let selectNoneCalls = 0;

  const didRemove = removeShapeFromCanvasSelection(
    {
      getSelectedShapeIds: () => ["shape:one" as never],
      select: () => {
        throw new Error("select should not be called");
      },
      selectNone: () => {
        selectNoneCalls += 1;
        return {} as never;
      },
    },
    "shape:one",
  );

  assert.equal(didRemove, true);
  assert.equal(selectNoneCalls, 1);
});

test("CanvasInner clears restored snapshot selection on initial load", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "../components/canvas/canvas-inner.tsx"),
    "utf8",
  );

  assert.match(source, /clearCanvasSelection\(editor\)/);
  assert.match(source, /setSelectedShapeInfo\(null\)/);
});
