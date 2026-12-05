import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import type { NormalizedCropRect } from "./image-crop-utils";
import {
  NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
  NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
  type NodeFlowImageDerivative,
  type NodeFlowImageEditSize,
  type NodeFlowImageEditSource,
} from "./node-flow-image-edit-types";
import {
  type NodeFlowImageGridSize,
  type NodeFlowImageGridTile,
  planNodeFlowImageGridTiles,
} from "./node-flow-image-grid.ts";

type DerivativeKind = "crop" | "resize" | "split";

interface DerivativeModule {
  normalizeNodeFlowDerivativeSize: (size: NodeFlowImageEditSize) => NodeFlowImageEditSize;
  nodeFlowImageDerivativeFileName: (
    source: NodeFlowImageEditSource,
    kind: DerivativeKind,
    size: NodeFlowImageEditSize,
  ) => string;
  nodeFlowImageDerivativeTitle: (source: NodeFlowImageEditSource, kind: DerivativeKind) => string;
  nodeFlowImageGridTileFileName: (
    source: NodeFlowImageEditSource,
    grid: NodeFlowImageGridSize,
    tile: NodeFlowImageGridTile,
  ) => string;
  nodeFlowImageGridTileTitle: (
    source: NodeFlowImageEditSource,
    grid: NodeFlowImageGridSize,
    tile: NodeFlowImageGridTile,
  ) => string;
  exportNodeFlowImageCrop: (
    source: NodeFlowImageEditSource,
    rect: NormalizedCropRect,
  ) => Promise<NodeFlowImageDerivative>;
  exportNodeFlowImageResize: (
    source: NodeFlowImageEditSource,
    size: NodeFlowImageEditSize,
  ) => Promise<NodeFlowImageDerivative>;
  exportNodeFlowImageGridTiles: (
    source: NodeFlowImageEditSource,
    grid: NodeFlowImageGridSize,
  ) => Promise<{ derivative: NodeFlowImageDerivative; tile: NodeFlowImageGridTile }[]>;
  uploadNodeFlowImageDerivative: (
    derivative: NodeFlowImageDerivative,
    fileName: string,
  ) => Promise<{ id: string; url: string; width: number; height: number }>;
}

const source: NodeFlowImageEditSource = {
  nodeId: "node-1",
  url: "https://cdn.example.com/photo.png",
  width: 800,
  height: 600,
  title: "My Photo",
};

interface ModuleOverrides {
  api?: unknown;
  exportImageCrop?: (options: unknown) => Promise<{ blob: Blob; width: number; height: number }>;
  loadCdnImage?: (url: string) => unknown;
  uploadErrorMessage?: (error: unknown, fallbackKey: string) => string;
}

/** Values built inside the vm sandbox have foreign prototypes; compare plain copies. */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadDerivative(
  overrides: ModuleOverrides = {},
  globals: Record<string, unknown> = {},
): DerivativeModule {
  const module = { exports: {} as Record<string, unknown> };
  const code = transformSync(
    readFileSync(new URL("./node-flow-image-derivative.ts", import.meta.url), "utf8"),
    { loader: "ts", format: "cjs", target: "es2022" },
  ).code;
  runInNewContext(code, {
    module,
    Blob,
    require: (name: string) => {
      switch (name) {
        case "@/i18n":
          return { i18n: { t: (key: string) => key } };
        case "@/lib/api":
          return { api: overrides.api ?? {} };
        case "@/lib/cdn-image":
          return {
            loadCdnImage:
              overrides.loadCdnImage ??
              (() => ({ complete: true, naturalWidth: 1, naturalHeight: 1 })),
          };
        case "@/lib/image-crop-handler":
          return {
            exportImageCrop:
              overrides.exportImageCrop ??
              (async () => ({ blob: new Blob([]), width: 1, height: 1 })),
          };
        case "@/lib/node-flow-image-grid":
          return { planNodeFlowImageGridTiles };
        case "@/lib/node-flow-image-edit-types":
          return {
            NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
            NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
          };
        case "@/lib/upload-error-message":
          return {
            uploadErrorMessage:
              overrides.uploadErrorMessage ??
              ((_error: unknown, fallbackKey: string) => fallbackKey),
          };
        default:
          return {};
      }
    },
    ...globals,
  });
  return module.exports as unknown as DerivativeModule;
}

