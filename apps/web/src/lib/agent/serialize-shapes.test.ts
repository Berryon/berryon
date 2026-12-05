import assert from "node:assert/strict";
import test from "node:test";
import { agentContextSchema, MAX_AGENT_CONTEXT_PROP_STRING_VALUE } from "@repo/shared";
import type { Editor, TLShape } from "tldraw";
import { notifyCanvasSaved, onCanvasSaveRequest } from "@/lib/canvas-events";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import {
  buildCanvasContext,
  buildCanvasContextWithSavedImages,
  serializeShapesForAgent,
} from "./serialize-shapes";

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

test("only an image-bearing Agent context flushes dirty canvas changes before serialization", async (context) => {
  const dom = installDomTestGlobals();
  let saves = 0;
  const image = makeShape({
    id: "shape:photo",
    type: "image",
    props: { assetId: "asset:photo" },
  });
  const unsubscribe = onCanvasSaveRequest((requestId, dirtyOnly) => {
    saves += 1;
    assert.equal(dirtyOnly, true);
    image.x = 12;
    notifyCanvasSaved(requestId);
  });
  context.after(() => {
    unsubscribe();
    dom.restore();
  });
  await buildCanvasContextWithSavedImages(makeEditor([]));
  assert.equal(saves, 0);
  const snapshot = await buildCanvasContextWithSavedImages(
    makeEditor([image], {
      assetsById: { "asset:photo": { props: { src: "https://example.com/photo.png" } } },
    }),
  );
  assert.equal(saves, 1);
  assert.equal(snapshot.shapes[0]?.x, 12);
});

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
    props: { text: "Launch Weekend", contentLength: 14 },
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

test("buildCanvasContext orders successful snapshots per editor without counting shape-only serialization", () => {
  const editor = makeEditor([]);
  assert.equal(buildCanvasContext(editor).snapshotSequence, 1);
  serializeShapesForAgent(editor);
  assert.equal(buildCanvasContext(editor).snapshotSequence, 2);
  assert.equal(buildCanvasContext(makeEditor([])).snapshotSequence, 1);
  editor.getViewportPageBounds = () =>
    ({ x: 0, y: 0, w: 0, h: 100 }) as ReturnType<Editor["getViewportPageBounds"]>;
  assert.throws(() => buildCanvasContext(editor));
  editor.getViewportPageBounds = () =>
    ({ x: 0, y: 0, w: 100, h: 100 }) as ReturnType<Editor["getViewportPageBounds"]>;
  assert.equal(buildCanvasContext(editor).snapshotSequence, 3);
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
      videoUrl: "https://cdn.berryon.ai/video.mp4",
      duration: 5,
      resolution: "720p",
      sourceVideoUrl: "https://cdn.berryon.ai/source.mp4",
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
            src: "https://cdn.berryon.ai/image.webp",
            name: "hero.webp",
            mimeType: "image/webp",
          },
        },
        "asset:video": {
          props: {
            src: "https://cdn.berryon.ai/asset-video.mp4",
            name: "scene.mp4",
            mimeType: "video/mp4",
          },
        },
      },
    }),
  );

  assert.deepEqual(context.shapes[0].props, {
    assetId: "asset:image",
    assetUrl: "https://cdn.berryon.ai/image.webp",
    name: "hero.webp",
    mimeType: "image/webp",
    source: "ai-generated",
    mediaType: "image",
    originalWidth: 1024,
    originalHeight: 768,
  });
  assert.deepEqual(context.shapes[1].props, {
    assetId: "asset:video",
    assetUrl: "https://cdn.berryon.ai/video.mp4",
    name: "scene.mp4",
    mimeType: "video/mp4",
    source: "ai-generated",
    mediaType: "video",
    duration: 5,
    resolution: "720p",
    sourceVideoUrl: "https://cdn.berryon.ai/source.mp4",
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
      generatedAt: 1_787_823_001_511,
      artifactIntent: "refined final render",
      supersedesShapeIds: ["shape:initial"],
      supersededByShapeId: "shape:approved",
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
            src: "https://cdn.berryon.ai/worldcup-brazil.webp",
            name: "worldcup-brazil.webp",
            mimeType: "image/webp",
          },
        },
      },
    }),
  );

  assert.deepEqual(context.shapes[0].props, {
    assetUrl: "https://cdn.berryon.ai/worldcup-brazil.webp",
    name: "worldcup-brazil.webp",
    source: "ai-generated",
    mediaType: "image",
    aspectRatio: "16:9",
    originalWidth: 1536,
    originalHeight: 864,
    requestedWidth: 1536,
    requestedHeight: 864,
    generatedAt: 1_787_823_001_511,
    generationTaskId: "task:worldcup-brazil",
    outputIndex: 0,
    artifactIntent: "refined final render",
    supersedesShapeIds: ["shape:initial"],
  });
});

