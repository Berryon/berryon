import assert from "node:assert/strict";
import test from "node:test";
import { agentContextSchema } from "@repo/shared";
import type { Editor, TLShape } from "tldraw";
import { buildCanvasContext, serializeShapesForAgent } from "./serialize-shapes";

function makeEditor(
  shapes: TLShape[],
  options: {
    selectedShapeIds?: string[];
    assetsById?: Record<string, { props: Record<string, unknown> }>;
  } = {},
): Editor {
  return {
    getCurrentPageShapes: () => shapes,
    getShapeGeometry: (shape: TLShape) => ({
      bounds: {
        w: Number((shape.props as { w?: number }).w ?? 100),
        h: Number((shape.props as { h?: number }).h ?? 50),
      },
    }),
    getSelectedShapeIds: () =>
      options.selectedShapeIds ?? shapes.slice(0, 1).map((shape) => shape.id),
    getViewportPageBounds: () => ({ x: 0.4, y: 0.6, w: 1279.8, h: 720.2 }),
    getAsset: (assetId: string) => options.assetsById?.[assetId] ?? null,
  } as unknown as Editor;
}

function makeShape(input: {
  id: string;
  type: string;
  x?: number;
  y?: number;
  props?: Record<string, unknown>;
  meta?: Record<string, unknown>;
}): TLShape {
  return {
    id: input.id,
    type: input.type,
    x: input.x ?? 0,
    y: input.y ?? 0,
    props: input.props ?? {},
    meta: input.meta ?? {},
  } as unknown as TLShape;
}

test("serializeShapesForAgent includes native text props", () => {
  const shape = makeShape({
    id: "shape:text",
    type: "text",
    x: 12.4,
    y: 20.6,
    props: {
      text: "Launch Weekend",
      w: 640,
      h: 180,
    },
  });

  const [serialized] = serializeShapesForAgent(makeEditor([shape]));

  assert.deepEqual(serialized, {
    id: "shape:text",
    type: "text",
    x: 12,
    y: 21,
    w: 640,
    h: 180,
    props: { text: "Launch Weekend" },
  });
});

test("serializeShapesForAgent does not expose removed typography props", () => {
  const shape = makeShape({
    id: "shape:typography",
    type: "typography",
    props: { text: "Legacy title", fontSize: 96, w: 320, h: 120 },
  });

  const [serialized] = serializeShapesForAgent(makeEditor([shape]));

  assert.equal(serialized.type, "typography");
  assert.equal(serialized.props, undefined);
});

test("buildCanvasContext returns the shared Agent Context shape", () => {
  const shape = makeShape({
    id: "shape:image",
    type: "image",
    x: 10,
    y: 20,
    props: { w: 300, h: 200 },
  });

  const context = buildCanvasContext(makeEditor([shape]));
  const parsed = agentContextSchema.parse(context);

  assert.equal(parsed.shapes[0].id, "shape:image");
  assert.deepEqual(parsed.selectedShapeIds, ["shape:image"]);
  assert.deepEqual(parsed.viewportBounds, { x: 0, y: 1, w: 1280, h: 720 });
  assert.deepEqual(parsed.assets, []);
  assert.deepEqual(parsed.taskSummaries, []);
});

test("buildCanvasContext enriches selected image and video metadata only", () => {
  const selectedImage = makeShape({
    id: "shape:image-selected",
    type: "image",
    props: { assetId: "asset:image", w: 640, h: 480 },
    meta: {
      source: "ai-generated",
      mediaType: "image",
      prompt: "editorial product image",
      modelId: "nano-banana-2",
      modelName: "Nano Banana 2",
      imageId: "img_1",
      originalWidth: 1024,
      originalHeight: 768,
    },
  });
  const selectedVideo = makeShape({
    id: "shape:video-selected",
    type: "video",
    props: { assetId: "asset:video", w: 720, h: 405 },
    meta: {
      source: "ai-generated",
      mediaType: "video",
      videoUrl: "https://cdn.berryon.art/video.mp4",
      duration: 5,
      resolution: "720p",
      sourceVideoUrl: "https://cdn.berryon.art/source.mp4",
    },
  });
  const unselectedImage = makeShape({
    id: "shape:image-unselected",
    type: "image",
    props: { assetId: "asset:unused", w: 320, h: 240 },
    meta: { prompt: "should stay summarized", modelId: "private-model" },
  });

  const context = buildCanvasContext(
    makeEditor([selectedImage, selectedVideo, unselectedImage], {
      selectedShapeIds: ["shape:image-selected", "shape:video-selected"],
      assetsById: {
        "asset:image": {
          props: {
            src: "https://cdn.berryon.art/image.webp",
            name: "hero.webp",
            mimeType: "image/webp",
          },
        },
        "asset:video": {
          props: {
            src: "https://cdn.berryon.art/asset-video.mp4",
            name: "scene.mp4",
            mimeType: "video/mp4",
          },
        },
      },
    }),
  );

  assert.deepEqual(context.shapes[0].props, {
    assetId: "asset:image",
    assetUrl: "https://cdn.berryon.art/image.webp",
    name: "hero.webp",
    mimeType: "image/webp",
    source: "ai-generated",
    mediaType: "image",
    prompt: "editorial product image",
    modelId: "nano-banana-2",
    modelName: "Nano Banana 2",
    imageId: "img_1",
    originalWidth: 1024,
    originalHeight: 768,
  });
  assert.deepEqual(context.shapes[1].props, {
    assetId: "asset:video",
    assetUrl: "https://cdn.berryon.art/video.mp4",
    name: "scene.mp4",
    mimeType: "video/mp4",
    source: "ai-generated",
    mediaType: "video",
    duration: 5,
    resolution: "720p",
    sourceVideoUrl: "https://cdn.berryon.art/source.mp4",
  });
  assert.equal(context.shapes[2].props, undefined);
});

