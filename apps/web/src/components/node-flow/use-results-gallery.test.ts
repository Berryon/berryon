import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowMedia } from "@repo/shared";
import { createResultsGallerySession } from "./use-results-gallery";

type Dimensions = { width: number; height: number };
const media = (id: string, measured = true): NodeFlowMedia => ({
  id,
  url: `https://example.com/${id}.png`,
  ...(measured && { width: 640, height: 360 }),
});
const batches = [
  { runId: "new", media: [media("new-image")] },
  { runId: "old", media: [media("old-first"), media("old-second")] },
];
interface Snapshot {
  committed: string;
  preview: string | null;
  dimensions: Dimensions;
}

function harness(preview: string | null = null) {
  let state: Snapshot = {
    committed: "new-image",
    preview,
    dimensions: { width: 442, height: 250 },
  };
  const indices: number[] = [];
  const restores: { nodeId: string; snapshot: Snapshot }[] = [];
  const previews: { nodeId: string; mediaId: string; dimensions?: Dimensions }[] = [];
  const closes: string[] = [];
  const probes: { resolve: (dimensions: Dimensions) => void; cancelled: boolean }[] = [];
  let acceptsSelection = true;
  let acceptsPreview = true;
  const session = createResultsGallerySession<Snapshot>({
    index: (index) => indices.push(index),
    restore: (nodeId, snapshot) => {
      restores.push({ nodeId, snapshot });
      if (state.committed === snapshot.committed) state = structuredClone(snapshot);
    },
    preview: (nodeId, result, dimensions) => {
      previews.push({ nodeId, mediaId: result.media.id, dimensions });
      if (!acceptsPreview) return false;
      state.preview = result.media.id;
      if (dimensions) state.dimensions = dimensions;
      return true;
    },
    select: (_nodeId, result) => {
      if (!acceptsSelection) return false;
      state.committed = result.media.id;
      state.preview = null;
      return true;
    },
    close: (nodeId) => closes.push(nodeId),
    probe: (_media, resolve) => {
      const probe = { resolve, cancelled: false };
      probes.push(probe);
      return () => {
        probe.cancelled = true;
      };
    },
  });
  const input = (open = true, overrides = {}) => ({
    nodeId: "owner",
    open,
    mediaKey: state.committed,
    committedUrl: media(state.committed).url,
    displayUrl: media(state.preview ?? state.committed).url,
    preview: state.preview
      ? { runId: state.preview.startsWith("old-") ? "old" : "new", mediaId: state.preview }
      : undefined,
    batches,
    capture: () => structuredClone(state),
    ...overrides,
  });
  return {
    session,
    input,
    indices,
    restores,
    previews,
    closes,
    probes,
    state: () => state,
    commit: (id: string) => {
      state.committed = id;
      state.preview = null;
    },
    undoPreview: () => {
      state.preview = null;
    },
    acceptSelection: (value: boolean) => {
      acceptsSelection = value;
    },
    acceptPreview: (value: boolean) => {
      acceptsPreview = value;
    },
  };
}

test("open -> batch click -> ordinary close restores the exact pre-open preview/geometry", () => {
  const h = harness();
  const baseline = structuredClone(h.state());
  h.session.sync(h.input());
  h.session.goToBatch(1);
  assert.deepEqual(h.indices, [1]);
  assert.equal(h.state().preview, "old-first");
  h.session.sync(h.input());
  h.session.sync(h.input(false));
  assert.deepEqual(h.state(), baseline);
  assert.deepEqual(h.indices, [1, 0]);
  assert.equal(h.restores.length, 1);
});

test("opening uses exact display URL; unmatched display falls back newest without previewing", () => {
  const h = harness("old-second");
  h.session.sync(h.input());
  assert.deepEqual(h.indices, [1]);
  assert.equal(h.previews.length, 0);
  h.session.sync(h.input(false));
  h.session.sync(h.input(true, { displayUrl: "https://example.com/old-second.png?different=1" }));
  assert.equal(h.indices.at(-1), 0);
  assert.equal(h.previews.length, 0);
});

