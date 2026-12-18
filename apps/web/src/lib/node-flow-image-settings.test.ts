import assert from "node:assert/strict";
import test from "node:test";
import { type NodeFlowImageDraft, type NodeFlowNode, quoteImageMicroUsd } from "@repo/shared";
import {
  resolveNodeFlowImageGeneration,
  uniqueNodeFlowImageReferenceUrls,
} from "./node-flow-image-settings.ts";

function node(image?: NodeFlowImageDraft, count: 1 | 2 | 3 | 4 = 1): Pick<NodeFlowNode, "draft"> {
  return { draft: { prompt: "", count, ...(image && { image }) } };
}
const seedream: NodeFlowImageDraft = {
  model: "seedream-5-lite",
  imageSize: "2K",
  aspectRatio: "16:9",
};
const gpt: NodeFlowImageDraft = {
  model: "gpt-image-2.5-flare",
  imageSize: "1K",
  aspectRatio: "16:9",
  quality: "medium",
  width: 1536,
  height: 864,
};
const mj: NodeFlowImageDraft = {
  model: "midjourney-v8.2",
  imageSize: "1K",
  aspectRatio: "16:9",
};
function assertQuote(
  result: ReturnType<typeof resolveNodeFlowImageGeneration>,
  referenceImageCount = 0,
) {
  const { model, ...input } = result.input;
  assert.equal(
    result.microUsd,
    quoteImageMicroUsd({ ...input, modelId: model, referenceImageCount }).microUsd,
  );
}

test("legacy drafts retain the original three-output Flare request without adding stored settings", () => {
  const original = node(undefined, 3);
  const before = structuredClone(original);
  const result = resolveNodeFlowImageGeneration(original, 1);
  assert.deepEqual(result.input, { ...gpt, numberOfImages: 3 });
  assert.equal(result.maxReferenceImages, 14);
  assert.deepEqual(original, before);
  assertQuote(result, 1);
});

test("Seedream uses its real 2K and 3K tiers without needing a prompt", () => {
  for (const imageSize of ["2K", "3K"] as const) {
    const result = resolveNodeFlowImageGeneration(node({ ...seedream, imageSize }, 3), 2);
    assert.equal(result.input.imageSize, imageSize);
    assert.equal(result.microUsd, 126_000);
    assert.equal(result.input.numberOfImages, 3);
    assert.equal("prompt" in result.input, false);
    assert.equal("projectId" in result.input, false);
    assert.equal("referenceImages" in result.input, false);
    assertQuote(result, 2);
  }
  assert.throws(
    () => resolveNodeFlowImageGeneration(node({ ...seedream, imageSize: "1K" }), 0),
    /invalidImageParameters/,
  );
});

test("single-image models reject batches and fixed-output Midjourney requests and quotes four", () => {
  const single: NodeFlowImageDraft = {
    model: "nano-banana-2.1",
    imageSize: "1K",
    aspectRatio: "auto",
  };
  assert.equal(resolveNodeFlowImageGeneration(node(single), 0).input.numberOfImages, 1);
  assert.throws(() => resolveNodeFlowImageGeneration(node(single, 3), 0), /invalidImageParameters/);
  for (const count of [1, 2, 3, 4] as const) {
    const result = resolveNodeFlowImageGeneration(node(mj, count), 0);
    assert.equal(result.input.numberOfImages, 4);
    assert.equal(result.microUsd, 82_560);
    assertQuote(result);
  }
});

test("GPT accepts valid custom dimensions and auto with exactly matching pricing fields", () => {
  const large = resolveNodeFlowImageGeneration(
    node({ ...gpt, quality: "high", width: 3840, height: 2160 }, 2),
    4,
  );
  assertQuote(large, 4);
  assert.ok(large.microUsd > resolveNodeFlowImageGeneration(node(gpt, 2), 4).microUsd);
  const auto = resolveNodeFlowImageGeneration(
    node({ model: "gpt-image-2", imageSize: "1K", aspectRatio: "auto", quality: "low" }, 2),
    0,
  );
  assert.equal(auto.input.width, undefined);
  assert.equal(auto.input.height, undefined);
  assertQuote(auto);
});

test("invalid size, ratio, quality and dimensions are rejected rather than silently changed", () => {
  const invalid: NodeFlowImageDraft[] = [
    { ...gpt, quality: undefined },
    { ...gpt, width: undefined },
    { ...gpt, width: 1000 },
    { ...gpt, width: 4096 },
    { ...gpt, aspectRatio: "auto" },
    { ...gpt, imageSize: "2K" },
    { ...seedream, aspectRatio: "auto" },
    { ...seedream, quality: "medium" },
    { ...seedream, width: 1024, height: 1024 },
    { ...seedream, midjourneyOptions: { hd: false, raw: false, referenceStrength: 1 } },
  ];
  for (const image of invalid)
    assert.throws(() => resolveNodeFlowImageGeneration(node(image), 0), /invalidImageParameters/);
  assert.throws(() => resolveNodeFlowImageGeneration(node(gpt), -1), /invalidImageParameters/);
  assert.throws(() => resolveNodeFlowImageGeneration(node(gpt), 0.5), /invalidImageParameters/);
});

