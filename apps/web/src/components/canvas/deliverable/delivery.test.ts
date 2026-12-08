import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import type { Editor, TLImageShape, TLShape, TLShapeId } from "tldraw";
import { collectPendingGenerationBindings } from "../generation-task-sync-utils";
import { deliveryFixture } from "./delivery.test.fixture";
import { buildDeliveryZip, fetchSlotFile } from "./delivery-export";
import { deliveryShapeId, observeDeliveryDeletion, reconcileDelivery } from "./delivery-frame";
import {
  canConfirmRedo,
  completeManifest,
  hasPendingDeliveryWork,
  isCurrentQuote,
  quoteSlotRedo,
} from "./delivery-state";

test("ZIP retry includes every accepted byte in slot order with the fetched MIME extension", async () => {
  const delivery = deliveryFixture("p", "complete");
  const types = ["image/webp", "image/jpeg", "image/png", "image/webp", "image/avif"];
  const fetchBlob = async (url: string) =>
    new Blob([url], { type: types[delivery.slots.findIndex((s) => s.artifact?.url === url)] });
  await assert.rejects(
    buildDeliveryZip(delivery, async () => {
      throw Error("offline");
    }),
  );
  const zip = await JSZip.loadAsync(
    await (await buildDeliveryZip(delivery, fetchBlob)).arrayBuffer(),
  );
  const names = [
    "hero-1.webp",
    "detail-1.jpg",
    "detail-2.png",
    "lifestyle-1.webp",
    "lifestyle-2.avif",
  ];
  assert.deepEqual(Object.keys(zip.files), names);
  for (const [i, name] of names.entries())
    assert.equal(await zip.file(name)?.async("string"), delivery.slots[i].artifact?.url);
  assert.equal(
    completeManifest({ ...delivery, manifest: [...delivery.manifest!].reverse() }),
    false,
  );
  assert.equal(
    completeManifest({ ...delivery, slots: delivery.slots.map(() => delivery.slots[0]) }),
    false,
  );
  const partial = deliveryFixture("p", "failed");
  assert.equal(completeManifest(partial), false);
  assert.equal((await fetchSlotFile(partial.slots[0].artifact!, fetchBlob)).fileName, names[0]);
});

test("one-slot confirmation binds scope, price and attempt; running redo retains its individual file", async () => {
  const pack = deliveryFixture("p", "failed");
  const slot = pack.slots[4];
  const quote = quoteSlotRedo(pack, slot)!;
  assert.deepEqual(quote, {
    projectId: "p",
    deliverableId: pack.deliverableId,
    slotKey: slot.slotKey,
    expectedAttempt: 1,
    listedMicroUsd: 4,
  });
  assert.ok(isCurrentQuote(pack, quote));
  const signed = {
    ...quote,
    quoteToken: "one-slot",
    microUsd: 6,
    expiresAt: new Date(10_000).toISOString(),
  };
  assert.ok(canConfirmRedo(pack, signed, 9_999));
  assert.equal(canConfirmRedo(pack, signed, 10_000), false);
  assert.equal(canConfirmRedo(pack, { ...signed, quoteToken: "" }, 1), false);
  for (const update of [{ microUsd: 5 }, { attempt: 2 }, { state: "running" as const }]) {
    assert.equal(
      isCurrentQuote(
        { ...pack, slots: [...pack.slots.slice(0, 4), { ...slot, ...update }] },
        quote,
      ),
      false,
    );
  }
  assert.equal(isCurrentQuote({ ...pack, projectId: "another" }, quote), false);
  const running = { ...pack.slots[0], state: "running" as const };
  assert.equal(quoteSlotRedo(pack, running), null);
  assert.equal(
    (await fetchSlotFile(running.artifact!, async () => new Blob(["old"], { type: "image/png" })))
      .fileName,
    "hero-1.png",
  );
});

