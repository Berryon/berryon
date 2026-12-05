import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { createTLStore, defaultShapeUtils, loadSnapshot } from "tldraw";

function hydrationHarness(failLoad = false) {
  const refs: Array<{ current: unknown }> = [];
  let cursor = 0;
  let loads = 0;
  let ready = 0;
  const effects: Array<() => void> = [];
  let isReadonly = false;
  let inRemoteMerge = false;
  let remoteLoads = 0;
  const editor = {
    store: {
      mergeRemoteChanges: (fn: () => void) => {
        inRemoteMerge = true;
        try {
          fn();
        } finally {
          inRemoteMerge = false;
        }
      },
    },
    history: { clear: () => {} },
    updateInstanceState: (patch: { isReadonly?: boolean }) => {
      if (typeof patch.isReadonly === "boolean") isReadonly = patch.isReadonly;
    },
  };
  const module = { exports: {} as { CanvasInner: (props: unknown) => void } };
  const code = transformSync(readFileSync(new URL("./canvas-inner.tsx", import.meta.url), "utf8"), {
    loader: "tsx",
    format: "cjs",
    jsx: "automatic",
    target: "es2022",
  }).code;
  runInNewContext(code, {
    module,
    console: { error: () => {} },
    window: { addEventListener: () => {}, removeEventListener: () => {} },
    require: (name: string) => {
      if (name === "react")
        return {
          useRef: (current: unknown) => {
            const index = cursor++;
            refs[index] ??= { current };
            return refs[index];
          },
          useState: (value: unknown) => {
            const index = cursor++;
            refs[index] ??= { current: value };
            return [
              refs[index].current,
              (next: unknown) => {
                refs[index].current = next;
              },
            ];
          },
          useCallback: (fn: unknown) => fn,
          useEffect: (fn: () => void) => effects.push(fn),
        };
      if (name === "react/jsx-runtime") return { jsx: () => null };
      if (name === "tldraw")
        return {
          useEditor: () => editor,
          loadSnapshot: () => {
            loads++;
            if (inRemoteMerge) remoteLoads++;
            if (failLoad) throw new Error("Invalid snapshot");
          },
        };
      if (name.includes("snapshot-migration"))
        return {
          removeTypographyShapesFromSnapshot: (snapshot: unknown) => ({
            snapshot,
            removedCount: 0,
          }),
        };
      if (name.includes("canvas-migration")) return { migrateVideoShapes: () => {} };
      if (name.includes("canvas-selection")) return { clearCanvasSelection: () => {} };
      if (name.includes("use-agent-store"))
        return { useAgentStore: { getState: () => ({ setSelectedShapeInfo: () => {} }) } };
      return {};
    },
  });
  return {
    render(
      canvasData: unknown,
      extraProps?: {
        canvasRevision?: number;
        isRevalidatingCache?: boolean;
        appliedRevisionRef?: { current: number | null };
        isApplyingRemoteSnapshotRef?: { current: boolean };
      },
    ) {
      cursor = 0;
      module.exports.CanvasInner({
        canvasData,
        ...extraProps,
        onStarterSeedReady: () => {
          ready++;
        },
      });
      for (const effect of effects.splice(0)) effect();
    },
    loads: () => loads,
    remoteLoads: () => remoteLoads,
    ready: () => ready,
    isReadonly: () => isReadonly,
  };
}

test("first save of an empty canvas cannot replay an older snapshot over newer local edits", () => {
  const canvas = hydrationHarness();
  canvas.render(null);
  canvas.render({ document: { shapes: ["older saved shape"] } });
  assert.equal(canvas.loads(), 0);
});

test("existing canvas hydrates once and ignores later save response snapshots", () => {
  const canvas = hydrationHarness();
  canvas.render({ document: { shapes: ["initial shape"] } });
  canvas.render({ document: { shapes: ["old save response"] } });
  assert.equal(canvas.loads(), 1);
});

test("invalid snapshots reach the error boundary without allowing generation", () => {
  const canvas = hydrationHarness(true);
  const snapshot = { document: { shapes: ["invalid"] } };
  canvas.render(snapshot);
  assert.equal(canvas.ready(), 0);
  assert.throws(() => canvas.render(snapshot), /Failed to load canvas data/);
  assert.equal(canvas.loads(), 1);
});

test("own autosave advances appliedRevisionRef and never triggers a post-save reload", () => {
  const canvas = hydrationHarness();
  const appliedRevisionRef = { current: null as number | null };
  const isApplyingRemoteSnapshotRef = { current: false };
  canvas.render(
    { document: { shapes: ["v5"] } },
    {
      canvasRevision: 5,
      isRevalidatingCache: false,
      appliedRevisionRef,
      isApplyingRemoteSnapshotRef,
    },
  );
  assert.equal(canvas.loads(), 1);
  assert.equal(appliedRevisionRef.current, 5);
  assert.equal(canvas.isReadonly(), false);

  // Own autosave bumps appliedRevisionRef to 6 before query cache delivers revision 6
  appliedRevisionRef.current = 6;
  canvas.render(
    { document: { shapes: ["v6-self-saved"] } },
    {
      canvasRevision: 6,
      isRevalidatingCache: false,
      appliedRevisionRef,
      isApplyingRemoteSnapshotRef,
    },
  );
  assert.equal(canvas.loads(), 1, "own autosave must not call loadSnapshot again");
});

