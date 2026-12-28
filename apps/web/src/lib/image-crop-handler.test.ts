import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLAsset, TLImageShape } from "tldraw";
import { i18nReady } from "@/i18n";
import { getCanvasReferenceImage } from "../components/canvas/chat-composer-references";
import { useAIStore } from "../stores/use-ai-store";
import { applyImageCrop } from "./image-crop-handler";

test("crop uploads new pixels and creates an independent reference beside an unchanged source", async (t) => {
  await i18nReady;
  const original = {
    id: "shape:original",
    type: "image",
    x: 100,
    y: 200,
    props: { assetId: "asset:original", w: 800, h: 600 },
    meta: {
      source: "ai-generated",
      imageId: "old-image",
      taskId: "old-task",
      generation: { taskId: "old-task" },
      name: "Source",
    },
  } as unknown as TLImageShape;
  const before = structuredClone(original);
  const shapes = [original];
  const assets = [
    { id: "asset:original", type: "image", props: { src: "https://cdn.example.com/original.png" } },
  ] as TLAsset[];
  let selected: string | undefined;
  let saved = 0;
  let pageId = "page:one";
  const editor = {
    getShapePageTransform: () => ({ rotation: () => 0 }),
    getCurrentPageId: () => pageId,
    getAncestorPageId: () => "page:one",
    getShape: (id: string) => shapes.find((shape) => shape.id === id),
    getAsset: (id: string) => assets.find((asset) => asset.id === id),
    getShapePageBounds: () => ({ x: 100, y: 200, w: 800, h: 600 }),
    getCurrentPageShapes: () => shapes,
    getViewportPageBounds: () => ({ x: 0, y: 0, w: 2000, h: 1200 }),
    getZoomLevel: () => 1,
    markHistoryStoppingPoint() {},
    createAssets: (next: TLAsset[]) => assets.push(...next),
    createShape: (shape: TLImageShape) => shapes.push(shape),
    updateShape: () => assert.fail("crop must never modify the original"),
    select: (id: string) => {
      selected = id;
    },
  } as unknown as Editor;
  const globals = {
    Image: globalThis.Image,
    document: globalThis.document,
    window: globalThis.window,
    fetch: globalThis.fetch,
  };
  const previousProject = useAIStore.getState().projectId;
  t.after(() => {
    Object.assign(globalThis, globals);
    useAIStore.setState({ projectId: previousProject });
  });
  useAIStore.setState({ projectId: "crop-project" });
  const drawCalls: unknown[][] = [];
  Object.assign(globalThis, {
    Image: class {
      complete = true;
      naturalWidth = 1600;
      naturalHeight = 1200;
    },
    document: {
      createElement: () => ({
        getContext: () => ({
          drawImage: (...args: unknown[]) => drawCalls.push(args),
          translate: (...args: number[]) => drawCalls.push(["translate", ...args]),
          scale: (...args: number[]) => drawCalls.push(["scale", ...args]),
        }),
        toBlob: (callback: (blob: Blob) => void) =>
          callback(new Blob(["cropped-pixels"], { type: "image/png" })),
      }),
    },
    window: {
      dispatchEvent: () => {
        saved++;
      },
    },
  });
  const requests: string[] = [];
  let switchOnConfirm = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push(url);
    if (init?.method === "PUT") {
      assert.ok(init.body instanceof File);
      assert.equal(await init.body.text(), "cropped-pixels");
      return new Response(null, { status: 200 });
    }
    const body = JSON.parse(String(init?.body));
    assert.equal(body.width, 800);
    assert.equal(body.height, 600);
    if (switchOnConfirm && url.endsWith("/confirm")) pageId = "page:two";
    return Response.json({
      success: true,
      data: url.endsWith("/confirm")
        ? { id: "new-image", r2Url: "https://cdn.example.com/cropped.png" }
        : { uploadUrl: "https://uploads.example.com/cropped", key: "cropped.png" },
    });
  };
  await applyImageCrop({
    editor,
    projectId: "crop-project",
    shape: original,
    imageUrl: "https://cdn.example.com/original.png",
    crop: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
  });
  assert.equal(requests.length, 3);
  assert.deepEqual(drawCalls[0].slice(1), [400, 300, 800, 600, 0, 0, 800, 600]);
  assert.deepEqual(original, before);
  assert.equal(shapes.length, 2);
  const cropped = shapes[1];
  assert.notEqual(cropped.id, original.id);
  assert.ok(cropped.x >= original.x + original.props.w);
  assert.equal(cropped.props.w, 400);
  assert.equal(cropped.props.h, 300);
  assert.equal(cropped.meta.imageId, "new-image");
  assert.equal(cropped.meta.taskId, undefined);
  assert.equal(cropped.meta.generation, undefined);
  assert.equal(selected, cropped.id);
  assert.equal(saved, 1);
  assert.equal(
    getCanvasReferenceImage(editor, cropped.id)?.uploadedSrc,
    "https://cdn.example.com/cropped.png",
  );
  assert.equal(
    getCanvasReferenceImage(editor, original.id)?.uploadedSrc,
    "https://cdn.example.com/original.png",
  );

  await t.test(
    "page switch during upload prevents all canvas writes for a flipped crop",
    async () => {
      switchOnConfirm = true;
      selected = undefined;
      const flipped = { ...original, meta: { ...original.meta, flipX: true, flipY: true } };
      shapes[0] = flipped;
      const id = await applyImageCrop({
        editor,
        projectId: "crop-project",
        shape: flipped,
        imageUrl: "https://cdn.example.com/original.png",
        crop: { x: 0.1, y: 0.2, w: 0.5, h: 0.5 },
      });
      assert.equal(pageId, "page:two");
      assert.equal(id, null);
      assert.deepEqual(drawCalls[1], ["translate", 800, 600]);
      assert.deepEqual(drawCalls[2], ["scale", -1, -1]);
      assert.deepEqual(drawCalls[3].slice(1), [640, 360, 800, 600, 0, 0, 800, 600]);
      assert.equal(shapes.length, 2);
      assert.equal(assets.length, 2);
      assert.equal(saved, 1);
      assert.equal(selected, undefined);
    },
  );
});
