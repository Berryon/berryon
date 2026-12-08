import assert from "node:assert/strict";
import test from "node:test";
import {
  LEFT_RESOURCE_DRAWER_WIDTH,
  openGenerationTasksPanel,
  RIGHT_DRAWER_WIDTH,
  useCanvasRailStore,
} from "./use-canvas-rail-store";

function resetRailStore(): void {
  useCanvasRailStore.setState({
    requestedPanel: null,
    rightDrawer: null,
    leftDrawer: null,
    commentToolActive: false,
    commentMarkMode: "pin",
    shortcutsModalOpen: false,
  });
}

test("drawer width constants match layout contract", () => {
  assert.equal(RIGHT_DRAWER_WIDTH, 280);
  assert.equal(LEFT_RESOURCE_DRAWER_WIDTH, 320);
});

test("requestPanel maps layers and tasks to mutually exclusive right drawer panels", () => {
  resetRailStore();

  useCanvasRailStore.getState().requestPanel("layers");
  assert.equal(useCanvasRailStore.getState().rightDrawer, "layers");
  assert.equal(useCanvasRailStore.getState().requestedPanel, null);

  useCanvasRailStore.getState().requestPanel("tasks");
  assert.equal(useCanvasRailStore.getState().rightDrawer, "files");
  assert.equal(useCanvasRailStore.getState().requestedPanel, null);

  useCanvasRailStore.getState().requestPanel("shapes");
  assert.equal(useCanvasRailStore.getState().requestedPanel, "shapes");

  useCanvasRailStore.getState().clearRequest();
  assert.equal(useCanvasRailStore.getState().requestedPanel, null);
});

test("toggleRightDrawer and toggleLeftDrawer switch cleanly between panels and closed", () => {
  resetRailStore();

  useCanvasRailStore.getState().toggleRightDrawer("comments");
  assert.equal(useCanvasRailStore.getState().rightDrawer, "comments");

  useCanvasRailStore.getState().toggleRightDrawer("layers");
  assert.equal(useCanvasRailStore.getState().rightDrawer, "layers");

  useCanvasRailStore.getState().toggleRightDrawer("layers");
  assert.equal(useCanvasRailStore.getState().rightDrawer, null);

  useCanvasRailStore.getState().toggleLeftDrawer("reference");
  assert.equal(useCanvasRailStore.getState().leftDrawer, "reference");

  useCanvasRailStore.getState().toggleLeftDrawer("assets");
  assert.equal(useCanvasRailStore.getState().leftDrawer, "assets");

  useCanvasRailStore.getState().toggleLeftDrawer("assets");
  assert.equal(useCanvasRailStore.getState().leftDrawer, null);
});

test("openGenerationTasksPanel, comment state, and shortcuts modal update store", () => {
  resetRailStore();

  openGenerationTasksPanel();
  assert.equal(useCanvasRailStore.getState().rightDrawer, "files");

  useCanvasRailStore.getState().setCommentToolActive(true);
  useCanvasRailStore.getState().setCommentMarkMode("box");
  assert.equal(useCanvasRailStore.getState().commentToolActive, true);
  assert.equal(useCanvasRailStore.getState().commentMarkMode, "box");

  useCanvasRailStore.getState().toggleShortcutsModal();
  assert.equal(useCanvasRailStore.getState().shortcutsModalOpen, true);
  useCanvasRailStore.getState().setShortcutsModalOpen(false);
  assert.equal(useCanvasRailStore.getState().shortcutsModalOpen, false);
});
