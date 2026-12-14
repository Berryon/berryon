import assert from "node:assert/strict";
import test from "node:test";
import { BROWSER_IMAGE_TOOL_IDS } from "../data/browser-image-tools";
import {
  getAlternateLinks,
  getLocalizedPath,
  resolveLocaleFromLanguageTag,
  resolveLocaleFromLanguageTags,
} from "./i18n";

test("alternate links can be limited to locales that actually exist", () => {
  assert.deepEqual(getAlternateLinks("/guides/canvas", ["zh-CN"]), [
    {
      href: "/zh-CN/guides/canvas",
      hreflang: "zh-CN",
      locale: "zh-CN",
    },
  ]);
});

test("resolves supported browser language tags to marketing locales", () => {
  assert.equal(resolveLocaleFromLanguageTag("zh-CN"), "zh-CN");
  assert.equal(resolveLocaleFromLanguageTag("zh-Hans"), "zh-CN");
  assert.equal(resolveLocaleFromLanguageTag("zh"), "zh-CN");
  assert.equal(resolveLocaleFromLanguageTag("ZH;q=0.8"), "zh-CN");
  assert.equal(resolveLocaleFromLanguageTag("zhx"), undefined);
  assert.equal(resolveLocaleFromLanguageTag("ja-JP"), "ja");
  assert.equal(resolveLocaleFromLanguageTag("ko-KR"), "ko");
  assert.equal(resolveLocaleFromLanguageTag("en-US"), "en");
});

test("uses the first supported locale from browser language preferences", () => {
  assert.equal(resolveLocaleFromLanguageTags(["fr-FR", "ja-JP", "en-US"]), "ja");
  assert.equal(resolveLocaleFromLanguageTags(["fr-FR", "de-DE"]), undefined);
  assert.equal(resolveLocaleFromLanguageTags(["zh-TW;q=0.9", "en-US;q=0.8"]), "zh-CN");
});

test("localizes paths without dropping prompt detail hashes", () => {
  assert.equal(
    getLocalizedPath("/prompts#prompt-grid-detail-comparison-infographic", "zh-CN"),
    "/zh-CN/prompts#prompt-grid-detail-comparison-infographic",
  );
  assert.equal(
    getLocalizedPath("/zh-CN/prompts#prompt-grid-detail-comparison-infographic", "en"),
    "/prompts#prompt-grid-detail-comparison-infographic",
  );
});

test("English-only browser tools have one canonical destination across all locales", () => {
  for (const id of BROWSER_IMAGE_TOOL_IDS) {
    if (id === "webp-to-jpg") continue;
    for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
      const toolPath: string = `/${locale}/${id}?source=tools#output`;
      assert.equal(getLocalizedPath(toolPath, locale), `/${id}?source=tools#output`);
      assert.deepEqual(getAlternateLinks(`/${id}`), [
        { href: `/${id}`, hreflang: "en", locale: "en" },
      ]);
    }
  }
  assert.equal(
    getLocalizedPath("/ai-character-sheet-generator", "ja"),
    "/ja/ai-character-sheet-generator",
  );
});

test("webp-to-jpg keeps a localized path for each marketing locale", () => {
  assert.equal(getLocalizedPath("/webp-to-jpg", "en"), "/webp-to-jpg");
  assert.equal(getLocalizedPath("/webp-to-jpg", "zh-CN"), "/zh-CN/webp-to-jpg");
  assert.equal(
    getLocalizedPath("/ja/webp-to-jpg?batch=1#output", "ja"),
    "/ja/webp-to-jpg?batch=1#output",
  );
  assert.equal(
    getAlternateLinks("/webp-to-jpg")
      .map((link) => link.locale)
      .join(","),
    "en,zh-CN,ja,ko",
  );
});