function snapshotEditor(
  snapshot = { shapes: [] as TLShape[], meta: {} as Record<string, unknown> },
) {
  const shapes = new Map(snapshot.shapes.map((s) => [s.id, s]));
  let meta = snapshot.meta;
  const editor = {
    run: (fn: () => void) => fn(),
    getZoomLevel: () => 1,
    getViewportPageBounds: () => ({ x: 0, y: 0, w: 1000, h: 800 }),
    getCurrentPageShapes: () => [...shapes.values()],
    getCurrentPageId: () => "page:main",
    getShapePageBounds: () => undefined,
    getShape: (id: TLShapeId) => shapes.get(id),
    createAssets: () => {},
    createShape: (s: TLShape) => {
      assert.ok(!shapes.has(s.id));
      shapes.set(s.id, s);
    },
    updateShape: (s: TLShape) => {
      const old = shapes.get(s.id)!;
      shapes.set(s.id, { ...old, ...s, props: { ...old.props, ...s.props } } as TLShape);
    },
    getDocumentSettings: () => ({ meta }),
    updateDocumentSettings: (s: { meta: typeof meta }) => {
      meta = s.meta;
    },
  } as unknown as Editor;
  let deleted: (s: TLShape, source: "user") => void;
  Object.assign(editor, {
    sideEffects: {
      registerAfterDeleteHandler: (_type: string, cb: typeof deleted) => {
        deleted = cb;
      },
    },
  });
  observeDeliveryDeletion(editor, () => {});
  return {
    editor,
    shapes,
    remove: (id: TLShapeId) => {
      const s = shapes.get(id)!;
      shapes.delete(id);
      deleted(s, "user");
    },
    save: () => structuredClone({ shapes: [...shapes.values()], meta }),
  };
}

test("snapshot recovery preserves moved slots, user-deleted shapes, accepted replacements and frame identity", async () => {
  const { editor, shapes, remove, save } = snapshotEditor();
  const delivery = deliveryFixture("p", "partial");
  await reconcileDelivery(editor, delivery);
  const frame = deliveryShapeId(delivery.deliverableId);
  const ids = delivery.slots.map((s) => deliveryShapeId(delivery.deliverableId, s.slotKey));
  assert.deepEqual([...shapes.keys()], [frame, ...ids]);
  assert.ok(ids.every((id) => shapes.get(id)?.parentId === frame));
  const moved = shapes.get(ids[3])!;
  shapes.set(moved.id, { ...moved, x: 777, y: 555, parentId: "page:other" } as TLShape);
  remove(ids[1]);
  const second = snapshotEditor(save());
  const complete = deliveryFixture("p", "complete");
  await reconcileDelivery(second.editor, complete);
  assert.equal(second.shapes.size, 5);
  assert.equal(second.shapes.has(ids[1]), false);
  assert.equal(second.shapes.get(ids[3])?.x, 777);
  assert.equal(second.shapes.get(ids[3])?.parentId, "page:other");
  assert.equal(second.shapes.get(ids[3])?.meta.imageId, complete.slots[3].artifact?.assetId);
  assert.equal(await reconcileDelivery(second.editor, complete), false);
  const nextAttempt = {
    ...complete,
    slots: complete.slots.map((s, i) =>
      i === 3 ? { ...s, attempt: 2, taskId: "redo-task", state: "running" as const } : s,
    ),
  };
  await reconcileDelivery(second.editor, nextAttempt);
  const duringRedo = second.shapes.get(ids[3]);
  assert.equal(duringRedo?.meta.imageId, complete.slots[3].artifact?.assetId);
  assert.equal(duringRedo?.meta.taskId, "redo-task");
  assert.equal(await reconcileDelivery(second.editor, complete), false);
  assert.equal(second.shapes.get(ids[3]), duringRedo);
  await reconcileDelivery(second.editor, complete, true);
  assert.equal(second.shapes.size, 6);
  assert.equal(second.shapes.get(ids[1])?.meta.imageId, complete.slots[1].artifact?.assetId);
  assert.equal(await reconcileDelivery(snapshotEditor(second.save()).editor, complete), false);
  const pending = {
    ...shapes.get(ids[4])!,
    meta: {
      source: "generating",
      taskId: "66f1ee2f-1467-402c-8e65-a557776e7f02",
      deliverableId: delivery.deliverableId,
    },
  };
  assert.deepEqual(collectPendingGenerationBindings([pending]), []);
});

test("status polling follows active attempts even when a redo retains a complete manifest", () => {
  const delivery = deliveryFixture("p", "complete");
  const slot = delivery.slots[0];
  const withStates = (...states: (typeof slot.state)[]) => ({
    ...delivery,
    slots: states.map((state) => ({ ...slot, state })),
  });
  assert.equal(hasPendingDeliveryWork(delivery), false);
  assert.equal(hasPendingDeliveryWork(withStates("ready", "pending")), true);
  assert.equal(hasPendingDeliveryWork(withStates("ready", "running")), true);
  assert.equal(hasPendingDeliveryWork(withStates("failed", "blocked")), false);
  assert.equal(hasPendingDeliveryWork(withStates("paused", "pending")), false);
  assert.equal(quoteSlotRedo(withStates("ready", "running"), slot), null);
});

