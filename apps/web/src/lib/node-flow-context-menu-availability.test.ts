import assert from "node:assert/strict";
import test from "node:test";
import {
  isNodeFlowContextMenuRowAvailable,
  type NodeFlowContextMenuAvailabilityState,
} from "./node-flow-context-menu-availability.ts";

const nodeState: NodeFlowContextMenuAvailabilityState = {
  nodeId: "n1",
  nodeType: "image",
  hasMedia: true,
  canSave: true,
  canCopyMedia: true,
  canPaste: false,
  canGroup: false,
  groupedNodeId: null,
  canUndo: false,
  canRedo: false,
};

test("image node rows enable save/download/copyMedia and disable paste/group/ungroup/feedback", () => {
  const actions = [
    "save",
    "applyHistory",
    "download",
    "copy",
    "paste",
    "duplicate",
    "group",
    "ungroup",
    "pin-yellow",
    "pin-clear",
    "delete",
    "copyMedia",
    "feedback",
  ] as const;
  const availability = Object.fromEntries(
    actions.map((action) => [action, isNodeFlowContextMenuRowAvailable(action, nodeState)]),
  );
  assert.deepEqual(availability, {
    save: true,
    applyHistory: false,
    download: true,
    copy: true,
    paste: false,
    duplicate: true,
    group: false,
    ungroup: false,
    "pin-yellow": true,
    "pin-clear": true,
    delete: true,
    copyMedia: true,
    feedback: false,
  });
});

test("video drops copyMedia, audio/text keep media-dependent rows disabled", () => {
  assert.equal(
    isNodeFlowContextMenuRowAvailable("copyMedia", {
      ...nodeState,
      nodeType: "video",
      canCopyMedia: false,
    }),
    false,
  );
  for (const nodeType of ["audio", "text"] as const) {
    const state = { ...nodeState, nodeType, hasMedia: false, canSave: false, canCopyMedia: false };
    assert.equal(isNodeFlowContextMenuRowAvailable("save", state), false);
    assert.equal(isNodeFlowContextMenuRowAvailable("download", state), false);
    assert.equal(isNodeFlowContextMenuRowAvailable("copyMedia", state), false);
    assert.equal(isNodeFlowContextMenuRowAvailable("copy", state), true);
    assert.equal(isNodeFlowContextMenuRowAvailable("delete", state), true);
  }
});

test("pane rows follow clipboard/history availability", () => {
  const pane: NodeFlowContextMenuAvailabilityState = {
    canPaste: false,
    canUndo: false,
    canRedo: false,
  };
  assert.equal(isNodeFlowContextMenuRowAvailable("upload", pane), true);
  assert.equal(isNodeFlowContextMenuRowAvailable("assets", pane), true);
  assert.equal(isNodeFlowContextMenuRowAvailable("add", pane), true);
  assert.equal(isNodeFlowContextMenuRowAvailable("tools", pane), false);
  assert.equal(isNodeFlowContextMenuRowAvailable("undo", pane), false);
  assert.equal(isNodeFlowContextMenuRowAvailable("redo", pane), false);
  assert.equal(isNodeFlowContextMenuRowAvailable("paste", pane), false);
  assert.equal(isNodeFlowContextMenuRowAvailable("undo", { ...pane, canUndo: true }), true);
  assert.equal(isNodeFlowContextMenuRowAvailable("redo", { ...pane, canRedo: true }), true);
  assert.equal(isNodeFlowContextMenuRowAvailable("paste", { ...pane, canPaste: true }), true);
});
