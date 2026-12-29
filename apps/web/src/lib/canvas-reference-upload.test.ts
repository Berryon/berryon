import assert from "node:assert/strict";
import test from "node:test";
import { uploadCanvasReferenceFile } from "./canvas-reference-upload";

const owner = { ownerId: "owner", signal: new AbortController().signal };
const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test("aborted storage upload carries a timeout signal and skips confirmation", async () => {
  const previousImage = globalThis.Image;
  const previousFetch = globalThis.fetch;
  let calls = 0;
  class ImageStub {
    naturalWidth = 100;
    naturalHeight = 100;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) {
      this.onload?.();
    }
  }
  Object.defineProperty(globalThis, "Image", { configurable: true, value: ImageStub });
  globalThis.fetch = async (_input, init) => {
    calls += 1;
    if (calls === 1) {
      return new Response(
        JSON.stringify({
          success: true,
          data: { uploadUrl: "https://r2", key: "k", cdnUrl: "https://cdn" },
        }),
        { status: 200 },
      );
    }
    assert.ok(init?.signal instanceof AbortSignal);
    throw new DOMException("aborted", "AbortError");
  };
  try {
    await assert.rejects(
      uploadCanvasReferenceFile(new File([pngHeader], "x.png", { type: "image/png" }), owner),
      /aborted/,
    );
    assert.equal(calls, 2);
  } finally {
    Object.defineProperty(globalThis, "Image", { configurable: true, value: previousImage });
    globalThis.fetch = previousFetch;
  }
});

test("canvas reference upload normalizes real MIME consistently without changing bytes or filename", async () => {
  const previousImage = globalThis.Image;
  const previousFetch = globalThis.fetch;
  const requests: RequestInit[] = [];
  class ImageStub {
    naturalWidth = 480;
    naturalHeight = 652;
    onload: (() => void) | null = null;
    set src(_value: string) {
      this.onload?.();
    }
  }
  Object.defineProperty(globalThis, "Image", { configurable: true, value: ImageStub });
  globalThis.fetch = async (_input, init) => {
    requests.push(init!);
    if (requests.length === 1) {
      return Response.json({
        success: true,
        data: { uploadUrl: "https://r2", key: "k", cdnUrl: "https://cdn" },
      });
    }
    if (requests.length === 2) return new Response(null, { status: 200 });
    return Response.json({ success: true, data: { id: "image", r2Url: "https://cdn" } });
  };
  try {
    const uploaded = await uploadCanvasReferenceFile(
      new File([pngHeader], "angel.jpg", { type: "image/jpeg" }),
      owner,
    );
    assert.equal(uploaded.width, 480);
    assert.equal(uploaded.height, 652);
    for (const request of [requests[0], requests[2]]) {
      const payload = JSON.parse(request.body as string);
      assert.equal(payload.contentType, "image/png");
      assert.equal(payload.filename, "angel.jpg");
    }
    assert.equal(new Headers(requests[1].headers).get("Content-Type"), "image/png");
    assert.deepEqual(new Uint8Array(await (requests[1].body as File).arrayBuffer()), pngHeader);
  } finally {
    Object.defineProperty(globalThis, "Image", { configurable: true, value: previousImage });
    globalThis.fetch = previousFetch;
  }
});

test("canvas reference upload rejects fake image content before making any request", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => assert.fail("invalid bytes must not be uploaded");
  try {
    await assert.rejects(
      uploadCanvasReferenceFile(
        new File(["not an image"], "fake.png", { type: "image/png" }),
        owner,
      ),
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});
