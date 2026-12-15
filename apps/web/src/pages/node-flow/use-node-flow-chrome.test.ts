import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { renderHook, act, cleanup } = await import("@testing-library/react");
const { ReactFlowProvider } = await import("@xyflow/react");
const { useNodeFlowChrome } = await import("./use-node-flow-chrome");
afterEach(cleanup);
after(() => dom.restore());

test("batched open and close events cannot dismiss a newer panel, and locking releases the slot", () => {
  const { result, rerender } = renderHook(
    (disabled: boolean) =>
      useNodeFlowChrome({
        nodes: [],
        disabled,
        minimap: false,
        onSelectNode: () => {},
      }),
    { initialProps: false, wrapper: ReactFlowProvider },
  );
  act(() => {
    result.current.dispatch({ type: "open-left", panel: "assets" });
    result.current.dispatch({ type: "open-playlist", playlistId: "old" });
    result.current.dispatch({ type: "close-left", panel: "assets" });
    result.current.dispatch({ type: "open-film", tab: "storyboard" });
  });
  assert.equal(result.current.state.playlistId, "old");
  assert.equal(result.current.state.left, "playlist");
  assert.equal(result.current.state.filmTab, "storyboard");
  rerender(true);
  assert.equal(result.current.state.left, null);
  assert.equal(result.current.state.playlistId, null);
  assert.equal(result.current.state.filmOpen, true);
  assert.equal(result.current.dispatch({ type: "open-left", panel: "history" }).left, null);
});
