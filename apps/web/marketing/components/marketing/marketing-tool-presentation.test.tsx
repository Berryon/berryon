import assert from "node:assert/strict";
import test from "node:test";
import { type ComponentProps, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { componentCopy } from "../../data/locales/components";
import { getLogoStylePrompts } from "../../data/logo-styles";
import { prompts } from "../../data/prompts";
import {
  getToolPageExampleSection,
  getToolPageGallerySection,
} from "../../data/tool-page-examples";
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
  assert.match(html, /marketing-tool-result-frame/);
  const ownExample = getToolPageGallerySection(characterSheetPage.slug, "en")?.examples[0];
  assert.ok(ownExample);
  assert.ok(html.includes(ownExample.src));
  assert.ok(html.includes(copy.exampleResult));
  assert.equal(html.includes(copy.promptEvidence.eyebrow), false);
  assert.doesNotMatch(html, new RegExp(prompt.thumbnail));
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
      status: "idle",
      submitDisabledReason: null,
      task: null,
      titleLevel: "h2",
      unresolvedPromptVariables: [],
    }),
  );

  assert.match(html, /data-presentation="model"/);
  assert.match(html, /marketing-tool-result-frame/);
  assert.match(html, new RegExp(copy.emptyResult));
  assert.equal(html.includes("bg-black"), false);
  assert.match(html, /marketing-tool-reference-image/);
  assert.match(html, /<textarea/);
  assert.doesNotMatch(html, /<select/);
  assert.doesNotMatch(html, new RegExp(prompt.description));
  assert.doesNotMatch(html, new RegExp(prompt.thumbnail));
  assert.match(html, /Format: 4:3/);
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
      resultLabel: "Processed output",
      emptyPreview: { src: "https://example.com/own-example.png", alt: "Own tool example" },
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
  assert.ok(html.includes("Processed output"));
  assert.equal(html.includes(copy.exampleResult), false);
  assert.equal(html.includes("https://example.com/own-example.png"), false);
});

const composerProps: ComponentProps<typeof MarketingToolComposer> = {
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
  modelHref: "/gpt-image-2",
  needsReferenceImage: true,
  onContinue: () => undefined,
  onOpenCanvas: () => undefined,
  onPromptChange: () => undefined,
  onPromptSelectChange: () => undefined,
  onReferenceFileChange: () => undefined,
  onSubmit: () => undefined,
  page: characterSheetPage,
  primaryResult: null,
  prompt: "Keep this input while reviewing the result",
  promptTextareaRef: { current: null },
  referenceImage: null,
  referenceImageError: null,
  resultAspectRatio: "4 / 5",
  runnerRef: { current: null },
  selectedPrompt: prompt,
  selectedPromptSlug: prompt.slug,
  sessionPending: false,
  showHeader: false,
  status: "idle",
  submitDisabledReason: null,
  task: null,
  titleLevel: "h2",
  unresolvedPromptVariables: [],
};

for (const slug of ["ai-character-sheet-generator", "ai-risograph-generator", "ai-age-filter"]) {
  for (const status of ["idle", "submitting", "polling", "failed", "succeeded"] as const) {
    test(`${slug} keeps its inputs, generation action and result across ${status}`, () => {
      const page = getToolPageBySlug(slug);
      assert.ok(page);
      const html = renderToStaticMarkup(
        createElement(MarketingToolComposer, {
          ...composerProps,
          page,
          status,
          hasActiveTask: status === "polling",
          error: status === "failed" ? "Generation failed. Try again." : null,
          primaryResult:
            status === "succeeded"
              ? { mediaId: "media-1", mediaType: "image", url: "https://example.com/result.png" }
              : null,
        }),
      );

      const ownExample =
        getToolPageExampleSection(slug, "en")?.examples[0]?.afterSrc ??
        getToolPageGallerySection(slug, "en")?.examples[0]?.src;
      assert.ok(ownExample);
      assert.equal(html.includes(ownExample), status === "idle");
      assert.equal(html.includes(copy.exampleResult), status === "idle");
      assert.match(html, /marketing-tool-reference-image/);
      assert.equal((html.match(/data-testid="marketing-tool-result-frame"/g) ?? []).length, 1);
      assert.ok(
        html.includes(
          slug === "ai-risograph-generator" ? copy.fixedStyle.generate : copy.generateResult,
        ),
      );
      if (status === "failed") assert.match(html, /Generation failed. Try again./);
      if (status === "submitting" || status === "polling") {
        assert.match(html, new RegExp(copy.generating));
      }
      if (status === "succeeded") assert.match(html, /https:\/\/example.com\/result.png/);
      if (slug === "ai-age-filter") {
        assert.match(html, /Keep this input while reviewing the result/);
      } else {
        assert.doesNotMatch(html, /<textarea/);
      }
    });
  }
}

