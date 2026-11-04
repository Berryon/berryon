import assert from "node:assert/strict";
import test from "node:test";
import {
  INITIAL_MEDIA_LOAD_RETRY,
  mediaLoadFailed,
  mediaLoadRetried,
  mediaLoadSucceeded,
  shouldShowPrimaryImageError,
} from "../../lib/media-load-error";
import { createPrimaryImageState, type PrimaryImageFrame } from "./primary-image-state";

const target = (id: string, variant = "200") => ({
  media: { id, url: `https://img.berryon.art/${id}.png` },
  src: `https://img.berryon.art/cdn-cgi/image/width=${variant}/${id}.png`,
});
function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function harness() {
  const changes: (readonly PrimaryImageFrame[])[] = [];
  const loads: {
    media: { id: string; url: string };
    dimensions: { width: number; height: number };
  }[] = [];
  const paints: { commit: () => void; cancelled: boolean }[] = [];
  const fades: { commit: () => void; cancelled: boolean }[] = [];
  const schedule = (jobs: typeof paints, commit: () => void) => {
    const job = { commit, cancelled: false };
    jobs.push(job);
    return () => {
      job.cancelled = true;
    };
  };
  const state = createPrimaryImageState(
    target("A"),
    {
      change: (frames) => changes.push(frames),
      load: (media, dimensions) => loads.push({ media, dimensions }),
    },
    {
      afterTwoFrames: (commit) => schedule(paints, commit),
      afterFade: (commit) => schedule(fades, commit),
    },
  );
  const pending = () => {
    const frame = state.getFrames().find((item) => item.phase === "pending");
    assert.ok(frame);
    return frame.requestId;
  };
  return { state, changes, loads, paints, fades, pending };
}

test("initial identical desired sync preserves the first current load and canonical identity", async () => {
  const h = harness();
  h.state.activate();
  h.state.desire(target("A"));
  let decoded = false;
  await h.state.load(0, { width: 200, height: 113 }, async () => {
    decoded = true;
  });
  assert.equal(h.loads.length, 1);
  assert.deepEqual(h.loads[0], {
    media: target("A").media,
    dimensions: { width: 200, height: 113 },
  });
  assert.equal(decoded, false);
  assert.equal(h.changes.length, 0);
  assert.equal(h.paints.length, 0);
});

test("pending reports dimensions before decode, commits only after paint, and cleans the previous frame", async () => {
  const h = harness();
  h.state.desire(target("A", "640"));
  const id = h.pending();
  const decode = deferred();
  const loading = h.state.load(id, { width: 640, height: 360 }, () => decode.promise);
  assert.deepEqual(h.loads[0].dimensions, { width: 640, height: 360 });
  assert.equal(h.paints.length, 0);
  assert.equal(h.state.getFrames()[0].src, target("A").src);
  decode.resolve();
  await loading;
  assert.equal(h.state.getFrames().at(-1)?.phase, "pending");
  h.paints[0].commit();
  assert.deepEqual(
    h.state.getFrames().map((item) => item.phase),
    ["previous", "current"],
  );
  assert.equal(h.state.getFrames()[1].src, target("A", "640").src);
  assert.deepEqual(h.state.getFrames()[1].media, target("A").media);
  h.fades[0].commit();
  assert.equal(h.state.getFrames().length, 1);
  assert.equal(h.state.getFrames()[0].phase, "current");
});

test("late load/decode/paint cannot replace the latest target, including A -> B -> A", async () => {
  const h = harness();
  h.state.desire(target("B"));
  const b = h.pending();
  const decodeB = deferred();
  const loadingB = h.state.load(b, { width: 500, height: 500 }, () => decodeB.promise);
  h.state.desire(target("A"));
  assert.equal(h.state.getFrames().length, 1);
  assert.equal(h.state.getFrames()[0].requestId, 0);
  decodeB.resolve();
  await loadingB;
  assert.equal(h.paints.length, 0);
  await h.state.load(b, { width: 1, height: 999 }, async () => {});
  assert.equal(h.loads.length, 1);

  h.state.desire(target("A", "640"));
  const a640 = h.pending();
  await h.state.load(a640, { width: 640, height: 360 }, async () => {
    throw new Error("decode unavailable");
  });
  h.state.desire(target("C"));
  assert.equal(h.paints[0].cancelled, true);
  h.paints[0].commit();
  h.state.error(a640);
  assert.equal(h.state.getFrames().at(-1)?.media.id, "C");
  assert.equal(h.state.getFrames()[0].media.id, "A");
});

test("failed variants retain the visible frame; failed new identities never report the old frame as a new success", async () => {
  const h = harness();
  h.state.desire(target("A", "640"));
  const a640 = h.pending();
  h.state.error(a640);
  assert.equal(h.state.getFrames().length, 1);
  assert.equal(h.state.getFrames()[0].src, target("A").src);
  await h.state.load(a640, { width: 640, height: 360 }, async () => {});
  assert.equal(h.loads.length, 0);
  h.state.desire(target("B"));
  h.state.error(h.pending());
  await h.state.load(0, { width: 200, height: 113 }, async () => {});
  assert.equal(h.loads.length, 0);
  assert.deepEqual(h.state.getFrames()[0].media, target("A").media);
});

