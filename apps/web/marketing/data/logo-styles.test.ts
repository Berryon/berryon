import assert from "node:assert/strict";
import test from "node:test";
import { buildLogoGenerationPrompt } from "../../../api/src/routes/marketing-tools/logo-prompts";
import { MARKETING_LOCALES } from "../lib/i18n";
import { getLogoStylePrompts, logoExamples } from "./logo-styles";

test("every localized logo style is accepted by the API with both requested models", () => {
  for (const locale of MARKETING_LOCALES) {
    const styles = getLogoStylePrompts(locale);
    assert.equal(styles.length, 8);
    for (const style of styles) {
      assert.deepEqual(style.compatibleModels, ["gpt-image-2.6-flare", "nano-banana-2.1"]);
      const example = logoExamples.find((item) => item.slug === style.slug);
      assert.ok(example);
      const result = buildLogoGenerationPrompt({
        promptSlug: style.slug,
        userBrief: example.brief,
      });
      assert.ok(result, style.slug);
      assert.ok(result.prompt.endsWith(example.brief));
      assert.equal(result.prompt.split("User brand brief:").length, 2);
      assert.ok(result.prompt.includes("not a presentation board"));
    }
  }
  for (const promptSlug of ["made-up", "constructor", "__proto__"]) {
    assert.equal(buildLogoGenerationPrompt({ promptSlug, userBrief: "Test" }), null);
  }
  for (const promptSlug of ["logo-style-minimal-geometric", "logo-style-wordmark"]) {
    assert.equal(
      buildLogoGenerationPrompt({ promptSlug, userBrief: "Legacy" })?.promptSlug,
      promptSlug,
    );
  }
});
