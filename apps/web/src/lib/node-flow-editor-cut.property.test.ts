import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { buildNodeFlowEditorCut, secondsToFrames } from "./node-flow-editor-cut";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "./node-flow-timeline";

const FRAME_RATE = 30;

function planFromWindows(
  windows: Array<{ trimStart: number; trimEnd: number }>,
): NodeFlowTimelinePlan {
  return {
    shots: windows.map((window, index) => {
      const nodeId = `shot-${index}`;
      return {
        nodeId,
        title: `Shot ${index}`,
        mediaUrl: `https://cdn.test/${nodeId}.mp4`,
        sourceDuration: window.trimEnd,
        trimStart: window.trimStart,
        trimEnd: window.trimEnd,
        duration: window.trimEnd - window.trimStart,
        status: "succeeded",
        narration: "",
        voiceoverUrl: null,
        voiceoverName: null,
        shotSize: null,
        dialogue: "",
      };
    }),
    transition: "cut",
    totalSeconds: windows.reduce((total, window) => total + window.trimEnd - window.trimStart, 0),
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS },
    exportQuality: "1080p",
  };
}

test("editor cut timing is frame-exact with no drift, gaps, overlaps or total mismatch", () => {
  fc.assert(
    fc.property(
      fc.array(
        fc.record({
          trimStart: fc.double({ min: 0, max: 12, noNaN: true }),
          duration: fc.double({ min: 0.2, max: 20, noNaN: true }),
        }),
        { minLength: 1, maxLength: 20 },
      ),
      (windows) => {
        const windowsWithEnd = windows.map((window) => ({
          trimStart: window.trimStart,
          trimEnd: window.trimStart + window.duration,
        }));
        const cut = buildNodeFlowEditorCut(planFromWindows(windowsWithEnd));
        const expectedTotal = windowsWithEnd.reduce(
          (total, window) => total + window.trimEnd - window.trimStart,
          0,
        );
        assert.equal(cut.totalFrames, secondsToFrames(expectedTotal));
        assert.equal(cut.clips.length, windowsWithEnd.length);

        let cumulativeStart = 0;
        let previousOut = 0;
        cut.clips.forEach((clip, index) => {
          const window = windowsWithEnd[index];
          assert.ok(window);
          assert.equal(clip.timelineInFrames, previousOut, "no gaps or overlaps");
          assert.equal(clip.sourceInFrames, secondsToFrames(window.trimStart));
          assert.equal(
            clip.sourceOutFrames - clip.sourceInFrames,
            clip.timelineOutFrames - clip.timelineInFrames,
            "source length matches timeline length",
          );
          assert.ok(
            Math.abs(clip.timelineInFrames - cumulativeStart * FRAME_RATE) < 1,
            "boundary rounding stays within one frame",
          );
          previousOut = clip.timelineOutFrames;
          cumulativeStart += window.trimEnd - window.trimStart;
        });
        assert.equal(previousOut, cut.totalFrames);
      },
    ),
    { seed: 731, numRuns: 250 },
  );
});
