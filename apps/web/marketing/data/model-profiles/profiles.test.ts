import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_REGISTRY, VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import {
  createGenerationParamsFromMarketingIntent,
  parseMarketingLaunchIntent,
} from "../../../src/lib/marketing-launch-intent";
import { getMarketingModelRoute } from "../../components/marketing/marketing-model-routing";
import { MARKETING_LOCALES } from "../../lib/i18n";
import { buildLaunchIntentUrl } from "../../lib/launch-intent";
import { marketingAssets } from "../../lib/marketing-assets";
import { modelPageRoutes, newModelPageSlugs } from "../model-routes";
import { modelProfileExamples } from "./examples";
import { modelProfiles } from "./index";

const models = { ...IMAGE_MODEL_REGISTRY, ...VIDEO_MODEL_REGISTRY };
test("new model introductions have localized, sourced content and exact model mappings", () => {
  assert.deepEqual(new Set(modelProfiles.map((page) => page.slug)), new Set(newModelPageSlugs));
  for (const page of modelProfiles) {
    assert.ok(publicRouteEntries.some((route) => route.path === page.slug));
    for (const id of page.modelIds) {
      assert.ok(id in models, id);
      assert.equal(modelPageRoutes[id], `/${page.slug}`);
      assert.equal(getMarketingModelRoute(id), `/${page.slug}`);
    }
    assert.ok(page.sources.length >= 2);
    for (const source of page.sources) assert.equal(new URL(source.href).protocol, "https:");
    for (const locale of MARKETING_LOCALES) {
      const copy = page.copy[locale];
      assert.ok(copy.headline && copy.summary && copy.limits);
      assert.equal(copy.capabilities.length, 3);
      if (locale !== "en") assert.notEqual(copy.summary, page.copy.en.summary);
    }
  }
});

test("every introduction has published examples from its own model with supported replay parameters", () => {
  assert.equal(
    new Set(modelProfileExamples.map((example) => example.id)).size,
    modelProfileExamples.length,
  );
  for (const page of modelProfiles) {
    const examples = modelProfileExamples.filter((example) => example.slug === page.slug);
    assert.ok(examples.length >= 1, page.slug);
    for (const example of examples) {
      assert.ok(page.modelIds.includes(example.modelId));
      const model = models[example.modelId as keyof typeof models];
      assert.ok((model.supportedAspectRatios as readonly string[]).includes(example.aspectRatio));
      assert.ok(marketingAssets[example.src]?.bytes > 0, example.src);
      if (example.beforeSrc) {
        assert.equal(example.kind, "image");
        assert.notEqual(example.beforeSrc, example.src);
        assert.ok(marketingAssets[example.beforeSrc]?.bytes > 0, example.beforeSrc);
      }
      if (example.kind === "video")
        assert.ok(example.poster && marketingAssets[example.poster]?.bytes > 0);
      for (const locale of MARKETING_LOCALES) {
        assert.ok(example.title[locale]);
        assert.ok(example.observation[locale]);
      }
      assert.ok(example.prompt.length > 40);
      const launch = new URL(
        buildLaunchIntentUrl({
          modelId: example.modelId,
          prompt: example.prompt,
          params: {
            aspectRatio: example.aspectRatio,
            imageSize: example.imageSize,
            duration: example.duration,
            resolution: example.resolution,
          },
        }),
        "https://berryon.ai",
      );
      const intent = parseMarketingLaunchIntent(launch.searchParams.get("intent"));
      assert.equal(intent?.prompt, example.prompt);
      const params = createGenerationParamsFromMarketingIntent(intent);
      const selectedModel =
        params.mediaMode === "image" ? params.currentModel.id : params.currentVideoModel.id;
      assert.equal(selectedModel, example.modelId);
      if (example.imageSize) assert.equal(params.imageSize, example.imageSize);
    }
  }
});

test("examples keep media paths unique and prompts model-specific", () => {
  const mediaPaths = modelProfileExamples.flatMap((example) =>
    example.poster ? [example.src, example.poster] : [example.src],
  );
  assert.equal(new Set(mediaPaths).size, mediaPaths.length);

  for (let index = 0; index < modelProfileExamples.length; index += 1) {
    for (let otherIndex = index + 1; otherIndex < modelProfileExamples.length; otherIndex += 1) {
      const example = modelProfileExamples[index];
      const other = modelProfileExamples[otherIndex];
      if (example.slug !== other.slug || example.slug !== "midjourney")
        assert.notEqual(example.prompt, other.prompt, `${example.id} / ${other.id}`);
    }
  }
});

test("Nano Banana 2.1 remains a distinct model page with constrained reference edits", async () => {
  const { getDiscoveryTools } = await import("../tool-discovery");
  const { getMainNavigation } = await import("../navigation");
  const profile = modelProfiles.find((page) => page.slug === "nano-banana-2-1");
  assert.ok(profile);
  assert.deepEqual(profile.modelIds, ["nano-banana-2.1"]);
  assert.equal(modelPageRoutes["nano-banana-2"], "/nano-banana-2");
  assert.equal(modelPageRoutes["nano-banana-2.1"], "/nano-banana-2-1");
  const config = IMAGE_MODEL_REGISTRY["nano-banana-2.1"];
  assert.deepEqual(config.supportedSizes, ["1K", "2K", "4K"]);
  assert.equal(config.maxImages, 1);
  assert.equal(config.supportsN, false);
  assert.equal(config.maxReferenceImages, 14);
  for (const locale of MARKETING_LOCALES) {
    const path = locale === "en" ? "/nano-banana-2-1" : `/${locale}/nano-banana-2-1`;
    assert.ok(publicPrerenderPaths.includes(path));
    const copy: import("./types").ModelProfileCopy = profile.copy[locale];
    assert.ok(
      copy.faqs.some(
        (faq) => faq.answer.includes("Nano Banana 2.1") && faq.answer.includes("Nano Banana 2"),
      ),
    );
    assert.equal(copy.limits.includes("medium"), false);
    const discovery = getDiscoveryTools(locale).find((tool) => tool.href === "/nano-banana-2-1");
    assert.equal(discovery?.category, "design");
    assert.equal(discovery?.body, copy.summary);
    const modelLinks = getMainNavigation(locale)[1].groups?.flatMap((group) => group.links);
    assert.ok(modelLinks?.some((link) => link.href === "/nano-banana-2-1"));
  }
  const examples = modelProfileExamples.filter((item) => item.slug === profile.slug);
  assert.equal(examples.length, 2);
  assert.equal(examples[0].src, "/nano-banana-2-1/typography.webp");
  assert.equal(examples[1].beforeSrc, "/nano-banana-2-1/product-source.webp");
  assert.equal(examples[1].src, "/nano-banana-2-1/product-edit.webp");
});
