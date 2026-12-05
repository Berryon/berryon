import assert from "node:assert/strict";
import test from "node:test";
import { getChangelogContent } from "./changelog-loader";
import { getToolPageGallerySection } from "./tool-page-examples";
import { getToolPageStandardSections } from "./tool-page-standard-sections";

test("core operation sections are translated without dropping content", () => {
  for (const slug of [
    "ai-character-sheet-generator",
    "ai-background-remover",
    "ai-watermark-remover",
    "ai-image-upscaler",
  ]) {
    const english = getToolPageStandardSections(slug, "en");
    for (const locale of ["zh-CN", "ja", "ko"] as const) {
      const translated = getToolPageStandardSections(slug, locale);
      for (const section of ["useCases", "steps", "limits"] as const) {
        assert.equal(translated[section].length, english[section].length);
        translated[section].forEach((item, index) => {
          assert.ok(item.title && item.body);
          assert.notEqual(item.title, english[section][index].title);
          assert.notEqual(item.body, english[section][index].body);
        });
      }
    }
  }
});

test("character galleries retain all original images with localized explanations", () => {
  const english = getToolPageGallerySection("ai-character-sheet-generator", "en")!;
  for (const locale of ["zh-CN", "ja", "ko"] as const) {
    const translated = getToolPageGallerySection("ai-character-sheet-generator", locale)!;
    assert.notEqual(translated.title, english.title);
    assert.notEqual(translated.body, english.body);
    assert.deepEqual(
      translated.examples.map((item) => item.src),
      english.examples.map((item) => item.src),
    );
    translated.examples.forEach((item, index) => {
      for (const field of ["alt", "title", "structure", "note"] as const) {
        assert.notEqual(item[field], english.examples[index][field]);
      }
    });
  }
});

test("changelog uses its existing Chinese edition and labels English fallback honestly", () => {
  const entry = {
    meta: { title: "Release", titleZh: "更新", version: "v1", date: "2026-09-12" },
    body: "Details",
    bodyZh: "详情",
  };
  assert.deepEqual(getChangelogContent(entry, "zh-CN"), {
    title: "更新",
    body: "详情",
    lang: "zh-CN",
  });
  for (const locale of ["en", "ja", "ko"] as const) {
    assert.deepEqual(getChangelogContent(entry, locale), {
      title: "Release",
      body: "Details",
      lang: "en",
    });
  }
});
