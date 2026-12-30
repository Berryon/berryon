import assert from "node:assert/strict";
import test from "node:test";
import { nodeFlowVideoDraftSchema } from "@repo/shared";
import fc from "fast-check";
import { exportedClipVideoDraft } from "./node-flow-playlist-host";

test("a clip of any exported length gets a draft the canvas accepts", () => {
  fc.assert(
    fc.property(fc.double({ min: 0.01, max: 3600, noNaN: true }), (seconds) => {
      const draft = nodeFlowVideoDraftSchema.parse(exportedClipVideoDraft(seconds));
      if (seconds >= 1 && seconds < 45.5) assert.equal(draft.duration, Math.round(seconds));
      if (seconds >= 45.5) assert.equal(draft.duration, 45);
    }),
  );
});