test("a persisted preview after reload becomes the next open/close baseline", () => {
  const h = harness("old-second");
  const baseline = structuredClone(h.state());
  h.session.sync(h.input(false));
  assert.equal(h.restores.length, 0);
  h.session.sync(h.input());
  assert.equal(h.indices.at(-1), 1);
  h.session.goToBatch(0);
  h.session.sync(h.input(false));
  assert.deepEqual(h.state(), baseline);
  h.session.sync(h.input());
  assert.equal(h.indices.at(-1), 1);
});

test("accepted Select discards snapshot before close; rejection keeps the session restorable", () => {
  const h = harness();
  h.session.sync(h.input());
  h.session.goToBatch(1);
  h.acceptSelection(false);
  assert.equal(h.session.select({ runId: "old", media: media("old-second") }), false);
  assert.equal(h.closes.length, 0);
  h.acceptSelection(true);
  assert.equal(h.session.select({ runId: "old", media: media("old-second") }), true);
  h.session.sync(h.input(false));
  assert.equal(h.restores.length, 0);
  assert.equal(h.state().committed, "old-second");
  assert.deepEqual(h.closes, ["owner"]);

  const rejected = harness();
  rejected.session.sync(rejected.input());
  rejected.session.goToBatch(1);
  rejected.acceptSelection(false);
  rejected.session.select({ runId: "old", media: media("old-second") });
  rejected.session.sync(rejected.input(false));
  assert.equal(rejected.state().preview, null);
  assert.equal(rejected.restores.length, 1);
});

test("late CDN dimensions cannot overwrite a later batch, normal close, or Select", () => {
  const h = harness();
  const unknown = batches.map((batch) => ({
    ...batch,
    media: batch.media.map((item) => media(item.id, false)),
  }));
  h.session.sync(h.input(true, { batches: unknown }));
  h.session.goToBatch(1);
  const old = h.probes[0];
  assert.equal(h.previews[0].dimensions, undefined);
  h.session.goToBatch(0);
  assert.equal(old.cancelled, true);
  old.resolve({ width: 1, height: 900 });
  assert.equal(h.previews.length, 2);
  h.probes[1].resolve({ width: 900, height: 500 });
  assert.equal(h.previews.length, 3);
  h.session.sync(h.input(false));
  h.probes[1].resolve({ width: 1, height: 900 });
  assert.equal(h.previews.length, 3);
  h.session.sync(h.input(true, { batches: unknown }));
  h.session.goToBatch(1);
  const selectedProbe = h.probes.at(-1);
  h.session.select({ runId: "old", media: media("old-second") });
  const beforeLate = h.previews.length;
  selectedProbe?.resolve({ width: 1, height: 900 });
  assert.equal(h.previews.length, beforeLate);
});

test("refreshing data keeps numeric index and original snapshot while open", () => {
  const h = harness();
  const baseline = structuredClone(h.state());
  h.session.sync(h.input());
  h.session.goToBatch(1);
  const updated = [{ runId: "newest", media: [media("newest-image")] }, ...batches];
  h.session.sync(h.input(true, { batches: updated }));
  assert.deepEqual(h.indices, [1]);
  h.session.goToBatch(1);
  assert.equal(h.previews.at(-1)?.mediaId, "new-image");
  h.session.sync(h.input(false, { batches: updated }));
  assert.deepEqual(h.state(), baseline);
});

test("committed media change invalidates pending probes and abandons the old baseline", () => {
  const h = harness();
  h.session.sync(
    h.input(true, { batches: [batches[0], { runId: "old", media: [media("old-first", false)] }] }),
  );
  h.session.goToBatch(1);
  assert.deepEqual(h.indices, [1]);
  h.commit("external-selection");
  h.session.sync(h.input());
  const beforeLate = h.previews.length;
  h.probes[0].resolve({ width: 100, height: 900 });
  assert.equal(h.previews.length, beforeLate);
  h.session.sync(h.input(false));
  assert.equal(h.restores.length, 0);
  assert.equal(h.state().committed, "external-selection");
});

