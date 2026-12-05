import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "../lib/i18n";
import {
  applyNanoBanana2TryoutStyle,
  getNanoBanana2TryoutStarter,
  getNanoBanana2TryoutStyle,
  NANO_BANANA_2_DEFAULT_TRYOUT_STYLE_ID,
  nanoBanana2TryoutStylePromptSlug,
  nanoBanana2TryoutStyles,
} from "./nano-banana-2-tryout-styles";

const serumPattern = /serum|botanical|Aurel|精华|セラム|세럼|dropper/i;

test("Nano Banana 2 tryout styles reuse shared CDN previews and stay serum-free", () => {
  const ids = nanoBanana2TryoutStyles.map((style) => style.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(getNanoBanana2TryoutStyle(undefined).id, NANO_BANANA_2_DEFAULT_TRYOUT_STYLE_ID);
  assert.equal(getNanoBanana2TryoutStyle("missing").id, NANO_BANANA_2_DEFAULT_TRYOUT_STYLE_ID);
  for (const style of nanoBanana2TryoutStyles) {
    assert.equal(serumPattern.test(JSON.stringify(style)), false, `${style.id} leaked serum copy`);
    assert.ok(
      style.previewSrc.startsWith("/gpt-image-25/") ||
        style.previewSrc.startsWith("/style-collection/") ||
        style.previewSrc.startsWith("/photo-to-oil-painting/"),
    );
    assert.ok(style.guidance.length > 40);
  }
});

test("selected tryout style is appended at generate time without replacing the subject", () => {
  const subject = "A bowl of spicy mapo tofu on a worn wooden table.";
  const styled = applyNanoBanana2TryoutStyle(subject, "clay");
  assert.equal(styled.styleId, "clay");
  assert.equal(styled.promptSlug, nanoBanana2TryoutStylePromptSlug("clay"));
  assert.match(styled.prompt, /^A bowl of spicy mapo tofu/);
  assert.match(styled.prompt, /Style direction:/);
  assert.match(styled.prompt, /stop-motion clay/);
  const again = applyNanoBanana2TryoutStyle(styled.prompt, "clay");
  assert.equal(again.prompt, styled.prompt);
});

test("tryout starter stays subject-only and localized", () => {
  for (const locale of MARKETING_LOCALES) {
    const starter = getNanoBanana2TryoutStarter(locale);
    assert.equal(starter.slug, "nano-banana-2-tryout-subject");
    assert.equal(starter.recommendedModel, "nano-banana-2");
    assert.equal(
      serumPattern.test(JSON.stringify(starter)),
      false,
      `${locale} starter leaked serum`,
    );
    assert.equal(starter.prompt.includes("Style direction:"), false);
    assert.equal(starter.prompt.includes("giant panda"), false);
  }
  assert.notEqual(
    getNanoBanana2TryoutStarter("zh-CN").prompt,
    getNanoBanana2TryoutStarter("en").prompt,
  );
});
