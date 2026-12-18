import assert from "node:assert/strict";
import test from "node:test";
import { atom, computed, Editor, react, type TLFrameShape, type TLShape } from "tldraw";
import { observeCanvasSelectionInfo } from "../../lib/canvas-selection-info";
import { useAgentStore } from "../../stores/use-agent-store";
import { serializeComposerDocument } from "./chat-composer-document";
import {
  getCanvasReferenceImages,
  getSelectedCanvasReferenceImages,
} from "./chat-composer-references";
import { extractGenerationReferenceUrls } from "./chat-generation-prompt";
import { resolveSketchComposerReferences } from "./sketch-composer-references";

const board = {
  id: "shape:board",
  type: "frame",
  props: { name: "Sketch", w: 640, h: 640 },
  meta: { sketchBoard: true },
} as unknown as TLFrameShape;
const secondBoard = { ...board, id: "shape:second" } as TLFrameShape;
const stroke = { id: "shape:stroke", type: "draw", meta: {}, props: {} } as TLShape;
const photo = {
  id: "shape:photo",
  type: "image",
  meta: {},
  props: { assetId: "asset:photo" },
} as TLShape;
const photoUrl = "https://cdn.example.com/photo.png";
const shapes = [board, stroke, secondBoard, photo];
const editor = {
  getShape: (id: string) => shapes.find((shape) => shape.id === id),
  getShapeAncestors: (shape: TLShape) =>
    shape.id === stroke.id || shape.id === photo.id ? [board] : [],
  getCurrentPageShapesSorted: () => shapes,
  getSelectedShapeIds: () => [board.id, stroke.id, secondBoard.id, photo.id],
  getAsset: () => ({ props: { src: photoUrl } }),
} as unknown as Editor;

test("selection and mention candidates reference whole sketch boards once alongside photos", () => {
  const selected = getSelectedCanvasReferenceImages(editor);
  assert.deepEqual(
    selected.map((ref) => ref.id),
    ["sketch-shape:board", "sketch-shape:second", "canvas-shape:photo"],
  );
  assert.equal(selected[0].name, "Sketch");
  assert.equal(selected[0].uploadedSrc, undefined);
  assert.equal(getCanvasReferenceImages(editor).length, 3);
});

test("reactive selected references follow source eligibility and sketch ancestry without camera updates", () => {
  const selection = atom("selected ids", [photo.id]);
  const camera = atom("camera", { x: 0, y: 0, z: 1 });
  const photoAsset = atom("photo asset", { props: { src: photoUrl, name: "original.png" } });
  const records = new Map([
    [photo.id, atom<TLShape>("photo", photo)],
    [stroke.id, atom<TLShape>("stroke", { ...stroke, parentId: board.id })],
    [board.id, atom<TLShape>("board", board)],
  ]);
  const getShape = (id: string) => records.get(id as TLShape["id"])?.get();
  const reactiveEditor = {
    getSelectedShapeIds: () => selection.get(),
    getShape,
    getShapeAncestors: Editor.prototype.getShapeAncestors,
    getAsset: () => photoAsset.get(),
    store: { get: getShape },
  } as unknown as Editor;
  useAgentStore.setState({ selectedShapeInfo: null });
  const disposeSelection = observeCanvasSelectionInfo(
    reactiveEditor,
    useAgentStore.getState().setSelectedShapeInfo,
  );
  const selectedReferences = computed("selected references", () =>
    getSelectedCanvasReferenceImages(reactiveEditor),
  );
  let referenceUpdates = 0;
  const disposeReferences = react("observe references", () => {
    selectedReferences.get();
    referenceUpdates++;
  });
  try {
    const currentSelection = useAgentStore.getState().selectedShapeInfo;
    records.get(photo.id)!.set({ ...photo, meta: { source: "generating" } });
    assert.deepEqual(selectedReferences.get(), []);
    assert.equal(useAgentStore.getState().selectedShapeInfo, currentSelection);
    records.get(photo.id)!.set({ ...photo, meta: { source: "uploaded" } });
    assert.equal(selectedReferences.get()[0]?.id, "canvas-shape:photo");
    const originalName = selectedReferences.get()[0]?.name;
    photoAsset.set({ props: { src: photoUrl, name: "renamed.png" } });
    assert.notEqual(selectedReferences.get()[0]?.name, originalName);
    assert.equal(useAgentStore.getState().selectedShapeInfo, currentSelection);
    selection.set([stroke.id]);
    assert.equal(selectedReferences.get()[0]?.id, "sketch-shape:board");
    records.get(board.id)!.set({ ...board, props: { ...board.props, name: "Renamed sketch" } });
    assert.equal(selectedReferences.get()[0]?.name, "Renamed sketch");
    records.get(board.id)!.set({ ...board, meta: { sketchBoard: false } });
    assert.deepEqual(selectedReferences.get(), []);
    records.get(board.id)!.set(board);
    records.get(stroke.id)!.set({ ...stroke, parentId: "page:outside" as TLShape["parentId"] });
    assert.deepEqual(selectedReferences.get(), []);
    records.get(stroke.id)!.set({ ...stroke, parentId: board.id });
    assert.equal(selectedReferences.get()[0]?.id, "sketch-shape:board");
    const before = referenceUpdates;
    for (let index = 0; index < 120; index++) camera.set({ x: index, y: index, z: 1 });
    assert.equal(referenceUpdates, before);
  } finally {
    disposeReferences();
    disposeSelection();
    useAgentStore.setState({ selectedShapeInfo: null });
  }
});

