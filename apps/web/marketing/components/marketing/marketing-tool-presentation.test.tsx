import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { componentCopy } from "../../data/locales/components";
import { prompts } from "../../data/prompts";
import { getToolPageBySlug } from "../../data/tools";
import type { MarketingToolTaskSummary } from "../../lib/marketing-tools-api";
import { MarketingToolComposer } from "./MarketingToolComposer";
import { MarketingToolPromptPreview } from "./MarketingToolPromptPreview";
import { MarketingToolResultPanel } from "./MarketingToolResultPanel";
import { MarketingToolRunSettings } from "./MarketingToolRunSettings";

const copy = componentCopy.en.marketingToolRunner;
const characterSheetPage = getToolPageBySlug("ai-character-sheet-generator");
const prompt = prompts.find((item) => item.slug === "navy-field-watch-packshot");

assert.ok(characterSheetPage);
assert.ok(prompt);

test("keeps character sheet generation upload-only", () => {
  const html = renderToStaticMarkup(
    createElement(MarketingToolComposer, {
      availablePrompts: [prompt],
      canSubmit: false,
      copy,
      error: null,
      fullCanvasUrl: "/canvas",
      hasActiveTask: false,
      hydrated: true,
      isAutomaticWatermarkTool: false,
      isContinuing: false,
      isLogoGenerator: false,
      isSignedIn: true,
      locale: "en",
      modelHref: null,
      needsReferenceImage: true,
      onContinue: () => undefined,
      onOpenCanvas: () => undefined,
      onPromptChange: () => undefined,
      onPromptSelectChange: () => undefined,
      onReferenceFileChange: () => undefined,
      onSubmit: () => undefined,
      page: characterSheetPage,
      primaryResult: null,
      prompt: "",
      promptTextareaRef: { current: null },
      referenceImage: null,
      referenceImageError: null,
      resultAspectRatio: "4 / 5",
      runnerRef: { current: null },
      selectedPrompt: prompt,
      selectedPromptSlug: prompt.slug,
      sessionPending: false,
      showHeader: true,
      showResultPanel: false,
      status: "idle",
      submitDisabledReason: null,
      task: null,
      titleLevel: "h1",
      unresolvedPromptVariables: [],
    }),
  );

  assert.match(html, /Upload source image/);
  assert.match(html, /marketing-tool-reference-image/);
  assert.doesNotMatch(html, /<select/);
  assert.doesNotMatch(html, /<textarea/);
});

test("shows preset preview, model, format, and estimated credits", () => {
  const html = renderToStaticMarkup(
    createElement(
      "div",
      null,
      createElement(MarketingToolPromptPreview, { copy: copy.promptEvidence, prompt }),
      createElement(MarketingToolRunSettings, { copy: copy.runSettings, prompt }),
    ),
  );

  assert.match(html, new RegExp(prompt.title));
  assert.ok(html.includes(prompt.thumbnail));
  assert.match(html, /GPT Image 2/);
  assert.match(html, /Format: 4:3/);
  assert.match(html, /8 credits/);
});

test("renders the model generator as a video-style control and preview workspace", () => {
  const html = renderToStaticMarkup(
    createElement(MarketingToolComposer, {
      availablePrompts: [prompt],
      canSubmit: true,
      copy,
      error: null,
      fullCanvasUrl: "/canvas",
      hasActiveTask: false,
      hydrated: true,
      isAutomaticWatermarkTool: false,
      isContinuing: false,
      isLogoGenerator: false,
      isSignedIn: true,
      locale: "en",
      modelHref: "/gpt-image-2-5",
      needsReferenceImage: true,
      onContinue: () => undefined,
      onOpenCanvas: () => undefined,
      onPromptChange: () => undefined,
      onPromptSelectChange: () => undefined,
      onReferenceFileChange: () => undefined,
      onSubmit: () => undefined,
      page: {
        ...characterSheetPage,
        slug: "gpt-image-2-5",
        title: "GPT Image 2.5",
        primaryKeyword: "GPT Image 2.5",
      },
      presentation: "model",
      primaryResult: null,
      prompt: "",
      promptTextareaRef: { current: null },
      referenceImage: null,
      referenceImageError: null,
      resultAspectRatio: "4 / 5",
      runnerRef: { current: null },
      selectedPrompt: undefined,
      selectedPromptSlug: "",
      sessionPending: false,
      showHeader: false,
      showResultPanel: false,
      status: "idle",
      submitDisabledReason: null,
      task: null,
      titleLevel: "h2",
      unresolvedPromptVariables: [],
    }),
  );

  assert.match(html, /data-presentation="model"/);
  assert.ok(html.includes("lg:grid-cols-[22rem_1fr]"));
  assert.ok(html.includes("max-h-[36rem]"));
  assert.ok(html.includes("mt-auto"));
  assert.equal(html.includes("bg-black"), false);
  assert.match(html, /marketing-tool-reference-image/);
  assert.match(html, /<textarea/);
  assert.doesNotMatch(html, /<select/);
  assert.doesNotMatch(html, new RegExp(prompt.description));
  assert.doesNotMatch(html, new RegExp(prompt.thumbnail));
  assert.match(html, /Format: 4:5/);
  assert.match(html, /8 credits/);
  assert.match(html, /Open full canvas/);
  assert.match(html, /Generate result/);
});

test("keeps result review, model handoff, and canvas continuation visible", () => {
  const html = renderToStaticMarkup(
    createElement(MarketingToolResultPanel, {
      copy,
      error: null,
      hasActiveTask: false,
      isContinuing: false,
      modelHref: "/gpt-image-2",
      onContinue: () => undefined,
      pageTitle: "GPT Image 2 for Creative Production",
      primaryResult: {
        mediaId: "media-1",
        mediaType: "image",
        url: "https://img.berryon.art/results/generated.png",
      },
      resultAspectRatio: "4 / 5",
      status: "succeeded",
      task: {
        id: "task-1",
        queuePosition: null,
        results: [
          {
            mediaId: "media-1",
            mediaType: "image",
            url: "https://img.berryon.art/results/generated.png",
          },
        ],
        status: "succeeded",
      } as unknown as MarketingToolTaskSummary,
    }),
  );

  assert.match(html, /https:\/\/img\.berryon\.art\/results\/generated\.png/);
  assert.match(html, /View larger/);
  assert.match(html, /First canvas asset/);
  assert.match(html, /View model/);
  assert.match(html, /Continue in canvas/);
  assert.match(html, /<button/);
});