test("hides the own-tool example while an existing task or error is being restored", () => {
  const ownExample = getToolPageGallerySection(characterSheetPage.slug, "en")?.examples[0];
  assert.ok(ownExample);
  for (const props of [
    { task: { id: "restored-task", status: "running" } as unknown as MarketingToolTaskSummary },
    { error: "Unable to restore the previous result." },
    { hasActiveTask: true },
  ]) {
    const html = renderToStaticMarkup(
      createElement(MarketingToolComposer, { ...composerProps, ...props }),
    );
    assert.equal(html.includes(ownExample.src), false);
  }
});

for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
  test(`${locale} labels idle examples separately from generated results`, () => {
    const localizedCopy = componentCopy[locale].marketingToolRunner;
    const panelProps: ComponentProps<typeof MarketingToolResultPanel> = {
      copy: localizedCopy,
      emptyPreview: { src: "https://example.com/own-example.png", alt: "Own tool example" },
      error: null,
      hasActiveTask: false,
      isContinuing: false,
      modelHref: null,
      onContinue: () => undefined,
      pageTitle: "Tool",
      primaryResult: null,
      presentation: "workspace",
      resultAspectRatio: "4 / 5",
      status: "idle",
      task: null,
    };
    const idle = renderToStaticMarkup(createElement(MarketingToolResultPanel, panelProps));
    assert.ok(idle.includes(localizedCopy.exampleResult));
    assert.equal(idle.includes(localizedCopy.promptEvidence.eyebrow), false);

    const succeeded = renderToStaticMarkup(
      createElement(MarketingToolResultPanel, {
        ...panelProps,
        status: "succeeded",
        primaryResult: {
          mediaId: "media-1",
          mediaType: "image",
          url: "https://example.com/result.png",
        },
      }),
    );
    assert.ok(succeeded.includes(localizedCopy.result));
    assert.equal(succeeded.includes(localizedCopy.exampleResult), false);
    assert.equal(succeeded.includes(panelProps.emptyPreview!.src), false);
  });
}

test("uses the selected logo style as its labeled example while keeping every style available", () => {
  const page = getToolPageBySlug("ai-logo-generator");
  assert.ok(page);
  const styles = getLogoStylePrompts();
  assert.equal(styles.length, 8);
  const selectedStyle = styles[2];
  const logoProps: ComponentProps<typeof MarketingToolComposer> = {
    ...composerProps,
    page,
    availablePrompts: styles,
    selectedPrompt: selectedStyle,
    selectedPromptSlug: selectedStyle.slug,
    isLogoGenerator: true,
    needsReferenceImage: false,
  };
  const idle = renderToStaticMarkup(createElement(MarketingToolComposer, logoProps));
  assert.ok(idle.includes(copy.exampleResult));
  assert.ok(idle.includes(`alt="${selectedStyle.title}"`));
  assert.ok(idle.includes(selectedStyle.thumbnail));
  assert.equal((idle.match(/aria-pressed="(?:true|false)"/g) ?? []).length, styles.length);
  assert.equal((idle.match(/aria-pressed="true"/g) ?? []).length, 1);
  for (const style of styles) assert.ok(idle.includes(style.title));

  const submitting = renderToStaticMarkup(
    createElement(MarketingToolComposer, { ...logoProps, status: "submitting" }),
  );
  assert.equal(submitting.includes(copy.exampleResult), false);
  assert.equal(submitting.includes(`alt="${selectedStyle.title}"`), false);
});
