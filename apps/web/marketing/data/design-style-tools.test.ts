import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "../lib/i18n";
import {
  designStyleSlugs,
  getDesignStyleExamples,
  getDesignStyleSections,
  getDesignStyleTryExampleLabel,
} from "./design-style-tools";
import { getInternalToolPrompts, isFixedStyleMarketingTool } from "./internal-tool-prompts";
import { getToolPageBySlug, isInlineMarketingToolSlug } from "./tools";

test("dreamcore and Fauvism use localized upload-driven fixed styles and distinct examples", () => {
  const sources = new Set<string>();
  for (const locale of MARKETING_LOCALES) {
    for (const slug of designStyleSlugs) {
      const page = getToolPageBySlug(slug, locale);
      const example = getDesignStyleExamples(slug, locale)?.examples[0];
      const [prompt] = getInternalToolPrompts(slug);
      assert.ok(page?.title && page.description && page.faqs.length >= 4);
      assert.equal(page.requiresReferenceImage, true);
      assert.equal(page.heroMode, "reference-redraw");
      assert.equal(isInlineMarketingToolSlug(slug), true);
      assert.equal(isFixedStyleMarketingTool(slug), true);
      assert.equal(prompt?.slug, page.promptPresetIds[0]);
      assert.equal(prompt?.prompt, "");
      assert.equal(prompt?.recommendedModel, "gpt-image-2.5-flare");
      assert.ok(example?.beforeSrc && example.afterSrc && example.note);
      assert.ok(getDesignStyleSections(slug, locale)?.steps.length);
      assert.ok(getDesignStyleTryExampleLabel(locale));
      if (locale === "en") {
        assert.equal(sources.has(example.beforeSrc), false);
        sources.add(example.beforeSrc);
      }
    }
  }
});
