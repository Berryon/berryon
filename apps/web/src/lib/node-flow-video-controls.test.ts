import assert from "node:assert/strict";
import test from "node:test";
import {
  formatNodeFlowVideoTime,
  getNodeFlowVideoProgressPercent,
  initialNodeFlowVideoControlState,
  nodeFlowVideoKeyboardAction,
  reduceNodeFlowVideoControl,
} from "./node-flow-video-controls.ts";
import {
  NODE_FLOW_VIDEO_SEEK_STEP_LARGE_SECONDS,
  NODE_FLOW_VIDEO_SEEK_STEP_SECONDS,
  NODE_FLOW_VIDEO_VOLUME_STEP,
  type NodeFlowVideoControlState,
} from "./node-flow-video-controls-types.ts";

function state(overrides: Partial<NodeFlowVideoControlState> = {}): NodeFlowVideoControlState {
  return { playing: false, currentTime: 0, duration: 0, muted: true, volume: 1, ...overrides };
}

test("initial state is paused at zero, unmuted defaults off (muted true)", () => {
  assert.deepEqual(initialNodeFlowVideoControlState(), {
    playing: false,
    currentTime: 0,
    duration: 0,
    muted: true,
    volume: 1,
  });
  assert.notEqual(initialNodeFlowVideoControlState(), initialNodeFlowVideoControlState());
});

test("play, pause and toggle only change playing", () => {
  const paused = state({ currentTime: 3, duration: 12, muted: false });
  assert.deepEqual(reduceNodeFlowVideoControl(paused, { type: "play" }), {
    playing: true,
    currentTime: 3,
    duration: 12,
    muted: false,
    volume: 1,
  });
  const playing = state({ playing: true, currentTime: 3, duration: 12 });
  assert.deepEqual(reduceNodeFlowVideoControl(playing, { type: "pause" }), {
    playing: false,
    currentTime: 3,
    duration: 12,
    muted: true,
    volume: 1,
  });
  assert.deepEqual(reduceNodeFlowVideoControl(paused, { type: "toggle" }).playing, true);
  assert.deepEqual(reduceNodeFlowVideoControl(playing, { type: "toggle" }).playing, false);
});

test("time action clamps currentTime into [0, duration] and stores the duration", () => {
  assert.deepEqual(
    reduceNodeFlowVideoControl(state(), { type: "time", currentTime: 4, duration: 10 }),
    { playing: false, currentTime: 4, duration: 10, muted: true, volume: 1 },
  );
  assert.equal(
    reduceNodeFlowVideoControl(state({ duration: 10 }), { type: "time", currentTime: -3 })
      .currentTime,
    0,
  );
  assert.equal(
    reduceNodeFlowVideoControl(state({ duration: 10 }), { type: "time", currentTime: 25 })
      .currentTime,
    10,
  );
  assert.equal(
    reduceNodeFlowVideoControl(state({ duration: 10 }), {
      type: "time",
      currentTime: Number.NaN,
    }).currentTime,
    0,
  );
});

test("invalid or non-positive durations behave as zero for time actions", () => {
  for (const duration of [Number.NaN, Number.POSITIVE_INFINITY, 0, -5]) {
    const next = reduceNodeFlowVideoControl(state(), {
      type: "time",
      currentTime: 6,
      duration,
    });
    assert.equal(next.duration, 0);
    assert.equal(next.currentTime, 0);
  }
  const fromInvalidState = reduceNodeFlowVideoControl(
    state({ currentTime: 6, duration: Number.NaN }),
    { type: "time", currentTime: 6 },
  );
  assert.equal(fromInvalidState.duration, 0);
  assert.equal(fromInvalidState.currentTime, 0);
});

test("time without an explicit duration keeps the existing (normalized) duration", () => {
  const next = reduceNodeFlowVideoControl(state({ duration: 10 }), {
    type: "time",
    currentTime: 11,
  });
  assert.equal(next.duration, 10);
  assert.equal(next.currentTime, 10);
});

test("seekTo clamps in both directions and preserves playing/muted", () => {
  const base = state({ playing: true, duration: 20, muted: false, currentTime: 5 });
  assert.deepEqual(reduceNodeFlowVideoControl(base, { type: "seekTo", time: 12 }), {
    playing: true,
    currentTime: 12,
    duration: 20,
    muted: false,
    volume: 1,
  });
  assert.equal(reduceNodeFlowVideoControl(base, { type: "seekTo", time: -4 }).currentTime, 0);
  assert.equal(reduceNodeFlowVideoControl(base, { type: "seekTo", time: 99 }).currentTime, 20);
  assert.equal(
    reduceNodeFlowVideoControl(base, { type: "seekTo", time: Number.NaN }).currentTime,
    0,
  );
});

