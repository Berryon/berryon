import { strict as assert } from "node:assert";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  __resetReportersForTesting,
  __resetSafeTldrawDedupForTesting,
  __setReportersForTesting,
  safeCreateAssets,
  safeCreateShape,
  safeDeleteShape,
  safeUpdateShape,
} from "./safe-tldraw";

let toastCalls: string[] = [];
let consoleErrorCalls: unknown[][] = [];

beforeEach(() => {
  toastCalls = [];
  consoleErrorCalls = [];
  __resetReportersForTesting();
  __setReportersForTesting({
    toastError: (msg: string) => toastCalls.push(msg),
    consoleError: (...args: unknown[]) => consoleErrorCalls.push(args),
    translate: (key: string) => key,
  });
  __resetSafeTldrawDedupForTesting();
});

afterEach(() => {
  __resetReportersForTesting();
});

function makeEditor(opts: { throwing: boolean }) {
  const make = () => () => {
    if (opts.throwing) throw new Error("ValidationError: bad");
  };
  return {
    createShape: make(),
    updateShape: make(),
    createAssets: make(),
    deleteShape: make(),
  } as never;
}

describe("safe-tldraw wrappers", () => {
  it("safeCreateShape returns true on success and does not toast", () => {
    const editor = makeEditor({ throwing: false });
    assert.equal(safeCreateShape(editor, { id: "shape:a", type: "image" } as never), true);
    assert.equal(toastCalls.length, 0);
  });

  it("safeCreateShape returns false and toasts on throw", () => {
    const editor = makeEditor({ throwing: true });
    assert.equal(safeCreateShape(editor, { id: "shape:a", type: "image" } as never), false);
    assert.deepEqual(toastCalls, ["common:errors.operationFailed"]);
    assert.equal(consoleErrorCalls.length, 1);
  });

  it("safeUpdateShape, safeCreateAssets, safeDeleteShape behave the same way", () => {
    const editor = makeEditor({ throwing: true });
    safeUpdateShape(editor, { id: "shape:a", type: "image" } as never);
    safeCreateAssets(editor, [] as never);
    safeDeleteShape(editor, "shape:a" as never);
    // Three throws, but dedup collapses them since the message is identical.
    assert.equal(toastCalls.length, 1);
    assert.equal(consoleErrorCalls.length, 3);
  });

  it("dedup window suppresses duplicate toasts for identical errors", () => {
    const editor = makeEditor({ throwing: true });
    safeCreateShape(editor, { id: "shape:a", type: "image" } as never);
    safeCreateShape(editor, { id: "shape:b", type: "image" } as never);
    assert.equal(toastCalls.length, 1);
  });

  it("re-toasts after dedup window expires", () => {
    let fakeNow = 10000; // start well above 0 so now-last(0) > DEDUP_WINDOW_MS
    __setReportersForTesting({ getNow: () => fakeNow });
    const editor = makeEditor({ throwing: true });
    safeCreateShape(editor, { id: "shape:a", type: "image" } as never);
    assert.equal(toastCalls.length, 1);
    fakeNow = 10000 + 2001; // > DEDUP_WINDOW_MS (2000)
    safeCreateShape(editor, { id: "shape:b", type: "image" } as never);
    assert.equal(toastCalls.length, 2);
  });
});

it("context-aware callers can report a failure without a contradictory generic retry toast", () => {
  assert.equal(
    safeCreateShape(
      makeEditor({ throwing: true }),
      { id: "shape:a", type: "image" } as never,
      false,
    ),
    false,
  );
  assert.equal(consoleErrorCalls.length, 1);
  assert.deepEqual(toastCalls, []);
});
