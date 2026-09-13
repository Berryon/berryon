import assert from "node:assert/strict";
import test from "node:test";
import { uploadHomeReferenceFile } from "./home-reference-upload";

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
      uploadHomeReferenceFile(new File(["x"], "x.png", { type: "image/png" })),
      /aborted/,
    );
    assert.equal(calls, 2);
  } finally {
    Object.defineProperty(globalThis, "Image", { configurable: true, value: previousImage });
    globalThis.fetch = previousFetch;
  }
});