test("buildCanvasContext enriches selected script and storyboard props", () => {
  const selectedScript = makeShape({
    id: "shape:script-selected",
    type: "script",
    props: {
      title: "Launch Film",
      content: "A".repeat(620),
      primaryArtifact: "clothbound hardcover notebook for a museum gift shop",
      committedIdentity: "Museum Ledger",
      committedConstraints: {
        preserve: ["clothbound hardcover", "museum gift shop"],
        avoid: ["plastic cover"],
      },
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
      characters: [
        { shapeId: "shape:hero", name: "Hero", thumbnailUrl: "https://img.berryon.ai/thumb.webp" },
      ],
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
  assert.equal(
    (context.shapes[0].props as { primaryArtifact: string }).primaryArtifact,
    "clothbound hardcover notebook for a museum gift shop",
  );
  assert.equal(
    (context.shapes[0].props as { committedIdentity: string }).committedIdentity,
    "Museum Ledger",
  );
  assert.deepEqual(
    (context.shapes[0].props as { committedConstraints: unknown }).committedConstraints,
    {
      preserve: ["clothbound hardcover", "museum gift shop"],
      avoid: ["plastic cover"],
    },
  );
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
    characters: [
      { shapeId: "shape:hero", name: "Hero", thumbnailUrl: "https://img.berryon.ai/thumb.webp" },
    ],
    refImageIds: ["shape:ref"],
  });
});

test("buildCanvasContext keeps ordinary script content available for explicit canvas reads", () => {
  const content = "A".repeat(1323);
  const context = buildCanvasContext(
    makeEditor(
      [
        makeShape({
          id: "shape:script",
          type: "script",
          props: { title: "Product definition", content, w: 400, h: 320 },
        }),
      ],
      { selectedShapeIds: [] },
    ),
  );

  assert.deepEqual(context.shapes[0].props, {
    title: "Product definition",
    content,
    contentLength: content.length,
  });
});

test("buildCanvasContext reports when a script exceeds the bounded read backing content", () => {
  const content = "A".repeat(MAX_AGENT_CONTEXT_PROP_STRING_VALUE + 5);
  const context = buildCanvasContext(
    makeEditor(
      [
        makeShape({
          id: "shape:script",
          type: "script",
          props: { title: "Long note", content, w: 400, h: 320 },
        }),
      ],
      { selectedShapeIds: [] },
    ),
  );

  assert.equal(
    (context.shapes[0].props as { content: string }).content.length,
    MAX_AGENT_CONTEXT_PROP_STRING_VALUE,
  );
  assert.equal(
    (context.shapes[0].props as { contentLength: number }).contentLength,
    content.length,
  );
});

test("Agent media references exclude local previews and unfinished uploads", () => {
  const shapes = [
    makeShape({
      id: "shape:ready",
      type: "image",
      props: { assetId: "asset:ready" },
      meta: { localPreviewUrl: "blob:https://berryon.ai/preview" },
    }),
    makeShape({ id: "shape:uploading", type: "image", props: { assetId: "asset:uploading" } }),
  ];
  const editor = makeEditor(shapes, {
    assetsById: {
      "asset:ready": { props: { src: "https://img.berryon.ai/ready.png" } },
      "asset:uploading": { props: { src: "blob:https://berryon.ai/upload" } },
    },
  });
  const context = buildCanvasContext(editor);
  assert.equal(context.shapes[0]!.props?.assetUrl, "https://img.berryon.ai/ready.png");
  assert.equal(context.shapes[1]!.props?.assetUrl, undefined);
  assert.ok(!JSON.stringify(context).includes("blob:"));
});