test("seekBy adds delta seconds and clamps the result", () => {
  const base = state({ currentTime: 10, duration: 20 });
  assert.equal(reduceNodeFlowVideoControl(base, { type: "seekBy", delta: 5 }).currentTime, 15);
  assert.equal(reduceNodeFlowVideoControl(base, { type: "seekBy", delta: -15 }).currentTime, 0);
  assert.equal(reduceNodeFlowVideoControl(base, { type: "seekBy", delta: 30 }).currentTime, 20);
  assert.equal(
    reduceNodeFlowVideoControl(state({ duration: 20 }), { type: "seekBy", delta: 7 }).currentTime,
    7,
  );
  assert.equal(
    reduceNodeFlowVideoControl(base, { type: "seekBy", delta: Number.NaN }).currentTime,
    10,
  );
  assert.equal(
    reduceNodeFlowVideoControl(state({ currentTime: Number.NaN, duration: 20 }), {
      type: "seekBy",
      delta: 3,
    }).currentTime,
    3,
  );
});

test("setVolume clamps to 0..1 and derives muted from zero volume", () => {
  const base = state({ playing: true, currentTime: 8, duration: 30, muted: false });
  assert.deepEqual(reduceNodeFlowVideoControl(base, { type: "setVolume", volume: 0.35 }), {
    playing: true,
    currentTime: 8,
    duration: 30,
    muted: false,
    volume: 0.35,
  });
  const zero = reduceNodeFlowVideoControl(base, { type: "setVolume", volume: 0 });
  assert.equal(zero.volume, 0);
  assert.equal(zero.muted, true);
  const raised = reduceNodeFlowVideoControl(state({ muted: true, volume: 0 }), {
    type: "setVolume",
    volume: 0.8,
  });
  assert.equal(raised.volume, 0.8);
  assert.equal(raised.muted, false);
  assert.equal(reduceNodeFlowVideoControl(base, { type: "setVolume", volume: 3 }).volume, 1);
  assert.equal(reduceNodeFlowVideoControl(base, { type: "setVolume", volume: -1 }).volume, 0);
  assert.equal(
    reduceNodeFlowVideoControl(base, { type: "setVolume", volume: Number.NaN }).volume,
    0,
  );
  assert.equal(
    reduceNodeFlowVideoControl(base, { type: "setVolume", volume: Number.POSITIVE_INFINITY })
      .volume,
    1,
  );
  assert.equal(
    reduceNodeFlowVideoControl(base, { type: "setVolume", volume: Number.NEGATIVE_INFINITY })
      .volume,
    0,
  );
});

test("setMuted changes only muted", () => {
  const base = state({ playing: true, currentTime: 8, duration: 30, muted: false });
  assert.deepEqual(reduceNodeFlowVideoControl(base, { type: "setMuted", muted: true }), {
    playing: true,
    currentTime: 8,
    duration: 30,
    muted: true,
    volume: 1,
  });
});

test("formatNodeFlowVideoTime covers m:ss, h:mm:ss and invalid input", () => {
  assert.equal(formatNodeFlowVideoTime(0), "0:00");
  assert.equal(formatNodeFlowVideoTime(0.9), "0:00");
  assert.equal(formatNodeFlowVideoTime(59), "0:59");
  assert.equal(formatNodeFlowVideoTime(59.9), "0:59");
  assert.equal(formatNodeFlowVideoTime(60), "1:00");
  assert.equal(formatNodeFlowVideoTime(61.9), "1:01");
  assert.equal(formatNodeFlowVideoTime(599), "9:59");
  assert.equal(formatNodeFlowVideoTime(3599), "59:59");
  assert.equal(formatNodeFlowVideoTime(3599.9), "59:59");
  assert.equal(formatNodeFlowVideoTime(3600), "1:00:00");
  assert.equal(formatNodeFlowVideoTime(3661), "1:01:01");
  assert.equal(formatNodeFlowVideoTime(36_000), "10:00:00");
  assert.equal(formatNodeFlowVideoTime(Number.NaN), "0:00");
  assert.equal(formatNodeFlowVideoTime(Number.POSITIVE_INFINITY), "0:00");
  assert.equal(formatNodeFlowVideoTime(-1), "0:00");
});

test("keyboard mapping handles Space, arrows and the exported step sizes", () => {
  const base = state({ duration: 40, currentTime: 20 });
  assert.deepEqual(nodeFlowVideoKeyboardAction(" ", base), { type: "toggle" });
  assert.deepEqual(nodeFlowVideoKeyboardAction("Space", base), { type: "toggle" });
  assert.deepEqual(nodeFlowVideoKeyboardAction("ArrowLeft", base), {
    type: "seekBy",
    delta: -NODE_FLOW_VIDEO_SEEK_STEP_SECONDS,
  });
  assert.deepEqual(nodeFlowVideoKeyboardAction("ArrowRight", base), {
    type: "seekBy",
    delta: NODE_FLOW_VIDEO_SEEK_STEP_SECONDS,
  });
  assert.equal(NODE_FLOW_VIDEO_SEEK_STEP_SECONDS, 5);
  assert.equal(NODE_FLOW_VIDEO_SEEK_STEP_LARGE_SECONDS, 10);
  assert.equal(NODE_FLOW_VIDEO_VOLUME_STEP, 0.1);
  assert.deepEqual(nodeFlowVideoKeyboardAction("Shift+ArrowUp", base), {
    type: "setVolume",
    volume: 1.1,
  });
  assert.deepEqual(nodeFlowVideoKeyboardAction("Shift+ArrowDown", base), {
    type: "setVolume",
    volume: 0.9,
  });
});