test("derivative file names and titles are deterministic and localized", () => {
  const module = loadDerivative();

  assert.equal(
    module.nodeFlowImageDerivativeFileName(source, "crop", { width: 800, height: 600 }),
    "My-Photo-crop-800x600.png",
  );
  assert.equal(
    module.nodeFlowImageDerivativeFileName({ ...source, title: "  " }, "resize", {
      width: 1024,
      height: 768,
    }),
    "image-resize-1024x768.png",
  );
  assert.equal(
    module.nodeFlowImageDerivativeFileName({ ...source, title: "a/b:c*?  d" }, "crop", {
      width: 16,
      height: 16,
    }),
    "a-b-c-d-crop-16x16.png",
  );
  assert.equal(
    module.nodeFlowImageDerivativeFileName({ ...source, title: "汉字标题" }, "resize", {
      width: 64,
      height: 48,
    }),
    "汉字标题-resize-64x48.png",
  );
  const longName = module.nodeFlowImageDerivativeFileName(
    { ...source, title: "x".repeat(300) },
    "crop",
    { width: 10, height: 10 },
  );
  assert.equal(longName, `${"x".repeat(80)}-crop-10x10.png`);

  assert.equal(
    module.nodeFlowImageDerivativeTitle({ ...source, title: "" }, "crop"),
    "nodeFlow:imageTools.cropResultTitle",
  );
  assert.equal(
    module.nodeFlowImageDerivativeTitle({ ...source, title: " Poster " }, "resize"),
    "Poster · nodeFlow:imageTools.resizeResultTitle",
  );
});

test("crop export reuses exportImageCrop with the frozen source pixel frame", async () => {
  const calls: unknown[] = [];
  const blob = new Blob(["cropped"]);
  const module = loadDerivative({
    exportImageCrop: async (options) => {
      calls.push(options);
      return { blob, width: 400, height: 300 };
    },
  });
  const rect: NormalizedCropRect = { x: 0.1, y: 0.2, w: 0.5, h: 0.6 };

  const result = await module.exportNodeFlowImageCrop(source, rect);

  assert.deepEqual(plain(calls), [
    { src: source.url, crop: rect, shape: { width: 800, height: 600 } },
  ]);
  assert.equal(result.blob, blob);
  assert.equal(result.width, 400);
  assert.equal(result.height, 300);
});

test("resize export loads through loadCdnImage and scales onto a canvas", async () => {
  const image = { complete: true, naturalWidth: 1600, naturalHeight: 1200 };
  const loads: string[] = [];
  const drawCalls: unknown[][] = [];
  const contexts: string[] = [];
  const canvasSizes: Array<{ width: number; height: number }> = [];
  const blob = new Blob(["resized"]);
  const canvas = {
    width: 0,
    height: 0,
    getContext: (type: string) => {
      contexts.push(type);
      return { drawImage: (...args: unknown[]) => drawCalls.push(args) };
    },
    toBlob: (callback: (value: Blob | null) => void) => {
      canvasSizes.push({ width: canvas.width, height: canvas.height });
      callback(blob);
    },
  };
  const module = loadDerivative(
    {
      loadCdnImage: (url) => {
        loads.push(url);
        return image;
      },
    },
    {
      document: {
        createElement: (tag: string) => {
          assert.equal(tag, "canvas");
          return canvas;
        },
      },
    },
  );

  const result = await module.exportNodeFlowImageResize(source, { width: 1024, height: 768 });

  assert.deepEqual(loads, [source.url]);
  assert.deepEqual(contexts, ["2d"]);
  assert.deepEqual(drawCalls, [[image, 0, 0, 1024, 768]]);
  assert.deepEqual(canvasSizes, [{ width: 1024, height: 768 }]);
  assert.equal(result.blob, blob);
  assert.equal(result.width, 1024);
  assert.equal(result.height, 768);
});

test("resize export normalizes requested sizes into the frozen pixel range", async () => {
  const drawCalls: unknown[][] = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage: (...args: unknown[]) => drawCalls.push(args) }),
    toBlob: (callback: (value: Blob | null) => void) => callback(new Blob([])),
  };
  const module = loadDerivative(
    { loadCdnImage: () => ({ complete: true, naturalWidth: 10, naturalHeight: 10 }) },
    { document: { createElement: () => canvas } },
  );

  const small = await module.exportNodeFlowImageResize(source, { width: 4.4, height: 12 });
  assert.deepEqual(small.width, NODE_FLOW_IMAGE_EDIT_MIN_SIZE);
  assert.deepEqual(small.height, NODE_FLOW_IMAGE_EDIT_MIN_SIZE);
  assert.deepEqual(drawCalls[0], [
    { complete: true, naturalWidth: 10, naturalHeight: 10 },
    0,
    0,
    NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
    NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
  ]);

  const huge = await module.exportNodeFlowImageResize(source, { width: 20_000, height: 1024.6 });
  assert.equal(huge.width, NODE_FLOW_IMAGE_EDIT_MAX_SIZE);
  assert.equal(huge.height, 1025);
});

