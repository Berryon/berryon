import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import type { TLImageShape } from "tldraw";
import { readGenerationBinding } from "./generation-binding";
import { restoreRetriedTaskToCanvas } from "./generation-task-retry-canvas";
import { updatePlaceholderWithVideo } from "./image-assets/update-placeholder";

function canvas() {
  const shapes = new Map<string, TLImageShape>();
  return {
    shapes,
    editor: {
      getCurrentPageShapes: () => [...shapes.values()],
      getZoomLevel: () => 1,
      getViewportPageBounds: () => ({ x: 0, y: 0, w: 2000, h: 1000 }),
      getShapePageBounds: (id: string) => {
        const shape = shapes.get(id);
        return shape && { x: shape.x, y: shape.y, w: shape.props.w, h: shape.props.h };
      },
      getShape: (id: string) => shapes.get(id),
      createAssets: () => {},
      createShape: (shape: TLImageShape) => shapes.set(shape.id, shape),
      deleteShape: (id: string) => shapes.delete(id),
    },
  };
}

const task = {
  id: "retried-task",
  providerModel: "gpt-image-2",
  type: "image_generate",
  requestPayload: {
    operation: "generate",
    payload: {
      prompt: "blueberry cake",
      model: "gpt-image-2",
      aspectRatio: "1:1",
      numberOfImages: 2,
    },
  },
} as GenerationTaskSummary;

test("retry restores all removed image outputs with new task bindings and no duplicates", () => {
  const { editor, shapes } = canvas();
  const ids = restoreRetriedTaskToCanvas(editor as never, task);
  assert.equal(ids.length, 2);
  assert.deepEqual(
    [...shapes.values()].map((shape) => readGenerationBinding(shape.meta)),
    [0, 1].map((outputIndex) => ({
      version: 1,
      taskId: task.id,
      outputIndex,
      status: "pending",
      mediaType: "image",
    })),
  );
  assert.notEqual(shapes.get(ids[0])?.x, shapes.get(ids[1])?.x);
  assert.deepEqual(restoreRetriedTaskToCanvas(editor as never, task), []);
});

test("a retried video placeholder can materialize into a bound video result", () => {
  const { editor, shapes } = canvas();
  const videoTask = {
    ...task,
    type: "video_generate",
    requestPayload: {
      operation: "video_generate",
      payload: { prompt: "cake", model: "veo-3.1-fast-generate-preview", aspectRatio: "16:9" },
    },
  } as GenerationTaskSummary;
  const [id] = restoreRetriedTaskToCanvas(editor as never, videoTask);
  updatePlaceholderWithVideo(editor as never, id, "https://example.com/result.mp4", "media-1");
  assert.equal(shapes.has(id), false);
  assert.equal(shapes.size, 1);
  assert.deepEqual(readGenerationBinding([...shapes.values()][0].meta), {
    version: 1,
    taskId: task.id,
    outputIndex: 0,
    status: "succeeded",
    mediaType: "video",
    mediaId: "media-1",
  });
  assert.deepEqual(restoreRetriedTaskToCanvas(editor as never, videoTask), []);
});
