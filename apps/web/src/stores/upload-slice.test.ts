import assert from "node:assert/strict";
import { test } from "node:test";
import { createStore } from "zustand/vanilla";
import { createUploadSlice, type UploadSlice } from "./upload-slice";

function createUploadStore() {
  return createStore<UploadSlice & { projectId: string | null }>()((set, get, store) => ({
    projectId: "project-1",
    ...createUploadSlice(set, get, store),
  }));
}

for (const type of ["image/jpeg", ""]) {
  test(`uploadImage registers immediately and normalizes ${type || "empty MIME"} including retry`, async () => {
    const store = createUploadStore();
    const file = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "image.jpg",
      { type },
    );
    const nativeFetch = globalThis.fetch;
    const nativeImage = globalThis.Image;
    const seenTypes: string[] = [];
    let failPut = true;
    globalThis.Image = class {
      naturalWidth = 320;
      naturalHeight = 240;
      onload?: () => void;
      set src(_url: string) {
        queueMicrotask(() => this.onload?.());
      }
    } as unknown as typeof Image;
    globalThis.fetch = async (input, init) => {
      if (String(input) === "https://r2.example/upload") {
        seenTypes.push(new Headers(init?.headers).get("Content-Type")!);
        assert.ok(init?.body instanceof File);
        assert.equal(init.body.type, "image/png");
        return new Response(null, { status: failPut ? 500 : 200 });
      }
      const payload = JSON.parse(init?.body as string);
      seenTypes.push(payload.contentType);
      if (String(input).endsWith("/confirm")) {
        return Response.json({
          success: true,
          data: {
            id: "image-1",
            r2Url: "https://img.example/image",
            ...payload,
          },
        });
      }
      return Response.json({
        success: true,
        data: { uploadUrl: "https://r2.example/upload", key: "image" },
      });
    };
    try {
      const pending = store.getState().uploadImage(file, "shape-1");
      const task = [...store.getState().uploadTasks.values()][0];
      assert.equal(task.shapeId, "shape-1");
      assert.equal(task.status, "uploading");
      await assert.rejects(pending);
      assert.equal(store.getState().getUploadTask(task.id)?.status, "failed");
      failPut = false;
      const retry = store.getState().retryUpload(task.id);
      assert.equal(store.getState().getUploadTask(task.id)?.status, "uploading");
      await retry;
      assert.equal(store.getState().uploadTasks.size, 1);
      assert.equal(store.getState().getUploadTask(task.id)?.status, "completed");
      const uploadedSize = store.getState().getUploadTask(task.id)?.uploadedSize;
      assert.deepEqual(uploadedSize, { width: 320, height: 240 });
      assert.deepEqual(seenTypes, Array(5).fill("image/png"));
    } finally {
      globalThis.fetch = nativeFetch;
      globalThis.Image = nativeImage;
    }
  });
}

test("unrecognized image upload fails its synchronously registered task without requests", async () => {
  const store = createUploadStore();
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    assert.fail("unsupported bytes must not request an upload");
  };
  try {
    const pending = store
      .getState()
      .uploadImage(new File(["unknown"], "image.png", { type: "image/png" }), "shape-1");
    assert.equal(store.getState().uploadTasks.size, 1);
    await assert.rejects(pending);
    assert.equal([...store.getState().uploadTasks.values()][0].status, "failed");
  } finally {
    globalThis.fetch = nativeFetch;
  }
});
