import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { pageCopy } from "../../../marketing/data/locales/pages";
import { promptLibraryProof } from "../../../marketing/data/prompt-library-proof";
import { MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import PromptLibraryPage, { meta } from "./prompt-library";

const serumSources = [
  "botanical-serum",
  "social-ad-variant",
  "cinematic-product-push-in",
  "comparison-infographic",
  "marketplace-detail",
  "coffee-table-editorial",
];

test("prompt library SERP copy names prompts and the models that made the stills", () => {
  for (const locale of MARKETING_LOCALES) {
    const copy = pageCopy[locale].prompts.index;
    const visible = [
      copy.seoTitle,
      copy.seoDescription,
      copy.title,
      copy.body,
      copy.faqTitle,
      ...copy.faqs.flatMap((faq) => [faq.question, faq.answer]),
    ].join("\n");
    assert.equal(copy.seoTitle.includes("Berryon"), true, locale);
    assert.equal(copy.seoTitle.length <= 60, true, `${locale} title ${copy.seoTitle.length}`);
    assert.equal(
      copy.seoDescription.length <= 155,
      true,
      `${locale} description ${copy.seoDescription.length}`,
    );
    assert.equal(
      /prompt library|提示词库|プロンプトライブラリ|프롬프트 라이브러리/i.test(copy.title),
      false,
    );
    assert.match(copy.seoTitle, /GPT Image 2/);
    assert.match(copy.seoDescription, /GPT Image 2/);
    assert.match(copy.seoDescription, /Seedance 2\.0/);
    assert.match(copy.title, /GPT Image 2/);
    assert.match(copy.body, /GPT Image 2/);
    assert.match(copy.body, /Nano Banana 2/);
    assert.match(copy.body, /Seedance 2\.0/);
    assert.equal(copy.faqs.length >= 3 && copy.faqs.length <= 5, true, locale);
    assert.match(copy.faqTitle, /GPT Image/);
    assert.equal(/seedream/i.test(visible), false, locale);
    assert.equal(/serum|botanical|精华液|血清/.test(visible), false, locale);
    assert.equal(/default|默认|デフォルト|기본값/.test(`${copy.seoTitle}\n${copy.body}`), false);
    assert.equal(copy.proof.watch.length > 0, true);
    assert.equal(copy.proof.sneakers.length > 0, true);
    assert.equal(copy.proof.desk.length > 0, true);
    assert.equal(copy.proof.exploded.length > 0, true);
    assert.equal(copy.proof.poster.length > 0, true);
  }

  assert.equal(pageCopy.en.prompts.index.seoTitle, "Copy-Ready GPT Image 2 Prompts | Berryon");
  assert.equal(
    pageCopy.en.prompts.index.seoDescription,
    "Copy-ready prompts for GPT Image 2: field-watch packshot, analog desk, exploded dive watch, and fog-overpass poster. Motion tests use Seedance 2.0.",
  );
  assert.equal(
    pageCopy["zh-CN"].prompts.index.seoTitle,
    "可复制的 GPT Image 2 图片提示词 | Berryon",
  );
  assert.equal(
    pageCopy["zh-CN"].prompts.index.seoDescription,
    "可直接复制的 AI 图片提示词：野战表商品图、胶片桌面、爆炸潜水表、雾天天桥海报，由 GPT Image 2 生成。动效测试使用 Seedance 2.0。",
  );
  assert.equal(pageCopy.en.prompts.index.title, "Copy-ready AI image prompts for GPT Image 2.");
  assert.equal(pageCopy["zh-CN"].prompts.index.title, "可复制的 GPT Image 2 AI 图片提示词。");
  assert.match(pageCopy.en.prompts.index.faqs[1]?.answer ?? "", /brushed steel/);
  assert.match(pageCopy.en.prompts.index.faqs[2]?.answer ?? "", /Harbor 300/);
  assert.match(pageCopy["zh-CN"].prompts.index.faqs[1]?.answer ?? "", /拉丝钢壳/);
  assert.match(pageCopy["zh-CN"].prompts.index.faqs[2]?.answer ?? "", /Harbor 300/);
});

test("prompt library hero leads with non-skincare proof stills", () => {
  for (const pathname of ["/prompts", "/zh-CN/prompts"]) {
    const locale = pathname.startsWith("/zh-CN") ? "zh-CN" : "en";
    const copy = pageCopy[locale].prompts.index;
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(PromptLibraryPage)),
    );
    const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]) ?? [];
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.seoTitle));
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry && entry.name === "description" && entry.content === copy.seoDescription,
      ),
    );

    const proofAt = html.indexOf('data-testid="prompt-library-proof"');
    const libraryAt = html.indexOf('id="prompt-categories"');
    assert.ok(proofAt > 0 && libraryAt > proofAt, `${pathname}: proof strip must lead the library`);
    const proof = html.slice(proofAt, libraryAt);
    let cursor = 0;
    for (const item of promptLibraryProof) {
      const src = marketingAssetUrl(item.src);
      const at = proof.indexOf(src, cursor);
      assert.ok(at > cursor, `${pathname}: missing proof still ${item.src}`);
      cursor = at;
      assert.ok(proof.includes(copy.proof[item.id]), `${pathname}: missing ${item.id} label`);
    }
    for (const source of serumSources) {
      assert.equal(proof.includes(source), false, `${pathname}: ${source} leaked into the hero`);
    }
    assert.match(proof, /Seedance 2\.0/);
    assert.match(proof, /GPT Image 2/);
    assert.equal(/Seedance 2\.5 is the default|默认模型/.test(proof), false);
    assert.ok(html.includes('data-testid="prompt-category-nav"'));
    assert.ok(html.includes('id="gpt-image-prompt-guide"'));
    assert.ok(html.includes('"@type":"FAQPage"'));
    assert.ok(html.includes(copy.faqTitle));
    assert.ok(html.includes('data-testid="prompt-grid"'));
    const prefix = locale === "zh-CN" ? "/zh-CN" : "";
    for (const href of ["/gpt-image-2", "/seedance-2-0", "/seedance-2-5", "/nano-banana-2"]) {
      assert.ok(html.includes(`href="${prefix}${href}"`), `${pathname}: missing ${href}`);
    }
  }
});