test("slot target pixels set ordered cell bounds and accepted pixels reshape only untouched slots", async () => {
  const live = snapshotEditor();
  const pack = deliveryFixture("p", "complete");
  const targets = [
    ["poster", 1200, 1600],
    ["banner", 1920, 1080],
    ["story", 1080, 1920],
    ["cover", 1080, 1350],
    ["listing", 1600, 1600],
    ["merch", 1600, 1600],
  ] as const;
  pack.slots = targets.map(([role, width, height]) => ({
    ...pack.slots[0],
    slotKey: `${role}.1`,
    finalPixels: { width, height },
    artifact: null,
    state: "pending",
  }));
  const ids = pack.slots.map((slot) => deliveryShapeId(pack.deliverableId, slot.slotKey));
  function bounds(store: ReturnType<typeof snapshotEditor>, index: number) {
    const shape = store.editor.getShape<TLImageShape>(ids[index]);
    assert.ok(shape?.type === "image");
    return { x: shape.x, y: shape.y, w: shape.props.w, h: shape.props.h };
  }

  await reconcileDelivery(live.editor, pack);
  for (const [i, [, width, height]] of targets.entries()) {
    const b = bounds(live, i);
    assert.ok(Math.abs(b.w / b.h - width / height) < 1e-8);
    const left = 20 + (i % 3) * 188;
    const top = 20 + Math.floor(i / 3) * 188;
    assert.ok(b.x >= left && b.x + b.w <= left + 168);
    assert.ok(b.y >= top && b.y + b.h <= top + 168);
  }
  live.editor.updateShape({ id: ids[1], type: "image", x: 900 });
  live.editor.updateShape({ id: ids[2], type: "image", props: { w: 110, h: 160 } });
  const moved = bounds(live, 1);
  const resized = bounds(live, 2);
  const restored = snapshotEditor(live.save());
  const results = deliveryFixture("p", "complete");
  for (const [i, slot] of pack.slots.slice(0, 3).entries()) {
    slot.artifact = { ...results.slots[i].artifact!, width: 1600, height: 1000 };
    slot.state = "ready";
  }
  await reconcileDelivery(restored.editor, pack);
  const result = bounds(restored, 0);
  assert.equal(result.w / result.h, 1.6);
  assert.deepEqual(bounds(restored, 1), moved);
  assert.deepEqual(bounds(restored, 2), resized);
  const reopened = snapshotEditor(restored.save());
  assert.equal(await reconcileDelivery(reopened.editor, pack), false);
  assert.deepEqual(reopened.save(), restored.save());
});

test("a legacy square with an already accepted portrait is corrected on refresh", async () => {
  const pack = deliveryFixture("p", "complete");
  const legacy = snapshotEditor();
  await reconcileDelivery(legacy.editor, pack);
  const restored = snapshotEditor(legacy.save());
  const slot = pack.slots[0];
  slot.artifact = { ...slot.artifact!, width: 1080, height: 1350 };
  assert.ok(await reconcileDelivery(restored.editor, pack));
  const shape = restored.editor.getShape<TLImageShape>(
    deliveryShapeId(pack.deliverableId, slot.slotKey),
  );
  assert.ok(shape?.type === "image");
  assert.equal(shape.props.w / shape.props.h, 4 / 5);
  assert.equal(shape.meta.imageId, slot.artifact.assetId);
});

test("reconcile translates legacy frame and indexed slot defaults while preserving renames", async () => {
  const pack = deliveryFixture("p", "complete");
  const live = snapshotEditor();
  await reconcileDelivery(live.editor, pack);
  const saved = live.save();
  for (const shape of saved.shapes) delete shape.meta.deliveryAutoName;
  const detail = deliveryShapeId(pack.deliverableId, "detail.2");
  const custom = deliveryShapeId(pack.deliverableId, "detail.1");
  saved.shapes.find((shape) => shape.id === custom)!.meta.name = "My detail";
  const reopened = snapshotEditor(saved);
  const frame = deliveryShapeId(pack.deliverableId);
  const frameName = () =>
    reopened.editor.getShape<import("tldraw").TLFrameShape>(frame)?.props.name;
  await reconcileDelivery(reopened.editor, pack, false, ["zh-CN", "en"], "商品套图");
  assert.equal(frameName(), "商品套图");
  assert.equal(reopened.shapes.get(detail)?.meta.name, "细节 2");
  assert.equal(reopened.shapes.get(custom)?.meta.name, "My detail");
  reopened.editor.updateShape({ id: frame, type: "frame", props: { name: "My frame" } });
  await reconcileDelivery(reopened.editor, pack, false, ["fr", "en"]);
  assert.equal(frameName(), "My frame");
  assert.equal(reopened.shapes.get(detail)?.meta.name, "Detail 2");
  assert.equal(reopened.shapes.get(custom)?.meta.name, "My detail");
});
