import assert from "node:assert/strict";
import test from "node:test";
import { buildLaunchIntentUrl, encodeLaunchIntent, type LaunchIntent } from "./launch-intent";

function decodeIntent(encoded: string) {
  return JSON.parse(decodeURIComponent(encoded)) as LaunchIntent;
}

test("serializes prompt, model, and params into an app URL", () => {
  const url = new URL(
    buildLaunchIntentUrl({
      promptId: "navy-field-watch-packshot",
      prompt: "Create a premium product photo.",
      modelId: "gpt-image-2",
      params: {
        aspectRatio: "4:5",
        outputs: 4,
        highQuality: true,
      },
    }),
    "https://berryon.art",
  );

  assert.equal(url.toString().startsWith("https://berryon.art/app?intent="), true);
  const encoded = url.searchParams.get("intent");
  assert.ok(encoded);
  const intent = decodeIntent(encoded);
  assert.equal(intent.toolSlug, undefined);
  assert.equal(intent.promptId, "navy-field-watch-packshot");
  assert.equal(intent.modelId, "gpt-image-2");
  assert.deepEqual(intent.params, {
    aspectRatio: "4:5",
    outputs: 4,
    highQuality: true,
  });
});

test("preserves requiresUpload without serializing a local file", () => {
  const encoded = encodeLaunchIntent({
    toolSlug: "ai-background-remover",
    prompt: "Remove the image background.",
    requiresUpload: true,
  });

  assert.deepEqual(decodeIntent(encoded), {
    source: "marketing",
    toolSlug: "ai-background-remover",
    prompt: "Remove the image background.",
    requiresUpload: true,
  });
});

test("drops file, blob, and base64-like payloads from launch intent", () => {
  const unsafeIntent = {
    toolSlug: "ai-image-upscaler",
    prompt: "Upscale the selected result.",
    file: new File(["pixels"], "product.png", { type: "image/png" }),
    blob: new Blob(["pixels"], { type: "image/png" }),
    params: {
      scale: 2,
      previewUrl: "blob:http://localhost/preview",
      dataUrl: "data:image/png;base64,abc123",
      nested: {
        keep: "safe text",
        base64: "data:image/png;base64,def456",
      },
    },
  };

  const intent = decodeIntent(encodeLaunchIntent(unsafeIntent));

  assert.equal("file" in intent, false);
  assert.equal("blob" in intent, false);
  assert.deepEqual(intent.params, {
    scale: 2,
    nested: {
      keep: "safe text",
    },
  });
});
