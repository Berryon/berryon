import assert from "node:assert/strict";
import test from "node:test";
import { getPromptBySlug, getToolPageBySlug } from "../data";
import { getLocalizedPath, MARKETING_LOCALES } from "./i18n";
import { getLocalizedPromptDetailPath } from "./prompt-routes";
import { createToolPageJsonLd } from "./tool-page-json-ld";

test("prompt detail links and inline preset actions retain their distinct encoded hash protocols", () => {
  const page = getToolPageBySlug("photo-to-cartoon");
  assert.ok(page);
  const sourcePrompt = getPromptBySlug("navy-field-watch-packshot");
  assert.ok(sourcePrompt);
  const prompt = { ...sourcePrompt, slug: "portrait / 日本語 & ink" };
  for (const locale of MARKETING_LOCALES) {
    const jsonLd = createToolPageJsonLd({
      locale,
      page,
      prompts: [prompt],
      usesInlineToolRunner: true,
    });
    const list = jsonLd.find((item) => item["@type"] === "ItemList");
    assert.ok(list);
    const [entry] = list.itemListElement as Array<{
      url: string;
      item: { potentialAction: { target: { urlTemplate: string } } };
    }>;
    const detail = new URL(entry.url);
    assert.equal(`${detail.pathname}${detail.hash}`, getLocalizedPromptDetailPath(prompt, locale));
    assert.equal(detail.hash, `#prompt-grid-detail-${encodeURIComponent(prompt.slug)}`);
    assert.equal(decodeURIComponent(detail.hash.slice("#prompt-grid-detail-".length)), prompt.slug);
    const action = new URL(entry.item.potentialAction.target.urlTemplate);
    assert.equal(action.pathname, getLocalizedPath(page.route, locale));
    assert.equal(action.hash, `#prompt=${encodeURIComponent(prompt.slug)}`);
    assert.equal(decodeURIComponent(action.hash.slice("#prompt=".length)), prompt.slug);
  }
});