test("buildCanvasContext keeps compact generation metadata for unselected AI media", () => {
  const generatedImage = makeShape({
    id: "shape:generated-image",
    type: "image",
    props: { assetId: "asset:generated", w: 512, h: 288 },
    meta: {
      source: "ai-generated",
      mediaType: "image",
      prompt: "A candid live TV broadcast still for Brazil fans",
      modelId: "gpt-image-2",
      modelName: "GPT Image 2",
      aspectRatio: "16:9",
      requestedWidth: 1536,
      requestedHeight: 864,
      originalWidth: 1536,
      originalHeight: 864,
      generation: {
        version: 1,
        taskId: "task:worldcup-brazil",
        outputIndex: 0,
        status: "applied",
        mediaType: "image",
        mediaId: "media:brazil",
      },
    },
  });

  const context = buildCanvasContext(
    makeEditor([generatedImage], {
      selectedShapeIds: [],
      assetsById: {
        "asset:generated": {
          props: {
            src: "https://cdn.berryon.art/worldcup-brazil.webp",
            name: "worldcup-brazil.webp",
            mimeType: "image/webp",
          },
        },
      },
    }),
  );

  assert.deepEqual(context.shapes[0].props, {
    assetUrl: "https://cdn.berryon.art/worldcup-brazil.webp",
    name: "worldcup-brazil.webp",
    source: "ai-generated",
    mediaType: "image",
    prompt: "A candid live TV broadcast still for Brazil fans",
    modelId: "gpt-image-2",
    modelName: "GPT Image 2",
    aspectRatio: "16:9",
    originalWidth: 1536,
    originalHeight: 864,
    requestedWidth: 1536,
    requestedHeight: 864,
    taskId: "task:worldcup-brazil",
    outputIndex: 0,
    mediaId: "media:brazil",
  });
});

test("buildCanvasContext enriches selected script and storyboard props", () => {
  const selectedScript = makeShape({
    id: "shape:script-selected",
    type: "script",
    props: {
      title: "Launch Film",
      content: "A".repeat(620),
      w: 420,
      h: 300,
    },
  });
  const selectedStoryboard = makeShape({
    id: "shape:storyboard-selected",
    type: "storyboard-table",
    props: {
      title: "Opening shots",
      rows: [
        {
          id: "row:1",
          name: "Hero",
          timeRange: "0-3s",
          shotType: "close-up",
          cameraWork: "slow push",
          soundEffect: "soft hit",
          dialogue: "Welcome",
          scene: "A product hero table",
        },
      ],
      characters: [{ shapeId: "shape:hero", name: "Hero", thumbnailUrl: "thumb.webp" }],
      refImageIds: ["shape:ref"],
      w: 720,
      h: 420,
    },
  });

  const context = buildCanvasContext(
    makeEditor([selectedScript, selectedStoryboard], {
      selectedShapeIds: ["shape:script-selected", "shape:storyboard-selected"],
    }),
  );

  assert.equal((context.shapes[0].props as { content: string }).content.length, 620);
  assert.equal((context.shapes[0].props as { contentLength: number }).contentLength, 620);
  assert.deepEqual(context.shapes[1].props, {
    title: "Opening shots",
    rowCount: 1,
    rows: [
      {
        id: "row:1",
        name: "Hero",
        timeRange: "0-3s",
        shotType: "close-up",
        cameraWork: "slow push",
        soundEffect: "soft hit",
        dialogue: "Welcome",
        scene: "A product hero table",
      },
    ],
    characters: [{ shapeId: "shape:hero", name: "Hero", thumbnailUrl: "thumb.webp" }],
    refImageIds: ["shape:ref"],
  });
});