test("cached preview stays read-only until server arrives and then reconciles newer remote revision", () => {
  const canvas = hydrationHarness();
  const appliedRevisionRef = { current: null as number | null };
  const isApplyingRemoteSnapshotRef = { current: false };
  canvas.render(
    { document: { shapes: ["cached-v5"] } },
    {
      canvasRevision: 5,
      isRevalidatingCache: true,
      appliedRevisionRef,
      isApplyingRemoteSnapshotRef,
    },
  );
  assert.equal(canvas.loads(), 1);
  assert.equal(canvas.isReadonly(), true);

  // Server arrives with revision 7 from another device
  canvas.render(
    { document: { shapes: ["remote-v7"] } },
    {
      canvasRevision: 7,
      isRevalidatingCache: false,
      appliedRevisionRef,
      isApplyingRemoteSnapshotRef,
    },
  );
  assert.equal(canvas.loads(), 2);
  assert.equal(
    canvas.remoteLoads(),
    2,
    "both initial and reconciliation loadSnapshot must run inside mergeRemoteChanges",
  );
  assert.equal(appliedRevisionRef.current, 7);
  assert.equal(canvas.isReadonly(), false);
});

test("real tldraw store: mergeRemoteChanges(loadSnapshot) emits zero source:user events across async flush", async () => {
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) =>
    setTimeout(() => cb(Date.now()), 16)) as unknown as typeof requestAnimationFrame;
  globalThis.cancelAnimationFrame = ((id: number) =>
    clearTimeout(id)) as unknown as typeof cancelAnimationFrame;
  try {
    const pageId = "page:page";
    const baseRecords = [
      {
        id: "document:document" as never,
        typeName: "document",
        gridSize: 10,
        name: "",
        meta: {},
      } as never,
      {
        id: pageId as never,
        typeName: "page",
        name: "Page 1",
        index: "a1" as never,
        meta: {},
      } as never,
    ];
    const sourceStoreA = createTLStore({ shapeUtils: defaultShapeUtils });
    sourceStoreA.put(baseRecords);
    const snapA = { document: sourceStoreA.getStoreSnapshot("document") };

    const sourceStoreB = createTLStore({ shapeUtils: defaultShapeUtils });
    sourceStoreB.put([
      ...baseRecords,
      {
        id: "shape:remote-device-a" as never,
        typeName: "shape",
        type: "geo",
        x: 120,
        y: 240,
        rotation: 0,
        index: "a1" as never,
        parentId: pageId as never,
        isLocked: false,
        opacity: 1,
        props: {
          geo: "rectangle",
          w: 200,
          h: 120,
          dash: "draw",
          growY: 0,
          url: "",
          scale: 1,
          color: "black",
          labelColor: "black",
          fill: "none",
          size: "m",
          font: "draw",
          align: "middle",
          verticalAlign: "middle",
          richText: { type: "doc", content: [] },
        },
        meta: {},
      } as never,
    ]);
    const snapB = { document: sourceStoreB.getStoreSnapshot("document") };

    const targetStore = createTLStore({ shapeUtils: defaultShapeUtils });
    let userEventCount = 0;
    let userAddedIds: string[] = [];
    const unsubscribe = targetStore.listen(
      (entry) => {
        userEventCount += 1;
        userAddedIds.push(...Object.keys(entry.changes.added));
      },
      { source: "user", scope: "document" },
    );

    // 1. Initial cached load wrapped in mergeRemoteChanges
    targetStore.mergeRemoteChanges(() => {
      loadSnapshot(targetStore, snapA);
    });
    // Wait across multiple frames / timers to exercise throttleToNextFrame flush
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(
      userEventCount,
      0,
      "initial mergeRemoteChanges(loadSnapshot) must emit 0 source:user events",
    );

    // 2. Reconciliation with newer server snapshot wrapped in mergeRemoteChanges
    targetStore.mergeRemoteChanges(() => {
      loadSnapshot(targetStore, snapB);
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(
      userEventCount,
      0,
      "reconciliation mergeRemoteChanges(loadSnapshot) must emit 0 source:user events",
    );
    assert.ok(
      targetStore.get("shape:remote-device-a" as never),
      "newer remote shape must be present after reconciliation",
    );

    // 3. Subsequent real user edit IS captured with ONLY the newly edited record
    userAddedIds = [];
    targetStore.put([
      {
        id: "shape:local-user-edit" as never,
        typeName: "shape",
        type: "geo",
        x: 10,
        y: 20,
        rotation: 0,
        index: "a2" as never,
        parentId: pageId as never,
        isLocked: false,
        opacity: 1,
        props: {
          geo: "rectangle",
          w: 100,
          h: 100,
          dash: "draw",
          growY: 0,
          url: "",
          scale: 1,
          color: "black",
          labelColor: "black",
          fill: "none",
          size: "m",
          font: "draw",
          align: "middle",
          verticalAlign: "middle",
          richText: { type: "doc", content: [] },
        },
        meta: {},
      } as never,
    ]);
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(userEventCount, 1);
    assert.deepEqual(userAddedIds, ["shape:local-user-edit"]);

    unsubscribe();
  } finally {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancelRaf;
  }
});
