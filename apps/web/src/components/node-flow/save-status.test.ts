import assert from "node:assert/strict";
import test, { after, afterEach, mock } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { renderHook, act, cleanup } = await import("@testing-library/react");
const { useNodeFlowSaveStatus } = await import("./save-status");
type State = Parameters<typeof useNodeFlowSaveStatus>[0];
afterEach(() => {
  cleanup();
  mock.timers.reset();
});
after(() => dom.restore());

test("ordinary autosaves are silent, slow saves and failures are not", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const { result, rerender } = renderHook((state: State) => useNodeFlowSaveStatus(state), {
    initialProps: "saved" as State,
  });
  assert.equal(result.current, "idle");
  rerender("saving");
  act(() => mock.timers.tick(2900));
  assert.equal(result.current, "idle");
  act(() => mock.timers.tick(200));
  assert.equal(result.current, "saving");
  rerender("saved");
  assert.equal(result.current, "idle");
  rerender("saving");
  assert.equal(result.current, "idle");
  rerender("failed");
  assert.equal(result.current, "error");
  rerender(null);
  assert.equal(result.current, "idle");
});