test("derivative upload follows presign → PUT → confirm with the exact fields", async () => {
  const presignRequests: unknown[] = [];
  const putRequests: Array<{ url: string; init: RequestInit }> = [];
  const confirmRequests: unknown[] = [];
  const blob = new Blob(["derivative-bytes"], { type: "image/png" });
  const fileName = "my-photo-crop-640x480.png";
  const api = {
    api: {
      assets: {
        presign: {
          $post: async (input: { json: unknown }) => {
            presignRequests.push(input.json);
            return {
              json: async () => ({
                success: true,
                data: {
                  uploadUrl: "https://upload.example.com/object",
                  key: "assets/user-1/abc.png",
                  cdnUrl: "https://cdn.example.com/abc.png",
                  expiresIn: 60,
                },
              }),
            };
          },
          confirm: {
            $post: async (input: { json: unknown }) => {
              confirmRequests.push(input.json);
              return {
                json: async () => ({
                  success: true,
                  data: {
                    id: "asset-1",
                    r2Url: "https://cdn.example.com/abc.png",
                    type: "image",
                    title: fileName,
                  },
                }),
              };
            },
          },
        },
      },
    },
  };
  const module = loadDerivative(
    { api },
    {
      fetch: async (url: string, init: RequestInit) => {
        putRequests.push({ url, init });
        return { ok: true, status: 200 };
      },
    },
  );

  const result = await module.uploadNodeFlowImageDerivative(
    { blob, width: 640, height: 480 },
    fileName,
  );

  assert.deepEqual(plain(presignRequests), [
    { contentType: "image/png", fileSize: blob.size, filename: fileName },
  ]);
  assert.equal(putRequests.length, 1);
  assert.equal(putRequests[0].url, "https://upload.example.com/object");
  assert.equal(putRequests[0].init.method, "PUT");
  assert.equal(putRequests[0].init.body, blob);
  assert.deepEqual(plain(putRequests[0].init.headers), { "Content-Type": "image/png" });
  assert.deepEqual(plain(confirmRequests), [
    {
      key: "assets/user-1/abc.png",
      filename: fileName,
      contentType: "image/png",
      fileSize: blob.size,
      width: 640,
      height: 480,
    },
  ]);
  assert.deepEqual(plain(result), {
    id: "asset-1",
    url: "https://cdn.example.com/abc.png",
    width: 640,
    height: 480,
  });
});

test("upload and export failures propagate user-visible errors", async () => {
  const derivative = { blob: new Blob(["x"]), width: 32, height: 32 };
  const fileName = "x.png";

  const failingPresign = {
    api: {
      assets: {
        presign: {
          $post: async () => ({
            json: async () => ({ success: false, error: { code: "INSUFFICIENT_STORAGE" } }),
          }),
        },
      },
    },
  };
  await assert.rejects(
    loadDerivative({
      api: failingPresign,
      uploadErrorMessage: (error, fallbackKey) => {
        const code = (error as { code?: string } | undefined)?.code;
        return code ? `mapped:${code}` : fallbackKey;
      },
    }).uploadNodeFlowImageDerivative(derivative, fileName),
    /mapped:INSUFFICIENT_STORAGE/,
  );

  const uploadablePresign = {
    api: {
      assets: {
        presign: {
          $post: async () => ({
            json: async () => ({
              success: true,
              data: { uploadUrl: "https://upload.example.com/object", key: "assets/u/x.png" },
            }),
          }),
          confirm: {
            $post: async () => {
              throw new Error("confirm must not run after a failed PUT");
            },
          },
        },
      },
    },
  };
  await assert.rejects(
    loadDerivative(
      { api: uploadablePresign },
      { fetch: async () => ({ ok: false, status: 500 }) },
    ).uploadNodeFlowImageDerivative(derivative, fileName),
    /nodeFlow:imageTools.insertFailed/,
  );

  const failingConfirm = {
    api: {
      assets: {
        presign: {
          $post: async () => ({
            json: async () => ({
              success: true,
              data: { uploadUrl: "https://upload.example.com/object", key: "assets/u/x.png" },
            }),
          }),
          confirm: {
            $post: async () => ({
              json: async () => ({ success: false, error: { code: "UPLOAD_SIZE_MISMATCH" } }),
            }),
          },
        },
      },
    },
  };
  await assert.rejects(
    loadDerivative(
      {
        api: failingConfirm,
        uploadErrorMessage: (error, fallbackKey) => {
          const code = (error as { code?: string } | undefined)?.code;
          return code ? `mapped:${code}` : fallbackKey;
        },
      },
      { fetch: async () => ({ ok: true, status: 200 }) },
    ).uploadNodeFlowImageDerivative(derivative, fileName),
    /mapped:UPLOAD_SIZE_MISMATCH/,
  );

  await assert.rejects(
    loadDerivative({
      loadCdnImage: () => ({
        complete: true,
        naturalWidth: 0,
        naturalHeight: 0,
        set onload(_handler: () => void) {},
        set onerror(handler: () => void) {
          handler();
        },
      }),
    }).exportNodeFlowImageResize(source, { width: 100, height: 100 }),
    /nodeFlow:imageTools.resizeFailed/,
  );
});

