import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { quoteImageCredits } from "@repo/shared";
import { transformSync } from "esbuild";
import { normalizeImageFile } from "./image-upload-file";
import {
  buildMarketingLayerizeRequest,
  estimateMarketingToolImageCredits,
  getMarketingLayerResults,
  isMarketingToolImageContentType,
} from "./marketing-tool-client";

test("previews Nano Banana 2.1 reference-inclusive credits", () => {
  assert.equal(estimateMarketingToolImageCredits("nano-banana-2.1", "1:1", "1K"), 8);
  assert.equal(estimateMarketingToolImageCredits("nano-banana-2.1", "1:1", "2K", "medium", 2), 16);
  assert.equal(
    estimateMarketingToolImageCredits("nano-banana-2.1", "auto", "4K", "medium", 14),
    50,
  );
});

test("builds model-specific layerize requests", () => {
  assert.deepEqual(buildMarketingLayerizeRequest("image.png"), {
    imageUrl: "image.png",
    model: "seedream-5-pro",
    mode: "fast",
    toolSlug: "image-layer-separator",
  });
  assert.deepEqual(
    buildMarketingLayerizeRequest("image.png", {
      model: "bria-ad-delayer",
      textMode: "svg",
    }),
    {
      imageUrl: "image.png",
      model: "bria-ad-delayer",
      textMode: "svg",
      toolSlug: "bria-ad-delayer",
    },
  );
});

test("accepts only marketing tool image upload types", () => {
  for (const contentType of ["image/png", "image/jpeg", "image/webp"]) {
    assert.equal(isMarketingToolImageContentType(contentType), true);
  }
  assert.equal(isMarketingToolImageContentType("image/svg+xml"), false);
});

test("quotes the registered model and aspect ratio", () => {
  assert.equal(estimateMarketingToolImageCredits("nano-banana-2", "16:9"), 12);
});

test("quotes Kling long image with mode, length, and references", () => {
  assert.equal(
    estimateMarketingToolImageCredits("kling-v4-long-image", "1:1", "1K", "medium", 1, {
      length: "short",
      skill: "ecommerce",
    }),
    quoteImageCredits({
      imageSize: "1K",
      longImage: { length: "short", skill: "ecommerce" },
      modelId: "kling-v4-long-image",
      numberOfImages: 1,
      referenceImageCount: 1,
    }).finalCredits,
  );
  assert.equal(
    estimateMarketingToolImageCredits("kling-v4-long-image", "1:1", "2K", "medium", 0, {
      skill: "webpage",
    }),
    quoteImageCredits({
      imageSize: "2K",
      longImage: { skill: "webpage" },
      modelId: "kling-v4-long-image",
      numberOfImages: 1,
      referenceImageCount: 0,
    }).finalCredits,
  );
});

test("keeps only image layer results and sorts them by layer index", () => {
  const results = getMarketingLayerResults({
    results: [
      {
        mediaId: "00000000-0000-4000-8000-000000000002",
        url: "https://cdn.example.com/subject.png",
        mediaType: "image",
        layerMetadata: {
          layerIndex: 2,
          layerType: "subject",
          bbox: { x: 0.2, y: 0.3, w: 0.4, h: 0.5 },
        },
      },
      {
        mediaId: "00000000-0000-4000-8000-000000000003",
        url: "https://cdn.example.com/video.mp4",
        mediaType: "video",
      },
      {
        mediaId: "00000000-0000-4000-8000-000000000001",
        url: "https://cdn.example.com/background.png",
        mediaType: "image",
        layerMetadata: {
          layerIndex: 0,
          layerType: "background",
          bbox: { x: 0, y: 0, w: 1, h: 1 },
        },
      },
    ],
  });

  assert.deepEqual(results[1].bbox, { x: 0.2, y: 0.3, w: 0.4, h: 0.5 });
  assert.deepEqual(
    results.map(({ index, type }) => ({ index, type })),
    [
      { index: 0, type: "background" },
      { index: 2, type: "subject" },
    ],
  );
});