test("unmount cancels paint/fade and rejects load or decode completion without publishing", async () => {
  const h = harness();
  h.state.desire(target("B"));
  const b = h.pending();
  const decode = deferred();
  const loading = h.state.load(b, { width: 200, height: 113 }, () => decode.promise);
  h.state.dispose();
  const before = h.changes.length;
  decode.resolve();
  await loading;
  await h.state.load(0, { width: 200, height: 113 }, async () => {});
  assert.equal(h.changes.length, before);
  assert.equal(h.loads.length, 1);
  assert.equal(h.paints.length, 0);

  const awaitingPaint = harness();
  awaitingPaint.state.desire(target("B"));
  await awaitingPaint.state.load(
    awaitingPaint.pending(),
    { width: 200, height: 113 },
    async () => {},
  );
  awaitingPaint.state.dispose();
  const beforePaint = awaitingPaint.changes.length;
  assert.equal(awaitingPaint.paints[0].cancelled, true);
  awaitingPaint.paints[0].commit();
  assert.equal(awaitingPaint.changes.length, beforePaint);

  const painted = harness();
  painted.state.desire(target("B"));
  await painted.state.load(painted.pending(), { width: 200, height: 113 }, async () => {});
  painted.paints[0].commit();
  const afterCommit = painted.changes.length;
  painted.state.dispose();
  assert.equal(painted.fades[0].cancelled, true);
  painted.fades[0].commit();
  assert.equal(painted.changes.length, afterCommit);
});

test("a failed current frame without a visible fallback reports the error and never reports a load", async () => {
  const h = harness();
  assert.equal(h.state.getFrames().length, 1);
  assert.equal(shouldShowPrimaryImageError(h.state.getFrames(), 0, new Set()), true);
  h.state.error(0);
  assert.equal(h.changes.length, 0);
  assert.equal(h.loads.length, 0);
  assert.equal(h.state.getFrames().length, 1);
  assert.equal(h.state.getFrames()[0].phase, "current");
  assert.deepEqual(h.state.getFrames()[0].media, target("A").media);
  // A late load event for the failed image must not be reported as a successful load.
  await h.state.load(0, { width: 640, height: 360 }, async () => {});
  assert.equal(h.loads.length, 0);
  assert.equal(shouldShowPrimaryImageError(h.state.getFrames(), 0, new Set()), true);
});

test("a failed variant is visible when the retained current frame never loaded", () => {
  const h = harness();
  h.state.error(0);
  h.state.desire(target("B"));
  const pending = h.state.getFrames().find((frame) => frame.phase === "pending");
  assert.ok(pending);
  assert.equal(
    shouldShowPrimaryImageError(h.state.getFrames(), pending.requestId, new Set()),
    true,
  );
  h.state.error(pending.requestId);
  assert.equal(h.state.getFrames().length, 1);
  assert.equal(h.state.getFrames()[0].media.id, "A");
});

test("a failed pending frame keeps the previous frame visible and shows no error", () => {
  const h = harness();
  h.state.desire(target("B"));
  const pending = h.state.getFrames().find((frame) => frame.phase === "pending");
  assert.ok(pending);
  assert.equal(
    shouldShowPrimaryImageError(h.state.getFrames(), pending.requestId, new Set([0])),
    false,
  );
  h.state.error(pending.requestId);
  assert.equal(h.changes.length, 2);
  const latest = h.changes.at(-1);
  assert.ok(latest);
  assert.equal(latest.length, 1);
  assert.equal(latest[0].phase, "current");
  assert.equal(latest[0].src, target("A").src);
  assert.equal(h.loads.length, 0);
});

test("retry remounts the same URL in a fresh state; success clears the error and reports geometry", async () => {
  const failedAttempt = harness();
  failedAttempt.state.error(0);
  const retried = mediaLoadRetried(mediaLoadFailed(INITIAL_MEDIA_LOAD_RETRY));
  assert.equal(shouldShowPrimaryImageError(failedAttempt.state.getFrames(), 0, new Set()), true);

  // The component keys the state machine by retry attempt, so retry remounts the same target.
  const retryAttempt = harness();
  await retryAttempt.state.load(0, { width: 200, height: 113 }, async () => {});
  assert.equal(retryAttempt.loads.length, 1);
  assert.deepEqual(retryAttempt.loads[0], {
    media: target("A").media,
    dimensions: { width: 200, height: 113 },
  });
  assert.equal(shouldShowPrimaryImageError(retryAttempt.state.getFrames(), 0, new Set([0])), false);
  assert.deepEqual(mediaLoadSucceeded(retried), { attempt: 1, failed: false });
  assert.equal(retryAttempt.state.getFrames().length, 1);
  assert.equal(retryAttempt.state.getFrames()[0].media.id, "A");
  assert.equal(retryAttempt.state.getFrames()[0].media.url, target("A").media.url);
});
