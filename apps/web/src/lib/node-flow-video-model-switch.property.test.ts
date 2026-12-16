import assert from "node:assert/strict";
import test from "node:test";
import {
  getVideoModelConfig,
  type NodeFlowVideoDraft,
  VIDEO_MODEL_LIST,
  type VideoModel,
} from "@repo/shared";
import fc from "fast-check";
import {
  getNodeFlowVideoAspectRatios,
  getNodeFlowVideoModes,
  resolveNodeFlowVideoSettings,
  switchNodeFlowVideoModel,
} from "./node-flow-video-settings";

const MODEL_IDS = VIDEO_MODEL_LIST.map((model) => model.id);

/** Any settings the source model's own controls can produce. */
const settingsArb = fc.constantFrom(...MODEL_IDS).chain((modelId) => {
  const model = getVideoModelConfig(modelId);
  return fc.constantFrom(...getNodeFlowVideoModes(modelId)).chain((mode) =>
    fc
      .record({
        aspectRatio: fc.constantFrom(...getNodeFlowVideoAspectRatios(modelId, mode)),
        duration: fc.constantFrom(...model.supportedDurations),
        resolution: model.supportedResolutions
          ? fc.constantFrom(...model.supportedResolutions)
          : fc.constant(undefined),
        audio: model.supportsAudio ? fc.boolean() : fc.constant(undefined),
      })
      .map(
        ({ aspectRatio, duration, resolution, audio }): NodeFlowVideoDraft => ({
          model: modelId,
          mode,
          aspectRatio,
          duration,
          ...(resolution && { resolution }),
          ...(audio !== undefined && { audio }),
        }),
      ),
  );
});

const inputsArb = fc.record({
  images: fc.integer({ min: 0, max: 4 }),
  clips: fc.integer({ min: 0, max: 2 }),
});

function isValidFor(settings: NodeFlowVideoDraft): boolean {
  try {
    resolveNodeFlowVideoSettings({ draft: { prompt: "", count: 1, video: settings } });
    return true;
  } catch {
    return false;
  }
}

test("a model switch never keeps a setting the new model does not support", () => {
  fc.assert(
    fc.property(settingsArb, fc.constantFrom(...MODEL_IDS), inputsArb, (current, next, inputs) => {
      const { settings } = switchNodeFlowVideoModel(current, next, inputs);
      const model = getVideoModelConfig(next);
      assert.equal(settings.model, next);
      assert.ok(isValidFor(settings), JSON.stringify({ current, next, settings }));
      assert.equal("audio" in settings, model.supportsAudio === true);
      assert.equal("resolution" in settings, Boolean(model.supportedResolutions?.length));
    }),
    { numRuns: 2000 },
  );
});

test("a model switch keeps every setting the new model supports", () => {
  fc.assert(
    fc.property(settingsArb, fc.constantFrom(...MODEL_IDS), inputsArb, (current, next, inputs) => {
      const { settings } = switchNodeFlowVideoModel(current, next, inputs);
      const model = getVideoModelConfig(next);
      const hasInputs = inputs.images + inputs.clips > 0;
      // Text-to-video with connected inputs can never run, so only that mode is re-derived.
      if (
        getNodeFlowVideoModes(next).includes(current.mode) &&
        !(current.mode === "text" && hasInputs) &&
        !(current.mode === "first-frame" && inputs.images > 1) &&
        !(current.mode === "start-end" && inputs.images > 2) &&
        !(inputs.clips && current.mode !== "reference")
      )
        assert.equal(settings.mode, current.mode);
      if (getNodeFlowVideoAspectRatios(next, settings.mode).includes(current.aspectRatio))
        assert.equal(settings.aspectRatio, current.aspectRatio);
      if (model.supportedDurations.includes(current.duration))
        assert.equal(settings.duration, current.duration);
      if (current.resolution && model.supportedResolutions?.includes(current.resolution))
        assert.equal(settings.resolution, current.resolution);
      if (model.supportsAudio && current.audio !== undefined)
        assert.equal(settings.audio, current.audio);
    }),
    { numRuns: 2000 },
  );
});

test("every setting that could not carry over is reported, and nothing else is", () => {
  fc.assert(
    fc.property(settingsArb, fc.constantFrom(...MODEL_IDS), inputsArb, (current, next, inputs) => {
      const { settings, changes } = switchNodeFlowVideoModel(current, next, inputs);
      const reported = new Map(changes.map((change) => [change.setting, change]));
      assert.equal(reported.size, changes.length, "one entry per setting");
      const restoredTextMode = current.mode === "text" && inputs.images + inputs.clips > 0;
      assert.equal(reported.has("mode"), settings.mode !== current.mode && !restoredTextMode);
      assert.equal(reported.has("aspectRatio"), settings.aspectRatio !== current.aspectRatio);
      assert.equal(reported.has("duration"), settings.duration !== current.duration);
      assert.equal(
        reported.has("resolution"),
        current.resolution !== undefined && settings.resolution !== current.resolution,
      );
      assert.equal(reported.has("audio"), current.audio === true && settings.audio === undefined);
      for (const change of changes) assert.notEqual(change.from, change.to);
    }),
    { numRuns: 2000 },
  );
});

test("G7: a detour through a text-only model restores first-frame for the connected image", () => {
  const start: NodeFlowVideoDraft = {
    model: "happywan-prime",
    mode: "first-frame",
    aspectRatio: "16:9",
    duration: 5,
    resolution: "720p",
    audio: true,
  };
  const inputs = { images: 1, clips: 0 };
  const textOnly = switchNodeFlowVideoModel(start, "seedance-2.5" as VideoModel, inputs);
  assert.equal(textOnly.settings.mode, "text");
  assert.deepEqual(
    textOnly.changes.find((change) => change.setting === "mode"),
    { setting: "mode", from: "first-frame", to: "text" },
  );
  const back = switchNodeFlowVideoModel(textOnly.settings, "seedance-2.0-fast", inputs);
  assert.equal(back.settings.mode, "first-frame");
  assert.equal(back.settings.aspectRatio, "16:9");
  assert.equal(back.settings.resolution, "720p");
  assert.equal(back.settings.duration, 5);
  assert.deepEqual(back.changes, []);
});

test("unsupported values move to the closest supported one", () => {
  const { settings, changes } = switchNodeFlowVideoModel(
    {
      model: "grok-imagine-video-1.5",
      mode: "first-frame",
      aspectRatio: "3:2",
      duration: 3,
      resolution: "1080p",
    },
    "veo-3.1-fast-generate-preview",
    { images: 1, clips: 0 },
  );
  assert.equal(settings.mode, "first-frame");
  assert.equal(settings.duration, 4);
  assert.equal(settings.aspectRatio, "16:9");
  assert.equal(settings.resolution, undefined);
  assert.deepEqual(changes.map((change) => change.setting).sort(), [
    "aspectRatio",
    "duration",
    "resolution",
  ]);
});

test("switching back to a two-frame model restores the connected end frame", () => {
  const inputs = { images: 2, clips: 0 };
  const start: NodeFlowVideoDraft = {
    model: "seedance-2.0",
    mode: "start-end",
    aspectRatio: "16:9",
    duration: 5,
  };
  const detour = switchNodeFlowVideoModel(start, "veo-3.1-fast-generate-preview", inputs);
  const back = switchNodeFlowVideoModel(detour.settings, start.model, inputs);
  assert.equal(back.settings.mode, "start-end");
});
