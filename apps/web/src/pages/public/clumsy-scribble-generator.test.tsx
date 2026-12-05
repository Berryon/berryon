import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { productListingMeta } from "../../../marketing/data/locales/listing-meta";
import { uglyStylePageCopy } from "../../../marketing/data/locales/ugly-style";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import ClumsyScribbleGeneratorPage, {
  getClumsyScribblePrompts,
  getClumsyScribbleToolPage,
  handle,
  meta,
} from "./clumsy-scribble-generator";

const softTitles = {
  en: "Clumsy Scribble Generator",
  "zh-CN": "笨拙涂鸦生成器",
  ja: "Clumsy Scribble 画像生成",
  ko: "Clumsy Scribble 이미지 생성기",
} as const;

const leadOutcomePattern = {
  en: /wedding couple/i,
  "zh-CN": /婚礼情侣/,
  ja: /結婚式カップル/,
  ko: /웨딩 커플/,
} as const;

const retiredCatPattern = {
  en: /cat/i,
  "zh-CN": /猫/,
  ja: /猫/,
  ko: /고양이/,
} as const;

const secondOutcomePattern = {
  en: /sneaker/i,
  "zh-CN": /球鞋/,
  ja: /スニーカー/,
  ko: /운동화/,
} as const;

const thirdOutcomePattern = {
  en: /plant/i,
  "zh-CN": /盆栽/,
  ja: /植木鉢/,
  ko: /화분/,
} as const;

const proofSources = [
  "/ugly-style/source-couple.webp",
  "/ugly-style/ugly-doodle-couple.webp",
  "/ugly-style/source-objects.webp",
  "/ugly-style/ugly-doodle-objects.webp",
  "/ugly-style/source-plant.webp",
  "/ugly-style/ugly-doodle-plant.webp",
] as const;

const exampleMedia = [
  {
    beforeSrc: "/ugly-style/source-couple.webp",
    beforeAlt: "A wedding couple in formal dress before scribble conversion",
    afterSrc: "/ugly-style/ugly-doodle-couple.webp",
    afterAlt: "Wedding couple redrawn as a clumsy MS Paint scribble",
  },
  {
    beforeSrc: "/ugly-style/source-objects.webp",
    beforeAlt: "Source image of a red sneaker and camera before ugly style redraw",
    afterSrc: "/ugly-style/ugly-doodle-objects.webp",
    afterAlt: "Clumsy Scribble image of a sneaker and camera redrawn as a bad mouse doodle",
  },
  {
    beforeSrc: "/ugly-style/source-plant.webp",
    beforeAlt: "Source image of a potted houseplant before ugly style redraw",
    afterSrc: "/ugly-style/ugly-doodle-plant.webp",
    afterAlt: "Clumsy Scribble image of a houseplant redrawn with jagged pixel-like strokes",
  },
] as const;

function metaContent(metadata: ReturnType<typeof meta>, key: string) {
  const item = metadata?.find((entry) =>
    "name" in entry ? entry.name === key : "property" in entry && entry.property === key,
  );
  return item && "content" in item ? item.content : undefined;
}

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

