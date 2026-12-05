import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { i18n, i18nReady } from "@/i18n";
import { FixedImageOperationTool } from "../../../marketing/components/marketing/FixedImageOperationTool";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import { getToolPageBySlug } from "../../../marketing/data/tools";
import { HOME_TOOL_CATALOG, type LocalBrowserToolSlug } from "./home-tool-catalog";
import { LocalImageToolStudio } from "./local-image-tool-studio";

test("compact AI tool studios render interactive compare stage and controls without public chrome", async () => {
  await i18nReady;
  await i18n.changeLanguage("en");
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
    assert.match(markup, /data-tool-compare-stage/);
    assert.match(markup, /data-tool-compare-slider/);
    assert.doesNotMatch(markup, /my-generations|<h1|open full canvas/i);
    if (slug === "ai-image-upscaler") assert.match(markup, /2×/);
    if (slug === "ai-background-changer") assert.match(markup, /maxlength="300"/i);
    if (slug === "ai-watermark-remover") assert.match(markup, /permission/i);
  }
});

test("home tool catalog curates AI and local utilities without style filter bloat", () => {
  const aiTools = HOME_TOOL_CATALOG.filter((tool) => tool.kind === "ai");
  const localTools = HOME_TOOL_CATALOG.filter((tool) => tool.kind === "local");
  assert.equal(aiTools.length, 4);
  assert.ok(localTools.length >= 5);
  assert.ok(localTools.some((tool) => tool.slug === "social-media-image-resizer"));
  assert.ok(localTools.some((tool) => tool.slug === "image-resizer"));
  assert.ok(localTools.some((tool) => tool.slug === "batch-image-cropper"));
});

test("local image tool studios render localized guides and controls in zh-CN", async () => {
  await i18nReady;
  await i18n.changeLanguage("zh-CN");
  const slugs: LocalBrowserToolSlug[] = [
    "image-resizer",
    "batch-image-cropper",
    "image-compressor",
    "image-converter",
  ];
  for (const slug of slugs) {
    const markup = renderToStaticMarkup(<LocalImageToolStudio slug={slug} />);
    assert.match(markup, /type="file"/);
    assert.match(markup, /用这张示例图试试/);
    assert.match(markup, /data-home-local-tool-studio/);
  }
});
