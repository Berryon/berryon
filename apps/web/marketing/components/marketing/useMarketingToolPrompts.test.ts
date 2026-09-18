import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type RefObject } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getPromptBySlug } from "../../data";
import { extractPromptVariableDescriptors } from "../../lib/prompt-quality";
import { applyPromptVariableDefaults } from "../../lib/prompt-variable-fill";
import { fetchMarketingPromptDetail } from "./marketing-tool-prompts";
import { getCurrentPromptSlug, useMarketingToolPrompts } from "./useMarketingToolPrompts";

test("redirects removed watermark prompt slugs to current presets", () => {
  assert.equal(
    getCurrentPromptSlug("owned-image-watermark-cleanup"),
    "automatic-watermark-cleanup",
  );
  assert.equal(getCurrentPromptSlug("date-stamp-cleanup"), "automatic-watermark-cleanup");
  assert.equal(getCurrentPromptSlug("product-overlay-cleanup"), "automatic-watermark-cleanup");
  assert.equal(
    getCurrentPromptSlug("diagonal-dashboard-watermark-cleanup"),
    "automatic-watermark-cleanup",
  );
  assert.equal(getCurrentPromptSlug("ai-generated-badge-cleanup"), "automatic-watermark-cleanup");
  assert.equal(getCurrentPromptSlug(null), "");
});

test("preserves raw prompt variables while applying defaults only to the editable draft", async () => {
  const prompt = await fetchMarketingPromptDetail(
    "archive-e-commerce-main-image-ice-cold-cola-splash-ad",
  );

  assert.ok(prompt);
  assert.equal(prompt, getPromptBySlug(prompt.slug));
  const rawPrompt = prompt.prompt;
  assert.match(rawPrompt, /\{argument/);
  assert.deepEqual(
    extractPromptVariableDescriptors(rawPrompt).map(({ name }) => name),
    ["brand name", "product subtitle", "tagline text"],
  );

  const editableDraft = applyPromptVariableDefaults(rawPrompt);
  assert.match(editableDraft, /REFRESH/);
  assert.match(editableDraft, /ICE COLD/);
  assert.doesNotMatch(editableDraft, /\{argument/);
  assert.equal(prompt.prompt, rawPrompt);
  assert.equal(await fetchMarketingPromptDetail("missing-prompt"), null);
});

test("starts model generators without selecting or copying the first example", () => {
  const example = getPromptBySlug("navy-field-watch-packshot");
  assert.ok(example);
  const availablePrompts = [example];

  function Probe() {
    const state = useMarketingToolPrompts({
      pageSlug: "gpt-image-2-5",
      prompts: availablePrompts,
      promptTextareaRef: { current: null } as RefObject<HTMLTextAreaElement | null>,
      runnerRef: { current: null } as RefObject<HTMLElement | null>,
      startBlank: true,
    });
    return createElement(
      "output",
      null,
      `${state.selectedPromptSlug}|${state.prompt}|${String(Boolean(state.selectedPrompt))}`,
    );
  }

  assert.equal(renderToStaticMarkup(createElement(Probe)), "<output>||false</output>");
});
