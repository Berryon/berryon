import assert from "node:assert/strict";
import test from "node:test";
import {
  estimateNanoBanana3UpscaleDimensions,
  NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS,
  quoteNanoBanana3UpscaleMicroUsd,
  quoteUpscaleMicroUsd,
} from "@repo/shared";
import {
  buildUpscaleOptionSections,
  buildUpscaleSubmissionSpec,
} from "./use-toolbar-upscale-utils";

const t = (key: string, opts?: Record<string, unknown>) =>
  opts ? `${key}:${JSON.stringify(opts)}` : key;
const costLabel = (microUsd: number) => `$${(microUsd / 1_000_000).toFixed(4)}`;

test("buildUpscaleOptionSections builds NB3 Studio HD and SeedVR sections with exact quotes", () => {
  const sections = buildUpscaleOptionSections({
    dims: { width: 1024, height: 1024 },
    costLabel,
    t,
  });

  assert.equal(sections.length, 2);
  for (const option of sections.flatMap((section) => section.options)) {
    assert.ok(option.approvedMicroUsd);
    assert.equal(costLabel(option.approvedMicroUsd), option.sublabel);
  }
  assert.equal(sections[0].id, "nb3");
  assert.deepEqual(
    sections[0].options.map((o) => o.value),
    ["nb3-2K", "nb3-4K", "nb3-8K"],
  );
  assert.equal(sections[1].id, "seedvr");
  assert.deepEqual(
    sections[1].options.map((o) => o.value),
    ["seedvr-x2", "seedvr-x4"],
  );

  // 1024x1024 = 1,048,576 <= NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS -> 8K must be disabled
  const nb38k = sections[0].options[2];
  assert.equal(nb38k.disabled, true);
  assert.equal(nb38k.disabledReason, "floatingToolbar.upscaleNb38kMinPixels");

  // 2K and 4K are enabled and use quoteNanoBanana3UpscaleMicroUsd
  assert.equal(sections[0].options[0].disabled, false);
  assert.equal(
    sections[0].options[0].sublabel,
    costLabel(quoteNanoBanana3UpscaleMicroUsd({ targetResolution: "2K" }).microUsd),
  );
  const expected4k = estimateNanoBanana3UpscaleDimensions(1024, 1024, "4K");
  assert.ok(sections[0].options[1].description?.includes(`${expected4k.width}`));

  // SeedVR 2x uses quoteUpscaleMicroUsd
  assert.equal(
    sections[1].options[0].sublabel,
    costLabel(quoteUpscaleMicroUsd({ inputWidth: 1024, inputHeight: 1024, factor: "x2" }).microUsd),
  );
});

test("buildUpscaleOptionSections enables NB3 8K strictly above 2,097,152 pixels and disables SeedVR 4x above 17MP", () => {
  // Exactly at boundary -> still disabled (<=)
  const atBoundary = buildUpscaleOptionSections({
    dims: { width: 2048, height: 1024 },
    costLabel,
    t,
  });
  assert.equal(2048 * 1024, NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS);
  assert.equal(atBoundary[0].options[2].disabled, true);

  // Above boundary -> 8K enabled, SeedVR 4x disabled (> 17MP)
  const aboveBoundary = buildUpscaleOptionSections({
    dims: { width: 2048, height: 1536 },
    costLabel,
    t,
  });
  assert.equal(aboveBoundary[0].options[2].disabled, false);
  assert.equal(aboveBoundary[0].options[2].disabledReason, undefined);
  assert.equal(aboveBoundary[1].options[1].disabled, true);
});

test("buildUpscaleOptionSections disables NB3 tiers when image is already at or above target resolution", () => {
  const already2k = buildUpscaleOptionSections({
    dims: { width: 2048, height: 2048 },
    costLabel,
    t,
  });
  assert.equal(already2k[0].options[0].disabled, true);
  assert.equal(
    already2k[0].options[0].disabledReason,
    "floatingToolbar.upscaleAlreadyAtResolution",
  );
  assert.equal(already2k[0].options[1].disabled, false);
  assert.equal(already2k[0].options[2].disabled, false);

  const already4k = buildUpscaleOptionSections({
    dims: { width: 4096, height: 4096 },
    costLabel,
    t,
  });
  assert.equal(already4k[0].options[0].disabled, true);
  assert.equal(already4k[0].options[1].disabled, true);
  assert.equal(
    already4k[0].options[1].disabledReason,
    "floatingToolbar.upscaleAlreadyAtResolution",
  );
  assert.equal(already4k[0].options[2].disabled, false);
});

test("buildUpscaleSubmissionSpec maps NB3 and SeedVR choices to backend payloads and placeholders", () => {
  const nb3 = buildUpscaleSubmissionSpec("nb3-4K", {
    projectId: "proj-1",
    imageData: "https://cdn.test/img.png",
  });
  assert.equal(nb3.request.engine, "nano-banana-3");
  assert.equal(nb3.request.targetResolution, "4K");
  assert.equal(nb3.placeholder.modelId, "nano-banana-3");
  assert.equal(nb3.placeholder.modelName, "Quality HD · 4K");

  const seedvr = buildUpscaleSubmissionSpec("seedvr-x4", {
    projectId: "proj-1",
    imageData: "https://cdn.test/img.png",
  });
  assert.equal(seedvr.request.engine, "seedvr");
  assert.equal(seedvr.request.upscaleFactor, "x4");
  assert.equal(seedvr.placeholder.modelId, "fal-ai/seedvr/upscale/image");
  assert.equal(seedvr.placeholder.modelName, "Fast HD · 4×");
});

test("self-hosted upscale options keep dimensions and limits without price slots", () => {
  const sections = buildUpscaleOptionSections({ dims: { width: 1024, height: 1024 }, t });
  assert.equal(sections.length, 2);
  for (const option of sections.flatMap((section) => section.options)) {
    assert.equal(option.sublabel, undefined);
    assert.equal(option.approvedMicroUsd, undefined);
    assert.ok(option.label);
    assert.ok(option.description);
  }
  assert.equal(sections[0].options[2].disabled, true);
});
