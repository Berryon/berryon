import assert from "node:assert/strict";
import test from "node:test";
import type { TLAssetId, TLShapeId } from "tldraw";
import {
  type CanvasMediaTarget,
  type CanvasPlaybackSnapshot,
  createCanvasMediaSession,
} from "./canvas-media-session";

const target: CanvasMediaTarget = {
  shapeId: "shape:clip" as TLShapeId,
  assetId: "asset:clip" as TLAssetId,
  src: "https://example.test/clip.mp4",
  kind: "video",
  label: "Clip",
};
const snapshot: CanvasPlaybackSnapshot = {
  currentTime: 12,
  duration: 30,
  playing: true,
  muted: false,
  volume: 0.4,
};
function player(initial = snapshot) {
  let state = { ...initial };
  return {
    read: () => ({ ...state }),
    pause: () => {
      state.playing = false;
    },
    restore: (next: CanvasPlaybackSnapshot) => {
      state = { ...next };
    },
  };
}

test("beginPreview samples the current frame and sound before pausing all inline players", () => {
  const session = createCanvasMediaSession();
  const first = player();
  const other = player();
  session.register(target, first);
  session.register({ ...target, shapeId: "shape:other" as TLShapeId }, other);
  assert.deepEqual(session.beginPreview(target), snapshot);
  assert.equal(first.read().playing, false);
  assert.equal(other.read().playing, false);
});

test("opening an image also pauses inline video without starting playback", () => {
  const session = createCanvasMediaSession();
  const video = player();
  session.register(target, video);
  const initial = session.beginPreview({
    ...target,
    shapeId: "shape:image" as TLShapeId,
    kind: "image",
  });
  assert.equal(video.read().playing, false);
  assert.equal(initial.playing, false);
});

test("ending a preview restores the last frame paused with its sound settings", () => {
  const session = createCanvasMediaSession();
  const video = player();
  session.register(target, video);
  session.beginPreview(target);
  session.endPreview(target, { ...snapshot, currentTime: 18 });
  assert.deepEqual(video.read(), { ...snapshot, currentTime: 18, playing: false });
});

test("preview time survives inline unmount and remount", () => {
  const session = createCanvasMediaSession();
  const remove = session.register(target, player());
  session.beginPreview(target);
  remove();
  session.endPreview(target, { ...snapshot, currentTime: 18 });
  const remounted = player({ ...snapshot, currentTime: 0, playing: false });
  session.register(target, remounted);
  assert.deepEqual(remounted.read(), { ...snapshot, currentTime: 18, playing: false });
});

test("stale preview and cleanup cannot replace a newer resource on the same shape", () => {
  const session = createCanvasMediaSession();
  const removeOld = session.register(target, player());
  session.beginPreview(target);
  const replacement = {
    ...target,
    assetId: "asset:replacement" as TLAssetId,
    src: "https://example.test/new.mp4",
  };
  const next = player({ ...snapshot, currentTime: 3 });
  session.register(replacement, next);
  removeOld();
  session.endPreview(target, { ...snapshot, currentTime: 18 });
  assert.equal(session.beginPreview(replacement).currentTime, 3);
});

test("a stale cleanup for the same resource cannot unregister the new player", () => {
  const session = createCanvasMediaSession();
  const removeOld = session.register(target, player());
  const next = player();
  session.register(target, next);
  next.restore({ ...snapshot, currentTime: 7 });
  removeOld();
  assert.equal(session.beginPreview(target).currentTime, 7);
});

test("forget prevents a removed resource from being resurrected by preview close", () => {
  const session = createCanvasMediaSession();
  session.register(target, player());
  session.beginPreview(target);
  session.forget(target.shapeId);
  session.endPreview(target, snapshot);
  assert.equal(session.beginPreview(target).currentTime, 0);
});

test("clear stops playback and discards cached positions", () => {
  const session = createCanvasMediaSession();
  const video = player();
  session.register(target, video);
  session.clear();
  session.endPreview(target, snapshot);
  assert.equal(video.read().playing, false);
  assert.equal(session.beginPreview(target).currentTime, 0);
});

test("toolbar toggles the registered player without losing position or sound", () => {
  const session = createCanvasMediaSession();
  const video = player();
  const sibling = player();
  session.register(target, video);
  session.register({ ...target, shapeId: "shape:other" as TLShapeId }, sibling);
  session.togglePlayback(target);
  assert.deepEqual(video.read(), { ...snapshot, playing: false });
  session.togglePlayback(target);
  assert.deepEqual(video.read(), snapshot);
  assert.equal(sibling.read().playing, false);
});

test("exclusive playback is local to each canvas session", () => {
  const session = createCanvasMediaSession();
  const otherSession = createCanvasMediaSession();
  const active = player();
  const sibling = player();
  const unrelated = player();
  session.register(target, active);
  session.register({ ...target, shapeId: "shape:sibling" as TLShapeId }, sibling);
  otherSession.register(target, unrelated);
  session.pauseOthers(target);
  assert.equal(active.read().playing, true);
  assert.equal(sibling.read().playing, false);
  assert.equal(unrelated.read().playing, true);
});
