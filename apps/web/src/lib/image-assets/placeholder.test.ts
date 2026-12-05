import assert from "node:assert/strict";
import test from "node:test";
import { __resetReportersForTesting, __setReportersForTesting } from "../safe-tldraw";
import { createPlaceholderShape } from "./placeholder";
import { updatePlaceholderWithVideo } from "./update-placeholder";

test("failed placeholder creation never returns a nonexistent shape ID", () => {
  __setReportersForTesting({ toastError: () => {}, consoleError: () => {} });
  try {
    for (const failingOperation of ["createAssets", "createShape"]) {
      const editor = {
        createAssets: () => {},
        createShape: () => {},
        [failingOperation]: () => {
          throw new Error("invalid shape");
        },
      };
      assert.throws(() =>
        createPlaceholderShape(editor as never, {
          taskId: "task",
          aspectRatio: "1:1",
          modelId: "gpt-image-2",
          modelName: "GPT Image 2",
          prompt: "prompt",
          imageSize: "1K",
          position: { x: 0, y: 0 },
        }),
      );
    }
  } finally {
    __resetReportersForTesting();
  }
});

test("failed video materialization keeps the original placeholder for recovery", () => {
  const operations: string[] = [];
  __setReportersForTesting({ toastError: () => {}, consoleError: () => {} });
  try {
    const editor = {
      getShape: () => ({ type: "image", props: { w: 100, h: 100 }, meta: {}, x: 0, y: 0 }),
      createAssets: () => {},
      createShape: () => {
        throw new Error("render failed");
      },
      deleteShape: () => {
        operations.push("delete");
      },
    };
    assert.throws(() =>
      updatePlaceholderWithVideo(
        editor as never,
        "shape:test",
        "https://example.com/video.mp4",
        "media",
      ),
    );
    assert.deepEqual(operations, []);
  } finally {
    __resetReportersForTesting();
  }
});