function gridTile(column: number, row: number): NodeFlowImageGridTile {
  return { column, row, sourceX: 0, sourceY: 0, sourceWidth: 100, sourceHeight: 100 };
}

interface RecordedCanvas {
  width: number;
  height: number;
  blob: Blob;
  draws: unknown[][];
}

/** Minimal canvas/document double for the deterministic grid export pipeline. */
function mockDocument(
  blobFactory: (index: number) => Blob | null = (index) => new Blob([`tile-${index + 1}`]),
): { canvases: RecordedCanvas[]; document: { createElement: (tag: string) => unknown } } {
  const canvases: RecordedCanvas[] = [];
  return {
    canvases,
    document: {
      createElement: (tag: string) => {
        assert.equal(tag, "canvas");
        const blob = blobFactory(canvases.length);
        const canvas = {
          width: 0,
          height: 0,
          blob: blob ?? new Blob([]),
          draws: [] as unknown[][],
          getContext: (contextType: string) => {
            assert.equal(contextType, "2d");
            return { drawImage: (...args: unknown[]) => canvas.draws.push(args) };
          },
          toBlob: (callback: (value: Blob | null) => void) => callback(blob),
        };
        canvases.push(canvas);
        return canvas;
      },
    },
  };
}

test("split tile names and titles are deterministic with one-based coordinates", () => {
  const module = loadDerivative();

  assert.equal(
    module.nodeFlowImageGridTileFileName(source, 3, gridTile(1, 2)),
    "My-Photo-split-3x3-r3c2.png",
  );
  assert.equal(
    module.nodeFlowImageGridTileFileName({ ...source, title: "  " }, 2, gridTile(0, 0)),
    "image-split-2x2-r1c1.png",
  );
  assert.equal(
    module.nodeFlowImageGridTileFileName({ ...source, title: "汉字标题" }, 4, gridTile(2, 0)),
    "汉字标题-split-4x4-r1c3.png",
  );
  assert.equal(
    module.nodeFlowImageGridTileFileName({ ...source, title: "a/b:c*?  d" }, 2, gridTile(1, 1)),
    "a-b-c-d-split-2x2-r2c2.png",
  );
  assert.equal(
    module.nodeFlowImageGridTileFileName({ ...source, title: "x".repeat(300) }, 2, gridTile(0, 0)),
    `${"x".repeat(80)}-split-2x2-r1c1.png`,
  );

  assert.equal(
    module.nodeFlowImageGridTileTitle({ ...source, title: " Poster " }, 3, gridTile(1, 2)),
    "Poster · nodeFlow:imageTools.splitResultTitle 3-2",
  );
  assert.equal(
    module.nodeFlowImageGridTileTitle({ ...source, title: "" }, 2, gridTile(0, 0)),
    "nodeFlow:imageTools.splitResultTitle 1-1",
  );
  assert.equal(
    module.nodeFlowImageGridTileTitle({ ...source, title: "汉字标题" }, 4, gridTile(3, 3)),
    "汉字标题 · nodeFlow:imageTools.splitResultTitle 4-4",
  );

  // The generic derivative helpers also accept split so the shared insert path stays typed.
  assert.equal(
    module.nodeFlowImageDerivativeFileName(source, "split", { width: 120, height: 80 }),
    "My-Photo-split-120x80.png",
  );
  assert.equal(
    module.nodeFlowImageDerivativeTitle({ ...source, title: "" }, "split"),
    "nodeFlow:imageTools.splitResultTitle",
  );
  assert.equal(
    module.nodeFlowImageDerivativeTitle(source, "split"),
    "My Photo · nodeFlow:imageTools.splitResultTitle",
  );
});

