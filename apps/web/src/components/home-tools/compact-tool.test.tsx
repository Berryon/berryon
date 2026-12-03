import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { i18nReady } from "@/i18n";
import { FixedImageOperationTool } from "../../../marketing/components/marketing/FixedImageOperationTool";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import { getToolPageBySlug } from "../../../marketing/data/tools";

test("compact runners expose task controls without public navigation or private history", async () => {
  await i18nReady;
  const compact = { owner: "test-owner" };
  for (const slug of [
    "ai-background-remover",
    "ai-image-upscaler",
    "ai-watermark-remover",
    "ai-background-changer",
  ]) {
    const page = getToolPageBySlug(slug);
    const data = page ?? {
      slug,
      title: "Change background",
      description: "",
      primaryKeyword: "",
      requiresReferenceImage: true,
    };
    const markup = renderToStaticMarkup(
      page && ["ai-background-remover", "ai-image-upscaler"].includes(slug) ? (
        <FixedImageOperationTool compact={compact} page={page} />
      ) : (
        <MarketingToolRunner compact={compact} page={data} prompts={[]} />
      ),
    );
    assert.match(markup, /type="file"/);
    assert.doesNotMatch(markup, /my-generations|<h1|open full canvas/i);
    if (slug === "ai-image-upscaler") assert.match(markup, /2×/);
    if (slug === "ai-background-changer") assert.match(markup, /maxlength="300"/i);
    if (slug === "ai-watermark-remover") assert.match(markup, /permission/i);
  }
});
