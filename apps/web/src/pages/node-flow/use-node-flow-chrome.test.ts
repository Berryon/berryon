import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { renderHook, act, cleanup } = await import("@testing-library/react");
const { ReactFlowProvider } = await import("@xyflow/react");
const { useNodeFlowChrome } = await import("./use-node-flow-chrome");
const { useAgentStore } = await import("@/stores/use-agent-store");
afterEach(cleanup);
after(() => dom.restore());

function mount(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  return renderHook(
    (disabled: boolean) => useNodeFlowChrome({ nodes: [], disabled, onSelectNode: () => {} }),
    { initialProps: false, wrapper: ReactFlowProvider },
  );
}

test("the Agent opens docked on a desktop and stays closed on a phone", () => {
  const desktop = mount(1440).result.current;
  assert.equal(desktop.state.agentOpen, true);
  assert.equal(Reflect.get(desktop.rootStyle, "--agent-dock-inset"), "400px");
  cleanup();
  const phone = mount(390).result.current;
  assert.equal(phone.state.agentOpen, false);
  assert.equal(Reflect.get(phone.rootStyle, "--agent-dock-inset"), "0px");
});

test("switching the Agent side or width moves the canvas inset with it", () => {
  const { result } = mount(1440);
  act(() => {
    useAgentStore.getState().setAgentPanelSide("right");
    useAgentStore.getState().setAgentPanelWidth(480);
  });
  assert.equal(Reflect.get(result.current.rootStyle, "--agent-dock-inset"), "0px");
  assert.equal(Reflect.get(result.current.rootStyle, "--agent-right-dock-inset"), "480px");
  act(() => {
    useAgentStore.getState().setAgentPanelSide("left");
    useAgentStore.getState().setAgentPanelWidth(400);
  });
});

test("batched open and close events cannot dismiss a newer panel, and locking releases the slot", () => {
  const { result, rerender } = mount(1440);
  act(() => {
    result.current.dispatch({ type: "open-left", panel: "assets" });
    result.current.dispatch({ type: "open-playlist", playlistId: "old" });
    result.current.dispatch({ type: "close-left", panel: "assets" });
  });
  assert.equal(result.current.state.playlistId, "old");
  assert.equal(result.current.state.left, "playlist");
  rerender(true);
  assert.equal(result.current.state.left, null);
  assert.equal(result.current.state.playlistId, null);
  assert.equal(result.current.state.agentOpen, true);
  assert.equal(result.current.dispatch({ type: "open-left", panel: "assets" }).left, null);
});
