import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "../lib/i18n";
import {
  applyGptImage2TryoutStyle,
  GPT_IMAGE_2_DEFAULT_TRYOUT_STYLE_ID,
  getGptImage2TryoutStarter,
  getGptImage2TryoutStyle,
  gptImage2TryoutStylePromptSlug,
  gptImage2TryoutStyles,
} from "./gpt-image-2-tryout-styles";

const serumPattern = /serum|botanical|Aurel|精华|セラム|세럼|dropper/i;

test("GPT Image 2 tryout styles are unique, serum-free, and reuse CDN stills", () => {
  const ids = gptImage2TryoutStyles.map((style) => style.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(getGptImage2TryoutStyle(undefined).id, GPT_IMAGE_2_DEFAULT_TRYOUT_STYLE_ID);
  assert.equal(getGptImage2TryoutStyle("missing").id, GPT_IMAGE_2_DEFAULT_TRYOUT_STYLE_ID);
  for (const style of gptImage2TryoutStyles) {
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
  const styled = applyGptImage2TryoutStyle(subject, "clay");
  assert.equal(styled.styleId, "clay");
  assert.equal(styled.promptSlug, gptImage2TryoutStylePromptSlug("clay"));
  assert.match(styled.prompt, /^A bowl of spicy mapo tofu/);
  assert.match(styled.prompt, /Style direction:/);
  assert.match(styled.prompt, /stop-motion clay/);
  const again = applyGptImage2TryoutStyle(styled.prompt, "clay");
  assert.equal(again.prompt, styled.prompt);
});

test("tryout starter stays subject-only and localized", () => {
  for (const locale of MARKETING_LOCALES) {
    const starter = getGptImage2TryoutStarter(locale);
    assert.equal(starter.slug, "gpt-image-2-tryout-subject");
    assert.equal(
      serumPattern.test(JSON.stringify(starter)),
      false,
      `${locale} starter leaked serum`,
    );
    assert.equal(starter.prompt.includes("Style direction:"), false);
  }
});