test("unmount restores owner and cancels probes; switching node restores the previous owner", () => {
  const h = harness();
  h.session.sync(
    h.input(true, { batches: [{ runId: "old", media: [media("old-first", false)] }] }),
  );
  h.session.goToBatch(0);
  h.session.dispose();
  assert.equal(h.restores[0].nodeId, "owner");
  assert.deepEqual(h.closes, ["owner"]);
  h.probes[0].resolve({ width: 1, height: 900 });
  assert.equal(h.previews.length, 1);
  h.session.dispose();
  assert.equal(h.restores.length, 1);

  const switched = harness();
  switched.session.sync(switched.input());
  switched.session.goToBatch(1);
  switched.session.sync(switched.input(true, { nodeId: "another-owner" }));
  assert.equal(switched.restores[0].nodeId, "owner");
  switched.session.sync(switched.input(false, { nodeId: "another-owner" }));
  assert.equal(switched.restores[1].nodeId, "another-owner");
});

test("a rejected preview still changes batch index and never starts a dimension probe", () => {
  const h = harness();
  h.acceptPreview(false);
  h.session.sync(
    h.input(true, { batches: [{ runId: "old", media: [media("old-first", false)] }] }),
  );
  h.session.goToBatch(0);
  assert.equal(h.probes.length, 0);
  assert.equal(h.previews.length, 1);
  h.session.goToBatch(-1);
  h.session.goToBatch(1.5);
  assert.equal(h.previews.length, 1);
});

test("Undo of an unmeasured preview invalidates its late dimensions while committed media stays unchanged", () => {
  const h = harness();
  const unknown = [{ runId: "old", media: [media("old-first", false)] }];
  h.session.sync(h.input(true, { batches: unknown }));
  h.session.goToBatch(0);
  h.session.sync(h.input(true, { batches: unknown }));
  const committed = h.state().committed;
  h.undoPreview();
  h.session.sync(h.input(true, { batches: unknown }));
  assert.equal(h.state().committed, committed);
  assert.equal(h.probes[0].cancelled, true);
  h.probes[0].resolve({ width: 100, height: 900 });
  assert.equal(h.previews.length, 1);
  assert.equal(h.state().preview, null);
});

test("cached dimensions wait for the first own-preview sync, then apply once", () => {
  const h = harness();
  const unknown = [{ runId: "old", media: [media("old-first", false)] }];
  h.session.sync(h.input(true, { batches: unknown }));
  h.session.goToBatch(0);
  h.probes[0].resolve({ width: 900, height: 500 });
  assert.equal(h.previews.length, 1);
  h.session.sync(h.input(true, { batches: unknown }));
  assert.equal(h.previews.length, 2);
  assert.deepEqual(h.previews[1].dimensions, { width: 900, height: 500 });
  h.probes[0].resolve({ width: 1, height: 900 });
  assert.equal(h.previews.length, 2);
  h.session.sync(h.input(false, { batches: unknown }));
  assert.equal(h.state().preview, null);
});

test("an Undo before the first echo discards buffered dimensions instead of resurrecting the preview", () => {
  const h = harness();
  const unknown = [{ runId: "old", media: [media("old-first", false)] }];
  h.session.sync(h.input(true, { batches: unknown }));
  h.session.goToBatch(0);
  h.probes[0].resolve({ width: 900, height: 500 });
  h.undoPreview();
  h.session.sync(h.input(true, { batches: unknown }));
  h.probes[0].resolve({ width: 900, height: 500 });
  assert.equal(h.previews.length, 1);
  assert.equal(h.state().preview, null);
});

test("the first ordinary preview echo permits a later probe, but a same-URL different preview invalidates it", () => {
  const h = harness();
  const unknown = [{ runId: "old", media: [media("old-first", false)] }];
  h.session.sync(h.input(true, { batches: unknown }));
  h.session.goToBatch(0);
  h.session.sync(h.input(true, { batches: unknown }));
  assert.equal(h.probes[0].cancelled, false);
  h.probes[0].resolve({ width: 900, height: 500 });
  assert.equal(h.previews.length, 2);

  h.session.goToBatch(0);
  h.session.sync(h.input(true, { batches: unknown }));
  h.session.sync(
    h.input(true, {
      batches: unknown,
      preview: { runId: "another-run", mediaId: "old-first" },
    }),
  );
  h.probes[1].resolve({ width: 1, height: 900 });
  assert.equal(h.previews.length, 3);
});