test("Midjourney HD, Raw and reference strength follow adapter and registry capabilities", () => {
  const hd = {
    ...mj,
    imageSize: "2K" as const,
    midjourneyOptions: { hd: true, raw: true, referenceStrength: 2.5 },
  };
  const v7 = resolveNodeFlowImageGeneration(
    node({
      ...mj,
      model: "midjourney-v7",
      midjourneyOptions: { hd: false, raw: true, referenceStrength: 1 },
    }),
    0,
  );
  assert.equal(v7.input.midjourneyOptions?.raw, true);
  const result = resolveNodeFlowImageGeneration(node(hd), 2);
  assert.deepEqual(result.input.midjourneyOptions, hd.midjourneyOptions);
  assertQuote(result, 2);
  for (const image of [
    { ...hd, model: "midjourney-v7" as const },
    { ...hd, imageSize: "1K" as const },
    { ...mj, imageSize: "2K" as const },
    { ...hd, midjourneyOptions: { ...hd.midjourneyOptions, referenceStrength: 3.1 } },
  ])
    assert.throws(() => resolveNodeFlowImageGeneration(node(image), 1), /invalidImageParameters/);
});

test("reference surcharges use the real input count and model caps are enforced", () => {
  const banana: NodeFlowImageDraft = {
    model: "nano-banana-2.1",
    imageSize: "2K",
    aspectRatio: "auto",
  };
  const none = resolveNodeFlowImageGeneration(node(banana), 0);
  const fourteen = resolveNodeFlowImageGeneration(node(banana), 14);
  assert.equal(none.microUsd, 96_000);
  assert.equal(resolveNodeFlowImageGeneration(node(banana), 2).microUsd, 100_800);
  assert.equal(fourteen.microUsd, 129_600);
  assertQuote(fourteen, 14);
  assert.throws(() => resolveNodeFlowImageGeneration(node(banana), 15), /tooManyInputs/);
  for (const [model, limit] of [
    ["ideogram-4.5", 5],
    ["flux-3-image", 10],
    ["seedream-5-pro", 10],
  ] as const) {
    const image: NodeFlowImageDraft = {
      model,
      imageSize: "1K",
      aspectRatio: "1:1",
      ...(model === "ideogram-4.5" && { quality: "medium" as const }),
    };
    assert.equal(resolveNodeFlowImageGeneration(node(image), limit).maxReferenceImages, limit);
    assert.throws(() => resolveNodeFlowImageGeneration(node(image), limit + 1), /tooManyInputs/);
  }
});

test("reference URLs deduplicate exact matches in first-seen order for quote and request", () => {
  const urls = [
    "https://img.berryon.ai/b.png",
    "https://img.berryon.ai/a.png",
    "https://img.berryon.ai/b.png",
    "https://img.berryon.ai/a.png?v=2",
    "https://img.berryon.ai/a.png",
  ] as const;
  const unique = uniqueNodeFlowImageReferenceUrls(urls);
  assert.deepEqual(unique, [urls[0], urls[1], urls[3]]);
  const banana: NodeFlowImageDraft = {
    model: "nano-banana-2.1",
    imageSize: "1K",
    aspectRatio: "auto",
  };
  const duplicateMedia = [urls[0], urls[0]];
  const deduplicatedQuote = resolveNodeFlowImageGeneration(
    node(banana),
    uniqueNodeFlowImageReferenceUrls(duplicateMedia).length,
  );
  assert.equal(
    deduplicatedQuote.microUsd,
    resolveNodeFlowImageGeneration(node(banana), 1).microUsd,
  );
  assert.equal(deduplicatedQuote.microUsd, 74_400);
  assert.deepEqual(duplicateMedia, [urls[0], urls[0]]);
});

test("negative prompt is carried into the image request only when set", () => {
  const withNegative = resolveNodeFlowImageGeneration(
    node({ ...seedream, negativePrompt: "  blurry, watermark  " }),
    0,
  );
  assert.equal(withNegative.input.negativePrompt, "  blurry, watermark  ");
  const withoutNegative = resolveNodeFlowImageGeneration(node(seedream), 0);
  assert.equal("negativePrompt" in withoutNegative.input, false);
  assert.throws(
    () =>
      resolveNodeFlowImageGeneration(node({ ...seedream, negativePrompt: "x".repeat(12_001) }), 0),
    /invalidImageParameters/,
  );
});