test("send exports each sketch once and replaces references in both API content and draft JSON", async () => {
  const snapshot = serializeComposerDocument({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "composerReference",
            attrs: { id: "sketch-shape:board", label: "Sketch", url: "" },
          },
          { type: "text", text: " Render this sketch " },
          {
            type: "composerReference",
            attrs: { id: "canvas-shape:photo", label: "Photo", url: photoUrl },
          },
          {
            type: "composerReference",
            attrs: { id: "sketch-shape:board", label: "Sketch", url: "" },
          },
        ],
      },
    ],
  });
  const original = structuredClone(snapshot);
  let exports = 0;
  const file = new File(["whole board"], "sketch.png", { type: "image/png" });
  const result = await resolveSketchComposerReferences(editor, "project", snapshot, {
    render: async (_editor, source) => {
      assert.equal(source, board);
      exports++;
      return file;
    },
    upload: async (input) => {
      assert.equal(input.projectId, "project");
      assert.equal(input.file, file);
      return { r2Url: "https://cdn.example.com/sketch.png" } as Awaited<
        ReturnType<typeof import("./reference-image-upload").uploadReferenceImageFile>
      >;
    },
  });
  assert.equal(exports, 1);
  assert.deepEqual(snapshot, original);
  assert.deepEqual(extractGenerationReferenceUrls(result.references), [
    "https://cdn.example.com/sketch.png",
    photoUrl,
    "https://cdn.example.com/sketch.png",
  ]);
  assert.equal(
    result.content[0].type === "references" && result.content[0].items[0].url,
    "https://cdn.example.com/sketch.png",
  );
  assert.deepEqual(serializeComposerDocument(result.editorJson), result);
  await assert.rejects(
    resolveSketchComposerReferences(editor, "project", snapshot, {
      render: async () => file,
      upload: async () => {
        throw new Error("upload failed");
      },
    }),
    /upload failed/,
  );
  assert.deepEqual(snapshot, original);
});

test("the canvas selection can supply 20 Muse references without increasing the agent cap", () => {
  const many = {
    getShape: (id: string) => ({ ...photo, id, props: { assetId: id } }),
    getShapeAncestors: () => [],
    getSelectedShapeIds: () => Array.from({ length: 21 }, (_, i) => `shape:photo-${i}`),
    getAsset: (id: string) => ({ props: { src: `https://img.berryon.ai/${id}.png` } }),
  } as unknown as Editor;
  assert.equal(getSelectedCanvasReferenceImages(many).length, 8);
  assert.equal(getSelectedCanvasReferenceImages(many, 20).length, 20);
});