test("grid export draws every planned tile onto its own canvas", async () => {
  const oddSource: NodeFlowImageEditSource = { ...source, width: 1001, height: 667 };
  const image = { complete: true, naturalWidth: 1001, naturalHeight: 667 };
  const loads: string[] = [];
  const { canvases, document } = mockDocument();
  const module = loadDerivative(
    {
      loadCdnImage: (url) => {
        loads.push(url);
        return image;
      },
    },
    { document },
  );

  const results = await module.exportNodeFlowImageGridTiles(oddSource, 3);

  const expectedTiles = planNodeFlowImageGridTiles({ width: 1001, height: 667 }, 3).tiles;
  assert.deepEqual(loads, [source.url]);
  assert.equal(results.length, expectedTiles.length);
  assert.equal(canvases.length, expectedTiles.length);
  assert.deepEqual(plain(results.map((entry) => entry.tile)), plain(expectedTiles));

  results.forEach((entry, index) => {
    const canvas = canvases[index];
    assert.equal(canvas.width, entry.tile.sourceWidth);
    assert.equal(canvas.height, entry.tile.sourceHeight);
    assert.deepEqual(plain(canvas.draws), [
      [
        image,
        entry.tile.sourceX,
        entry.tile.sourceY,
        entry.tile.sourceWidth,
        entry.tile.sourceHeight,
        0,
        0,
        entry.tile.sourceWidth,
        entry.tile.sourceHeight,
      ],
    ]);
    assert.equal(entry.derivative.width, entry.tile.sourceWidth);
    assert.equal(entry.derivative.height, entry.tile.sourceHeight);
    assert.equal(entry.derivative.blob, canvas.blob);
  });

  // The odd-size plan still covers the source: the last tile ends at the source edges.
  const last = results[results.length - 1].tile;
  assert.equal(last.sourceX + last.sourceWidth, 1001);
  assert.equal(last.sourceY + last.sourceHeight, 667);
});

test("grid export plans against the decoded image, not stale media metadata", async () => {
  const staleSource: NodeFlowImageEditSource = { ...source, width: 800, height: 600 };
  const image = { complete: true, naturalWidth: 1001, naturalHeight: 667 };
  const { canvases, document } = mockDocument();
  const module = loadDerivative({ loadCdnImage: () => image }, { document });

  const results = await module.exportNodeFlowImageGridTiles(staleSource, 3);

  const expectedTiles = planNodeFlowImageGridTiles({ width: 1001, height: 667 }, 3).tiles;
  assert.equal(results.length, expectedTiles.length);
  assert.equal(canvases.length, expectedTiles.length);
  assert.deepEqual(plain(results.map((entry) => entry.tile)), plain(expectedTiles));
  // Slicing follows the decoded edges, not the stale node metadata.
  const last = results[results.length - 1].tile;
  assert.equal(last.sourceX + last.sourceWidth, 1001);
  assert.equal(last.sourceY + last.sourceHeight, 667);
});

test("grid export rejects imageTooSmall before loading the image", async () => {
  let loads = 0;
  const module = loadDerivative({
    loadCdnImage: () => {
      loads += 1;
      return { complete: true, naturalWidth: 1, naturalHeight: 1 };
    },
  });

  await assert.rejects(
    module.exportNodeFlowImageGridTiles({ ...source, width: 3, height: 100 }, 2),
    { message: "imageTooSmall" },
  );
  assert.equal(loads, 0);
});

test("grid export maps image load and canvas failures to splitFailed", async () => {
  const tinySource: NodeFlowImageEditSource = { ...source, width: 8, height: 8 };
  const loaded = { complete: true, naturalWidth: 8, naturalHeight: 8 };

  const { document: nullBlobDocument } = mockDocument(() => null);
  const nullBlob = loadDerivative({ loadCdnImage: () => loaded }, { document: nullBlobDocument });
  await assert.rejects(
    nullBlob.exportNodeFlowImageGridTiles(tinySource, 2),
    /nodeFlow:imageTools.splitFailed/,
  );

  const noContext = loadDerivative(
    { loadCdnImage: () => loaded },
    {
      document: {
        createElement: () => ({
          width: 0,
          height: 0,
          getContext: () => null,
          toBlob: () => assert.fail("toBlob must not run without a 2d context"),
        }),
      },
    },
  );
  await assert.rejects(
    noContext.exportNodeFlowImageGridTiles(tinySource, 2),
    /nodeFlow:imageTools.splitFailed/,
  );

  await assert.rejects(
    loadDerivative({
      loadCdnImage: () => ({
        complete: true,
        naturalWidth: 0,
        naturalHeight: 0,
        set onload(_handler: () => void) {},
        set onerror(handler: () => void) {
          handler();
        },
      }),
    }).exportNodeFlowImageGridTiles(tinySource, 2),
    /nodeFlow:imageTools.splitFailed/,
  );
});
