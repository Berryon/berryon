import assert from "node:assert/strict";
import test from "node:test";
import {
  estimateMarketingToolImageCredits,
  generateMarketingToolImage,
} from "@/lib/marketing-tool-client";
import { futureArtSlug, getFutureArtPreset } from "../../data/future-art";
import { isFixedStyleMarketingTool } from "../../data/internal-tool-prompts";
import { estimateMarketingToolCredits } from "../../lib/marketing-tools-api";
import { futureArtTextRatios } from "./marketing-tool-runner-types";

test("Future Art sends one quoted image for each text format and an automatically framed photo", async (t) => {
  const preset = getFutureArtPreset("en");
  const reference = "https://example.test/uploads/reference.webp";
  assert.equal(isFixedStyleMarketingTool(futureArtSlug), false);
  assert.equal(preset.prompt, "");
  assert.equal(preset.recommendedModel, "gpt-image-2.6-flare");
  const intercepted = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: true, data: { task: { id: "fixture-task" } } }),
  );
  for (const ratio of [...futureArtTextRatios, "auto"] as const) {
    const photo = ratio === "auto";
    const quote = estimateMarketingToolCredits(preset, {
      aspectRatio: ratio,
      referenceImageCount: Number(photo),
    });
    assert.ok(quote !== null);
    assert.equal(
      quote,
      estimateMarketingToolImageCredits(
        "gpt-image-2.6-flare",
        ratio,
        "1K",
        "medium",
        Number(photo),
      ),
    );
    await generateMarketingToolImage({
      toolSlug: futureArtSlug,
      promptSlug: preset.slug,
      model: "gpt-image-2.6-flare",
      aspectRatio: ratio,
      prompt: photo ? "" : "A lunar rover",
      referenceImageUrl: photo ? reference : undefined,
    });
    const [url, init] = intercepted.mock.calls.at(-1)!.arguments;
    assert.match(String(url), /\/api\/marketing-tools\/generate$/);
    assert.ok(new Headers(init?.headers).get("idempotency-key"));
    assert.deepEqual(JSON.parse(String(init?.body)), {
      toolSlug: "ai-future-art-generator",
      promptSlug: "future-art",
      ...(photo ? { referenceImages: [reference] } : { prompt: "A lunar rover" }),
      model: "gpt-image-2.6-flare",
      aspectRatio: ratio,
      imageSize: "1K",
      numberOfImages: 1,
      quality: "medium",
    });
  }
});
