import assert from "node:assert/strict";
import test from "node:test";
import { marketingAssets } from "../lib/marketing-assets";
import { canvasGuide, type GuideImage, REQUIRED_CANVAS_GUIDE_SECTION_IDS } from "./canvas-guide";
import { canvasGuideEn } from "./canvas-guide.en";

test("canvas guide ships the exact five-workflow launch set", () => {
  assert.deepEqual(
    canvasGuide.sections.map((section) => section.id),
    REQUIRED_CANVAS_GUIDE_SECTION_IDS,
  );
});

test("English canvas guide ships the full workflow without Chinese public copy", () => {
  assert.deepEqual(
    canvasGuideEn.sections.map((section) => section.id),
    REQUIRED_CANVAS_GUIDE_SECTION_IDS,
  );
  assert.doesNotMatch(JSON.stringify(canvasGuideEn), /[\u3400-\u9fff]/);
});

test("English canvas guide uses the reviewed KIRO workflow instead of the old serum example", () => {
  const guideJson = JSON.stringify(canvasGuideEn);
  assert.match(guideJson, /KIRO/);
  assert.doesNotMatch(guideJson, /Aurel|serum/i);

  for (const section of canvasGuideEn.sections) {
    const stepImages =
      "steps" in section.evidence ? section.evidence.steps.map((step) => step.image) : [];
    const images = [
      section.evidence.input,
      section.evidence.productState,
      ...section.evidence.outputs,
      ...stepImages,
    ];
    for (const image of images) {
      assert.match(image.src, /^\/guides\/canvas\/en\/kiro-/);
      assert.ok(marketingAssets[image.src]?.bytes > 0, `missing ${image.src}`);
    }
  }
});

test("every guide section is backed by reviewed local evidence", () => {
  for (const section of canvasGuide.sections) {
    const { evidence } = section;
    assert.ok(evidence.operationSummary);
    assert.ok(evidence.modelLabel);
    assert.ok(evidence.producedAt);
    assert.ok(evidence.reviewedAt);
    assert.ok(evidence.reviewedBy);
    assert.ok(evidence.taskIds.length > 0);
    assert.doesNotMatch(evidence.taskIds.join(" "), /PENDING_/);

    const stepImages = "steps" in evidence ? (evidence.steps ?? []).map((step) => step.image) : [];
    for (const image of [
      evidence.input,
      evidence.productState,
      ...evidence.outputs,
      ...stepImages,
    ]) {
      assert.match(image.src, /^\/guides\/canvas\//);
      assert.ok(image.alt);
      assert.ok(image.caption);
      assert.ok(image.width > 0);
      assert.ok(image.height > 0);
      assert.ok(marketingAssets[image.src]?.bytes > 0, `missing ${image.src}`);
    }
  }
});

test("every editing workflow teaches the entry, intermediate state when needed, and result", () => {
  const expectedStepCounts = {
    remix: 3,
    "remove-background": 2,
    reframe: 3,
    "split-layers": 2,
  } as const;
  const expectedEntryLabels = {
    remix: /Remix/,
    "remove-background": /移除背景/,
    reframe: /扩图/,
    "split-layers": /拆分图层/,
  } as const;

  for (const section of canvasGuide.sections) {
    if (section.id === "generate") continue;
    assert.ok("steps" in section.evidence);
    assert.equal(section.evidence.steps.length, expectedStepCounts[section.id]);
    assert.match(section.evidence.steps[0].callout, expectedEntryLabels[section.id]);
    assert.equal(section.evidence.steps.at(-1)?.eyebrow, "查看结果");
  }

  const remix = canvasGuide.sections.find((section) => section.id === "remix");
  const reframe = canvasGuide.sections.find((section) => section.id === "reframe");
  assert.ok(remix && "steps" in remix.evidence);
  assert.ok(reframe && "steps" in reframe.evidence);
  assert.match(remix.evidence.steps[1].image.src, /remix-active/);
  assert.match(reframe.evidence.steps[1].image.src, /reframe-options/);
});

test("task provenance stays in source data, not public copy", () => {
  const publicCopy = JSON.stringify({
    hero: canvasGuide.hero,
    sections: canvasGuide.sections.map(({ evidence, ...section }) => ({
      ...section,
      evidence: {
        input: evidence.input,
        productState: evidence.productState,
        outputs: evidence.outputs,
        operationSummary: evidence.operationSummary,
      },
    })),
  });

  for (const section of canvasGuide.sections) {
    for (const taskId of section.evidence.taskIds) {
      assert.doesNotMatch(publicCopy, new RegExp(taskId));
    }
  }
});

test("product-state screenshots retain enough pixels for the full-width guide and lightbox", () => {
  for (const section of canvasGuide.sections) {
    assert.ok(
      section.evidence.productState.width >= 3200,
      `${section.id} product state is too narrow`,
    );
    assert.ok(
      section.evidence.productState.height >= 2000,
      `${section.id} product state is too short`,
    );
  }
});

test("canvas guide serves the largest first-section preview within its route image budget", () => {
  const generateSection = canvasGuide.sections.find((section) => section.id === "generate");
  assert.ok(generateSection);

  const productState: GuideImage = generateSection.evidence.productState;
  assert.equal(productState.src, "/guides/canvas/generate-canvas.webp");
  assert.equal(
    productState.srcSet,
    [
      "/guides/canvas/generate-canvas-1440.webp 1440w",
      "/guides/canvas/generate-canvas-2560.webp 2560w",
    ].join(", "),
  );
  assert.equal(
    productState.sizes,
    "(min-width: 1536px) 1408px, (min-width: 768px) calc(100vw - 4rem), calc(100vw - 2rem)",
  );

  const previewBudgets = new Map([
    [1440, 64 * 1024],
    [2560, 128 * 1024],
  ]);
  for (const candidate of productState.srcSet.split(",")) {
    const [src, widthDescriptor] = candidate.trim().split(/\s+/);
    assert.ok(src && widthDescriptor);

    const width = Number.parseInt(widthDescriptor, 10);
    const byteBudget = previewBudgets.get(width);
    assert.ok(byteBudget, `unexpected responsive width ${widthDescriptor}`);
    assert.ok(
      marketingAssets[src]?.bytes <= byteBudget,
      `${src} exceeds its ${byteBudget}-byte route preview budget`,
    );
    previewBudgets.delete(width);
  }
  assert.equal(previewBudgets.size, 0, "missing a responsive canvas preview width");
});

test("public guide data does not expose internal routing suppliers", () => {
  const publicGuideData = JSON.stringify(canvasGuide);

  assert.doesNotMatch(publicGuideData, /APIMart|fal\.ai/i);
});
