import assert from "node:assert/strict";
import test from "node:test";
import { videoWorkspaceExtension } from "./video-workspace-extension";

test("the workspace can load without a deployment gallery or progress renderer", () => {
  assert.equal(videoWorkspaceExtension.Gallery, undefined);
  assert.equal(videoWorkspaceExtension.renderProgress, undefined);
});
