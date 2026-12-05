import assert from "node:assert/strict";
import test from "node:test";
import { gptImage2TryoutStyles } from "./gpt-image-2-tryout-styles";
import {
  applyMarketingTryoutStyle,
  getMarketingTryoutStyle,
  localizeMarketingTryoutStyle,
} from "./marketing-tryout-style";

test("tryout style helper localizes, falls back, and appends guidance without replacing the subject", () => {
  const clay = getMarketingTryoutStyle(gptImage2TryoutStyles, "clay");
  assert.equal(clay?.id, "clay");
  assert.equal(getMarketingTryoutStyle(gptImage2TryoutStyles, "missing")?.id, "photoreal");
  assert.equal(getMarketingTryoutStyle([], "clay"), undefined);

  const item = localizeMarketingTryoutStyle(clay!, "zh-CN");
  assert.equal(item.title, "手捏黏土");
  assert.match(item.preview, /黏土/);

  const subject = "A bowl of spicy mapo tofu on a worn wooden table.";
  const styled = applyMarketingTryoutStyle(subject, clay, "gpt-image-2-style");
  assert.equal(styled.styleId, "clay");
  assert.equal(styled.promptSlug, "gpt-image-2-style-clay");
  assert.match(styled.prompt, /^A bowl of spicy mapo tofu/);
  assert.match(styled.prompt, /Style direction:/);
  assert.match(styled.prompt, /stop-motion clay/);
  assert.equal(
    applyMarketingTryoutStyle(styled.prompt, clay, "gpt-image-2-style").prompt,
    styled.prompt,
  );
  assert.deepEqual(applyMarketingTryoutStyle(subject, undefined, "gpt-image-2-style"), {
    prompt: subject,
    promptSlug: "",
    styleId: "",
  });
});
