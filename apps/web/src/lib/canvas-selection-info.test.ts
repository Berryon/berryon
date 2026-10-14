import assert from "node:assert/strict";
import test from "node:test";
import { atom, type Editor, type TLShapeId } from "tldraw";
import { useAgentStore } from "../stores/use-agent-store";
import { observeCanvasSelectionInfo } from "./canvas-selection-info";

test("selection observer ignores camera changes and follows selected shape and asset records", () => {
  const shapeId = "shape:image" as TLShapeId;
  const selection = atom<TLShapeId[]>("selection", []);
  const camera = atom("camera", { x: 0, y: 0, z: 1 });
  const shape = atom("shape", {
    id: shapeId,
    type: "image",
    props: { assetId: "asset:image" },
    meta: { name: "Original" },
  } as
    | { id: string; type: string; props: Record<string, unknown>; meta: { name: string } }
    | undefined);
  const asset = atom("asset", { props: { src: "original.jpg" } });
  const editor = {
    getSelectedShapeIds: () => selection.get(),
    getShape: () => shape.get(),
    getAsset: () => asset.get(),
  } as unknown as Pick<Editor, "getSelectedShapeIds" | "getShape" | "getAsset">;
  useAgentStore.setState({ selectedShapeInfo: null });
  let notifications = 0;
  const unsubscribe = useAgentStore.subscribe(() => notifications++);
  const dispose = observeCanvasSelectionInfo(editor, useAgentStore.getState().setSelectedShapeInfo);
  try {
    for (let index = 0; index < 120; index++) camera.set({ x: index, y: index, z: 1 });
    assert.equal(notifications, 0);
    selection.set([shapeId]);
    assert.equal(notifications, 1);
    for (let index = 0; index < 120; index++) camera.set({ x: -index, y: index, z: 1 });
    assert.equal(notifications, 1);
    shape.set({ ...shape.get()!, meta: { name: "Renamed" } });
    assert.equal(useAgentStore.getState().selectedShapeInfo?.items[0]?.label, "Renamed");
    asset.set({ props: { src: "remote-result.jpg" } });
    assert.equal(
      useAgentStore.getState().selectedShapeInfo?.items[0]?.thumbnailUrl,
      "remote-result.jpg",
    );
    const current = useAgentStore.getState();
    shape.set({ ...shape.get()!, props: { assetId: "asset:image", w: 200 } });
    assert.equal(useAgentStore.getState(), current);
    shape.set({
      ...shape.get()!,
      type: "storyboard-table",
      props: { characters: [{ thumbnailUrl: "character.jpg" }] },
    });
    assert.deepEqual(useAgentStore.getState().selectedShapeInfo?.items[0], {
      id: shapeId,
      type: "storyboard-table",
      label: "storyboard-table",
      thumbnailUrl: "character.jpg",
    });
    shape.set(undefined);
    assert.deepEqual(useAgentStore.getState().selectedShapeInfo, { count: 1, items: [] });
    selection.set([]);
    assert.equal(useAgentStore.getState().selectedShapeInfo, null);
    assert.equal(notifications, 6);
  } finally {
    dispose();
    unsubscribe();
  }
  selection.set([shapeId]);
  assert.equal(useAgentStore.getState().selectedShapeInfo, null);
});