test("Clumsy Scribble preserves the original localized page and runner configuration", () => {
  assert.equal(handle.indexable, true);

  for (const locale of MARKETING_LOCALES) {
    const copy = uglyStylePageCopy[locale];
    const page = getClumsyScribbleToolPage(locale);
    const prompts = getClumsyScribblePrompts(locale);
    const pathname = getLocalizedPath("/clumsy-scribble-generator", locale);
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(ClumsyScribbleGeneratorPage),
      ),
    );

    for (const value of [
      copy.badge,
      copy.title,
      copy.body,
      copy.runnerTitle,
      copy.runnerBody,
      copy.primaryKeyword,
      copy.tryPrompt,
      copy.viewExamples,
      ...copy.chips,
      copy.beforeLabel,
      copy.afterLabel,
      copy.styleRule,
      copy.styleRuleBody,
      copy.result,
      copy.resultBody,
      copy.examplesEyebrow,
      copy.examplesTitle,
      copy.examplesBody,
      copy.howEyebrow,
      copy.howTitle,
      copy.finalTitle,
      copy.finalBody,
      ...copy.steps.flat(),
      ...copy.faqs.flat(),
      ...copy.examples.flatMap(({ title, note }) => [title, note]),
    ]) {
      assert.ok(html.includes(escaped(value)), `${locale}: missing page copy ${value}`);
    }

    for (const example of exampleMedia) {
      for (const value of Object.values(example)) {
        assert.ok(html.includes(escaped(value)), `${locale}: missing example value ${value}`);
      }
    }

    assert.equal(page.title, copy.runnerTitle);
    assert.equal(page.description, copy.runnerBody);
    assert.equal(page.heroMode, "reference-redraw");
    assert.equal(page.requiresReferenceImage, true);
    assert.deepEqual(page.relatedTools, [
      "ai-background-remover",
      "ai-image-upscaler",
      "photo-to-comic",
    ]);
    assert.deepEqual(page.promptPresetIds, ["clumsy-scribble-ms-paint-redraw"]);
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0]?.slug, "clumsy-scribble-ms-paint-redraw");
    assert.equal(prompts[0]?.title, copy.promptTitle);
    assert.equal(prompts[0]?.description, copy.promptDescription);
    assert.equal(prompts[0]?.recommendedModel, "gpt-image-2.6-flare");
    assert.equal(prompts[0]?.aspectRatio, "1 / 1");
    assert.match(prompts[0]?.prompt ?? "", /most clumsy, scribbly, and utterly pathetic/);
    assert.deepEqual(prompts[0]?.suggestedParams, { aspectRatio: "1:1", outputs: 1 });

    assert.ok(html.includes('id="marketing-tool-runner"'));
    assert.ok(html.includes('data-testid="marketing-tool-runner"'));
    assert.ok(html.includes('id="clumsy-scribble-examples"'));
    assert.ok(html.includes('data-testid="clumsy-scribble-examples"'));

    const schemaMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(schemaMatch, `${locale}: missing FAQ JSON-LD`);
    const schema = JSON.parse(schemaMatch[1]);
    assert.equal(schema["@type"], "FAQPage");
    assert.deepEqual(
      schema.mainEntity.map((entry: { name: string }) => entry.name),
      copy.faqs.map(([question]) => question),
    );

    const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(metadata, `${locale}: missing route metadata`);
    assert.ok(metadata.some((item) => "title" in item && item.title === copy.seoTitle));
    assert.ok(
      metadata.some(
        (item) =>
          "property" in item &&
          item.property === "og:image" &&
          item.content === marketingAssetUrl("/ugly-style/ugly-doodle-couple.webp"),
      ),
    );
    assert.equal(metaContent(metadata, "description"), copy.seoDescription);
    if (locale === "en" || locale === "zh-CN") {
      const socialDescription =
        "seoSocialDescription" in copy ? copy.seoSocialDescription : undefined;
      assert.notEqual(copy.seoDescription, productListingMeta[locale].description);
      assert.equal(
        metaContent(metadata, "og:description"),
        socialDescription ?? copy.seoDescription,
      );
      assert.equal(
        metaContent(metadata, "twitter:description"),
        socialDescription ?? copy.seoDescription,
      );
      assert.ok(
        copy.seoDescription.length >= 70 && copy.seoDescription.length <= 160,
        `${locale}: seoDescription length ${copy.seoDescription.length}`,
      );
    } else {
      assert.equal(metaContent(metadata, "og:description"), copy.seoDescription);
      assert.equal(metaContent(metadata, "twitter:description"), copy.seoDescription);
    }

    assert.notEqual(copy.title, softTitles[locale], `${locale}: H1 is still the soft tool name`);
    assert.equal(
      copy.seoTitle.startsWith(softTitles[locale]),
      false,
      `${locale}: title still leads with the soft tool name`,
    );
    const outcomeCopy =
      locale === "en" || locale === "zh-CN"
        ? [copy.title, copy.seoTitle]
        : [copy.title, copy.seoTitle, copy.seoDescription];
    for (const value of outcomeCopy) {
      const leadAt = value.search(leadOutcomePattern[locale]);
      const sneakerAt = value.search(secondOutcomePattern[locale]);
      assert.ok(leadAt >= 0, `${locale}: missing wedding couple outcome in ${value}`);
      assert.ok(
        sneakerAt > leadAt,
        `${locale}: wedding couple must lead the sneaker outcome in ${value}`,
      );
      assert.match(
        value,
        thirdOutcomePattern[locale],
        `${locale}: missing plant outcome in ${value}`,
      );
      assert.doesNotMatch(
        value,
        retiredCatPattern[locale],
        `${locale}: cat is still the lead outcome in ${value}`,
      );
      assert.equal(/serum|botanical/i.test(value), false, `${locale}: serum claim in ${value}`);
    }
    assert.match(copy.examples[0]?.title ?? "", leadOutcomePattern[locale]);
    assert.match(copy.examples[0]?.note ?? "", leadOutcomePattern[locale]);
    assert.doesNotMatch(copy.examples[0]?.title ?? "", retiredCatPattern[locale]);
    assert.doesNotMatch(copy.examples[0]?.note ?? "", retiredCatPattern[locale]);

    const h1 = html.match(/<h1\b[^>]*>([^<]*)<\/h1>/);
    assert.equal(h1?.[1], escaped(copy.title), `${locale}: visible H1`);
    const proofAt = html.indexOf('data-testid="clumsy-scribble-proof-strip"');
    const headingAt = html.indexOf("<h1");
    const runnerAt = html.indexOf('id="marketing-tool-runner"');
    assert.ok(proofAt >= 0 && proofAt < headingAt, `${locale}: hero must lead with proofs`);
    assert.ok(proofAt < runnerAt, `${locale}: proofs must precede the runner`);
    const proofHtml = html.slice(proofAt, headingAt);
    let previousProofAt = -1;
    for (const src of proofSources) {
      const at = proofHtml.indexOf(src);
      assert.ok(at > previousProofAt, `${locale}: hero proof order ${src}`);
      previousProofAt = at;
    }
    assert.equal(
      proofHtml.includes("/style-collection/scribble-"),
      false,
      `${locale}: hero still leads with the orange cat`,
    );
    const examplesAt = html.indexOf('id="clumsy-scribble-examples"');
    const examplesHtml = html.slice(examplesAt);
    let previousExampleAt = -1;
    for (const src of proofSources) {
      const at = examplesHtml.indexOf(src);
      assert.ok(at > previousExampleAt, `${locale}: example card order ${src}`);
      previousExampleAt = at;
    }
    assert.equal(/serum|botanical/i.test(proofHtml), false, `${locale}: hero proof uses serum`);
    assert.equal((html.match(/data-testid="image-comparison-fallback"/g) ?? []).length, 4);
    assert.equal((html.match(/data-testid="clumsy-scribble-example-slider"/g) ?? []).length, 3);
  }
});
