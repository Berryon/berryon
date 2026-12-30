import assert from "node:assert/strict";
import test from "node:test";
import { nodeFlowVideoDraftSchema } from "@repo/shared";
import { exportedClipVideoDraft } from "./node-flow-playlist-host";

test("a clip of any exported length gets a draft the canvas accepts", () => {
  for (const [seconds, duration] of [
    [0.2, 1],
    [12.4, 12],
    [45.49, 45],
    [45.5, 45],
    [180, 45],
  ]) {
    const draft = nodeFlowVideoDraftSchema.parse(exportedClipVideoDraft(seconds));
    assert.equal(draft.duration, duration);
  }
});
