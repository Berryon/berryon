import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLFrameShape, TLShape } from "tldraw";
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
