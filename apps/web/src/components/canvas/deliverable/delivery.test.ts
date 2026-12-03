import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import type { Editor, TLShape, TLShapeId } from "tldraw";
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
    listedCredits: 4,
  });
  assert.ok(isCurrentQuote(pack, quote));
  const signed = {
    ...quote,
    quoteToken: "one-slot",
    credits: 6,
    expiresAt: new Date(10_000).toISOString(),
  };
  assert.ok(canConfirmRedo(pack, signed, 9_999));
  assert.equal(canConfirmRedo(pack, signed, 10_000), false);
  assert.equal(canConfirmRedo(pack, { ...signed, quoteToken: "" }, 1), false);
  for (const update of [{ credits: 5 }, { attempt: 2 }, { state: "running" as const }]) {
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