test("preserves editable layer metadata and sorts by provider z-order", () => {
  const results = getMarketingLayerResults({
    results: [
      {
        mediaId: "00000000-0000-4000-8000-000000000001",
        url: "https://cdn.example.com/title.png",
        mediaType: "image",
        layerMetadata: {
          layerIndex: 0,
          layerType: "subject",
          bbox: { x: 0.1, y: 0.1, w: 0.8, h: 0.2 },
          editable: {
            kind: "text",
            text: "Editable title",
            fontFamily: "Inter",
            fontSize: 48,
            fontWeight: 700,
            color: "#112233",
            lineHeight: 1.2,
            letterSpacing: 0,
            textAlign: "left",
            alignX: "flex-start",
            alignY: "flex-start",
            noWrap: false,
            uppercase: false,
            underline: false,
            italic: false,
          },
          canvasSize: { width: 800, height: 600 },
          textMode: "font",
          hidden: true,
          imageStyle: {
            kind: "vector",
            color: "#f5eee4",
            borderRadius: 24,
            borderWidth: 1,
            borderColor: "#221100",
          },
          zOrder: 4,
        },
      },
    ],
  });

  assert.equal(results[0].editable?.kind, "text");
  assert.equal(results[0].hidden, true);
  assert.equal(results[0].zOrder, 4);
  assert.equal(results[0].imageStyle?.borderRadius, 24);
  assert.deepEqual(results[0].canvasSize, { width: 800, height: 600 });
});

const uploadClientCode = transformSync(
  readFileSync(new URL("./marketing-tool-client.ts", import.meta.url), "utf8"),
  { loader: "ts", format: "cjs", target: "es2022" },
).code;

function uploadHarness() {
  const stages: { stage: string; contentType: string; file?: File }[] = [];
  const upload = Object.assign(
    {
      $post: async ({ json }: { json: { contentType: string } }) => {
        stages.push({ stage: "presign", contentType: json.contentType });
        return { uploadUrl: "https://upload.example.test/image", key: "image" };
      },
    },
    {
      confirm: {
        $post: async ({ json }: { json: { contentType: string } }) => {
          stages.push({ stage: "confirm", contentType: json.contentType });
          return { cdnUrl: "https://cdn.example.test/image" };
        },
      },
    },
  );
  const module = {
    exports: {} as { uploadMarketingToolImage: (file: File) => Promise<string> },
  };
  runInNewContext(uploadClientCode, {
    module,
    Error,
    fetch: async (_url: string, init: { headers: { "Content-Type": string }; body: File }) => {
      stages.push({ stage: "put", contentType: init.headers["Content-Type"], file: init.body });
      return { ok: true };
    },
    require(name: string) {
      if (name === "@/lib/image-upload-file") return { normalizeImageFile };
      if (name === "@/lib/api")
        return {
          api: { api: { "marketing-tools": { upload } } },
          unwrap: async (response: Promise<unknown>) => response,
        };
      return {};
    },
  });
  return { stages, upload: module.exports.uploadMarketingToolImage };
}

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNCkAAAAASUVORK5CYII=",
  "base64",
);

for (const browserType of ["image/jpeg", ""]) {
  test(`uploads PNG bytes named jpg with browser MIME ${browserType || "empty"}`, async () => {
    const h = uploadHarness();
    const file = new File([png], "angel.jpg", { type: browserType, lastModified: 123 });
    assert.equal(await h.upload(file), "https://cdn.example.test/image");
    assert.deepEqual(
      h.stages.map(({ stage, contentType }) => ({ stage, contentType })),
      [
        { stage: "presign", contentType: "image/png" },
        { stage: "put", contentType: "image/png" },
        { stage: "confirm", contentType: "image/png" },
      ],
    );
    const uploadedFile = h.stages[1].file;
    assert.ok(uploadedFile);
    assert.equal(uploadedFile.name, file.name);
    assert.equal(uploadedFile.lastModified, file.lastModified);
    assert.deepEqual(Buffer.from(await uploadedFile.arrayBuffer()), png);
  });
}

test("rejects unknown bytes and GIF before any public upload stage", async () => {
  for (const bytes of [Buffer.from("not an image"), Buffer.from("GIF89a")]) {
    const h = uploadHarness();
    await assert.rejects(h.upload(new File([bytes], "fake.png", { type: "image/png" })), {
      message: "Unsupported image type",
    });
    assert.deepEqual(h.stages, []);
  }
});