test("keyboard mapping handles Shift-combo seek keys and ignores Enter/other keys", () => {
  const base = state({ duration: 40, currentTime: 20 });
  assert.deepEqual(nodeFlowVideoKeyboardAction("Shift+ArrowLeft", base), {
    type: "seekBy",
    delta: -10,
  });
  assert.deepEqual(nodeFlowVideoKeyboardAction("Shift+ArrowRight", base), {
    type: "seekBy",
    delta: 10,
  });
  for (const key of ["Enter", "Escape", "Tab", "ArrowUp", "ArrowDown", "k", ""]) {
    assert.equal(nodeFlowVideoKeyboardAction(key, base), null);
  }
});

test("keyboard mapping toggles mute from the current state for m/M", () => {
  assert.deepEqual(nodeFlowVideoKeyboardAction("m", state({ muted: true })), {
    type: "setMuted",
    muted: false,
  });
  assert.deepEqual(nodeFlowVideoKeyboardAction("M", state({ muted: true })), {
    type: "setMuted",
    muted: false,
  });
  assert.deepEqual(nodeFlowVideoKeyboardAction("m", state({ muted: false })), {
    type: "setMuted",
    muted: true,
  });
});

test("keyboard actions compose with the reducer into playback state", () => {
  let current = state({ duration: 20, currentTime: 19, muted: true });
  const key = (value: string) => {
    const action = nodeFlowVideoKeyboardAction(value, current);
    if (!action) throw new Error(`expected a keyboard action for ${value}`);
    current = reduceNodeFlowVideoControl(current, action);
  };
  key(" ");
  assert.equal(current.playing, true);
  key("Shift+ArrowRight");
  assert.equal(current.currentTime, 20);
  key(" ");
  assert.equal(current.playing, false);
  key("ArrowLeft");
  assert.equal(current.currentTime, 15);
  key("Shift+ArrowLeft");
  assert.equal(current.currentTime, 5);
  key("m");
  assert.equal(current.muted, false);
  current = state({ volume: 1, muted: false });
  key("Shift+ArrowDown");
  assert.equal(current.volume, 0.9);
  key("Shift+ArrowUp");
  assert.equal(current.volume, 1);
});

test("repeated volume steps reach exactly zero and mute, then climb back", () => {
  let current = state({ volume: 1, muted: false });
  const press = (value: string) => {
    const action = nodeFlowVideoKeyboardAction(value, current);
    if (!action) throw new Error(`expected a keyboard action for ${value}`);
    current = reduceNodeFlowVideoControl(current, action);
  };
  for (let step = 0; step < 10; step += 1) press("Shift+ArrowDown");
  assert.equal(current.volume, 0);
  assert.equal(current.muted, true);
  press("Shift+ArrowDown");
  assert.equal(current.volume, 0);
  for (let step = 0; step < 10; step += 1) press("Shift+ArrowUp");
  assert.equal(current.volume, 1);
  assert.equal(current.muted, false);
  assert.equal(
    reduceNodeFlowVideoControl(current, { type: "setVolume", volume: 0.7000000000000001 }).volume,
    0.7,
  );
});

test("progress percent is clamped to 0..100 and invalid durations report 0", () => {
  assert.equal(getNodeFlowVideoProgressPercent(state({ currentTime: 0, duration: 10 })), 0);
  assert.equal(getNodeFlowVideoProgressPercent(state({ currentTime: 5, duration: 10 })), 50);
  assert.equal(getNodeFlowVideoProgressPercent(state({ currentTime: 10, duration: 10 })), 100);
  assert.equal(getNodeFlowVideoProgressPercent(state({ currentTime: 99, duration: 10 })), 100);
  assert.equal(getNodeFlowVideoProgressPercent(state({ currentTime: -5, duration: 10 })), 0);
  assert.equal(
    getNodeFlowVideoProgressPercent(state({ currentTime: Number.NaN, duration: 10 })),
    0,
  );
  for (const duration of [0, -4, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(getNodeFlowVideoProgressPercent(state({ currentTime: 5, duration })), 0);
  }
  const third = getNodeFlowVideoProgressPercent(state({ currentTime: 1, duration: 3 }));
  assert.ok(Math.abs(third - 100 / 3) < 1e-9);
});

test("reducer does not mutate the input state", () => {
  const frozen = Object.freeze(
    state({ playing: false, currentTime: 4, duration: 12, muted: true }),
  );
  const snapshot = structuredClone(frozen);
  const actions = [
    { type: "play" },
    { type: "pause" },
    { type: "toggle" },
    { type: "time", currentTime: 99 },
    { type: "seekBy", delta: -9 },
    { type: "seekTo", time: 3 },
    { type: "setMuted", muted: false },
  ] as const;
  for (const action of actions) {
    const next = reduceNodeFlowVideoControl(frozen, action);
    assert.notEqual(next, frozen);
  }
  assert.deepEqual(frozen, snapshot);
});
