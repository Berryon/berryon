import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

installDomTestGlobals();

const { act, renderHook } = await import("@testing-library/react");
const { useReleaseBarRotation } = await import("./use-release-bar-rotation");

test("the bar advances every six seconds and loops back to the newest", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { result } = renderHook(() => useReleaseBarRotation({ count: 3, paused: false }));
  assert.equal(result.current.index, 0);
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(result.current.index, 1);
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(result.current.index, 2);
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(result.current.index, 0, "wraps back to the first item");
});

test("a paused bar does not advance", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { result, rerender } = renderHook(
    ({ paused }: { paused: boolean }) => useReleaseBarRotation({ count: 3, paused }),
    { initialProps: { paused: false } },
  );
  rerender({ paused: true });
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(result.current.index, 0);
});

test("a manual selection keeps rotating from the selected item", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { result } = renderHook(() => useReleaseBarRotation({ count: 3, paused: false }));
  await act(async () => result.current.select(1));
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(result.current.index, 2);
});

test("a single item never starts a timer", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { result } = renderHook(() => useReleaseBarRotation({ count: 1, paused: false }));
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(result.current.index, 0);
});

test("campaigns that arrive after mount still start the rotation", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { result, rerender } = renderHook(
    ({ count }: { count: number }) => useReleaseBarRotation({ count, paused: false }),
    { initialProps: { count: 0 } },
  );
  rerender({ count: 2 });
  await act(async () => t.mock.timers.tick(6000));
  assert.equal(result.current.index, 1);
});
