import assert from "node:assert/strict";
import { test } from "node:test";
import type { Editor, TLAsset, TLShape } from "tldraw";
import { useAIStore } from "@/stores/use-ai-store";
import { handleExternalFiles, placeAndUploadCanvasImage } from "./canvas-upload-handler";

function createEditor() {
  const assets = new Map<string, TLAsset>();
  const shapes = new Map<string, TLShape>();
  const previews: File[] = [];
  const editor = {
    createTemporaryAssetPreview: (_id: string, file: File) => {
      previews.push(file);
      return "blob:preview";
    },
    createAssets: (created: TLAsset[]) => {
      for (const asset of created) assets.set(asset.id, asset);
    },
    createShape: (shape: TLShape) => {
      shapes.set(shape.id, shape);
    },
    updateShape: (shape: TLShape) => {
      shapes.set(shape.id, { ...shapes.get(shape.id), ...shape });
    },
    getAsset: (id: string) => assets.get(id),
    getShape: (id: string) => shapes.get(id),
    updateAssets: (updated: TLAsset[]) => {
      for (const asset of updated) assets.set(asset.id, { ...assets.get(asset.id), ...asset });
    },
  } as unknown as Editor;
  return { editor, assets, shapes, previews };
}

function installImageStub() {
  const nativeImage = globalThis.Image;
  globalThis.Image = class {
    naturalWidth = 2048;
    naturalHeight = 1536;
    onload?: () => void;
    set src(_url: string) {
      queueMicrotask(() => this.onload?.());
    }
  } as unknown as typeof Image;
  return () => {
    globalThis.Image = nativeImage;
  };
}

for (const type of ["application/octet-stream", ""]) {
  test(`external files route ${type || "empty MIME"} PNG bytes to normalized image placeholders`, async () => {
    const { editor, assets, shapes, previews } = createEditor();
    const restoreImage = installImageStub();
    const originalUpload = useAIStore.getState().uploadImage;
    const uploaded: File[] = [];
    const fallback: File[][] = [];
    useAIStore.setState({
      projectId: "project-1",
      uploadTasks: new Map(),
      uploadImage: (file, shapeId) => {
        uploaded.push(file);
        useAIStore.getState().startUpload("upload-1", shapeId, file, "image");
        return new Promise(() => {});
      },
    });
    const file = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "reference.jpg",
      { type },
    );
    const other = new File(["document"], "document.txt", { type: "text/plain" });
    try {
      await handleExternalFiles(editor, [file, other], { x: 200, y: 200 }, async (files) => {
        fallback.push(files);
      });
      assert.deepEqual(fallback, [[other]]);
      assert.equal(uploaded.length, 1);
      assert.equal(uploaded[0].type, "image/png");
      assert.equal(uploaded[0].name, file.name);
      assert.equal(previews[0], uploaded[0]);
      const asset = [...assets.values()][0];
      assert.ok(asset.type === "image");
      assert.equal(asset.props.mimeType, "image/png");
      assert.equal(asset.props.src, null);
      assert.equal(asset.props.w, 2048);
      assert.equal(asset.props.h, 1536);
      const shape = [...shapes.values()][0];
      assert.ok(shape.type === "image");
      assert.deepEqual(shape.props, { assetId: asset.id, w: 320, h: 240 });
      assert.equal(shape.meta.originalWidth, 2048);
      assert.equal(shape.meta.originalHeight, 1536);
      assert.equal(shape.meta.source, "uploading");
      assert.equal(shape.meta.uploadTaskId, "upload-1");
      assert.equal(shape.meta.originalFileName, file.name);
    } finally {
      useAIStore.getState().cancelUpload("upload-1");
      useAIStore.setState({ uploadImage: originalUpload, projectId: null, uploadTasks: new Map() });
      restoreImage();
    }
  });
}

test("placing an image normalizes preview and upload while preserving completion save", async () => {
  const { editor, assets, shapes, previews } = createEditor();
  const restoreImage = installImageStub();
  const originalUpload = useAIStore.getState().uploadImage;
  const nativeWindow = globalThis.window;
  let saves = 0;
  globalThis.window = {
    dispatchEvent: () => {
      saves++;
      return true;
    },
  } as unknown as Window & typeof globalThis;
  useAIStore.setState({
    projectId: "project-1",
    uploadTasks: new Map(),
    uploadImage: async (file, shapeId) => {
      assert.equal(file.type, "image/png");
      useAIStore.getState().startUpload("upload-1", shapeId, file, "image");
      return {
        id: "image-1",
        r2Url: "https://img.example/reference",
        width: 2048,
        height: 1536,
        fileSize: file.size,
        mimeType: file.type,
        originalFileName: file.name,
      };
    },
  });
  try {
    const file = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "reference.jpg",
      { type: "image/jpeg" },
    );
    const result = await placeAndUploadCanvasImage(editor, file, { x: 200, y: 200 });
    assert.equal(previews[0].type, "image/png");
    const asset = [...assets.values()][0];
    assert.ok(asset.type === "image");
    assert.equal(asset.props.src, result.r2Url);
    assert.equal(asset.props.w, 2048);
    assert.equal(asset.props.h, 1536);
    const shape = shapes.get(result.shapeId)!;
    assert.ok(shape.type === "image");
    assert.deepEqual(shape.props, { assetId: asset.id, w: 320, h: 240 });
    assert.equal(shape.meta.originalWidth, 2048);
    assert.equal(shape.meta.originalHeight, 1536);
    assert.equal(shape.meta.source, "uploaded");
    assert.equal(shape.meta.imageId, "image-1");
    assert.equal(shape.meta.originalFileName, file.name);
    assert.equal(saves, 1);
  } finally {
    useAIStore.setState({ uploadImage: originalUpload, projectId: null, uploadTasks: new Map() });
    globalThis.window = nativeWindow;
    restoreImage();
  }
});
