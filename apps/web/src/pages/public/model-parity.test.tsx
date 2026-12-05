import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getLocalizedModelPages } from "../../../marketing/data";
import { gptImage2Lookbook } from "../../../marketing/data/gpt-image-2-lookbook";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import GptImage2Page from "./gpt-image-2";
import LayerizePage from "./layerize";
import ModelPage from "./model-page";

function renderPage(Page: () => React.JSX.Element | null, pathname: string) {
  return renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(Page)),
  );
}

function readSchemas(html: string) {
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length > 0, "missing JSON-LD");
  return scripts.flatMap((script) => JSON.parse(script[1] ?? "[]"));
}

test("model pages preserve original JSON-LD and localized Seedance proof copy", () => {
  for (const locale of MARKETING_LOCALES) {
    const gptPath = getLocalizedPath("/gpt-image-2", locale);
    const gptPage = getLocalizedModelPages(locale).find((page) => page.slug === "gpt-image-2");
    assert.ok(gptPage);
    const gptSchemas = readSchemas(renderPage(GptImage2Page, gptPath));
    assert.deepEqual(
      gptSchemas.map((schema) => schema["@type"]),
      ["BreadcrumbList", "SoftwareApplication", "ItemList", "TechArticle", "FAQPage"],
    );
    assert.equal(gptSchemas[1].citation.length, gptPage.referenceLinks.length);
    assert.equal(
      gptSchemas[1].potentialAction.target.urlTemplate,
      `${gptSchemas[1].url}#model-generator`,
    );
    assert.equal(gptSchemas[2].itemListElement.length, gptImage2Lookbook.length);
    assert.equal(gptSchemas[4].mainEntity.length, gptPage.faqs.length);

    const seedancePath = getLocalizedPath("/seedance-2-0", locale);
    const seedancePage = getLocalizedModelPages(locale).find(
      (page) => page.slug === "seedance-2-0",
    );
    assert.ok(seedancePage);
    const seedanceHtml = renderPage(ModelPage, seedancePath);
    const seedanceSchemas = readSchemas(seedanceHtml);
    assert.equal(seedanceSchemas[0]["@type"], "BreadcrumbList");
    assert.equal(seedanceSchemas[1]["@type"], "FAQPage");
    assert.equal(seedanceSchemas[2]["@type"], "SoftwareApplication");
    assert.ok(seedanceHtml.includes(seedanceProofCopy[locale].title));
    assert.ok(seedanceHtml.includes(seedanceProofCopy[locale].body));
    assert.ok(seedanceHtml.includes(seedanceProofCopy[locale].promptLabel));
    assert.ok(seedanceHtml.includes(seedanceProofCopy[locale].compareCta));
    assert.ok(seedanceHtml.includes(seedanceProofCopy[locale].toolCta));
    assert.ok(seedanceHtml.includes(seedanceProofCopy[locale].volleyballTitle));
    assert.ok(seedanceHtml.includes(seedanceProofCopy[locale].potteryTitle));
    assert.equal((seedanceHtml.match(/<video\b/g) ?? []).length, 3);
    assert.ok(seedanceHtml.includes("volleyball-seedance-2.0.mp4"));
    assert.ok(seedanceHtml.includes("pottery-seedance-2.0.mp4"));
    assert.equal(seedanceHtml.includes("cinematic-motion-test"), false);
    assert.equal(/serum|botanical|essence|植物精华/i.test(seedanceHtml), false);
  }
});

test("layerize pages preserve original schemas and complete output features", () => {
  for (const locale of MARKETING_LOCALES) {
    const modelSchemas = readSchemas(
      renderPage(LayerizePage, getLocalizedPath("/seedream-5-pro-layerize", locale)),
    );
    assert.deepEqual(
      modelSchemas.map((schema) => schema["@type"]),
      ["BreadcrumbList", "FAQPage", "SoftwareApplication", "ItemList"],
    );
    assert.deepEqual(modelSchemas[2].featureList, [
      "AI image layer separation",
      "One base image plus up to 16 transparent PNG layers",
      "Transparent foreground layers",
      "Reconstructed background layer",
      "Individual PNG layer downloads",
      "ZIP archive download",
      "Editable canvas placement",
    ]);

    const categorySchemas = readSchemas(
      renderPage(LayerizePage, getLocalizedPath("/image-layer-separator", locale)),
    );
    assert.equal(categorySchemas[2]["@type"], "SoftwareApplication");
    assert.ok(categorySchemas.some((schema) => schema["@type"] === "HowTo"));
  }
});

const seedanceProofCopy = {
  en: {
    title: "Watch two real clips, then decide.",
    body: "These files are Seedance 2.0 text-to-video outputs at 15s · 720p · 16:9, not still-image stand-ins. One indoor volleyball rally, one pottery studio take. Audio is in the files; players stay muted until you unmute.",
    promptLabel: "GENERATION PROMPT",
    compareCta: "Same-prompt comparison with Seedance 2.5",
    toolCta: "Try the newer Seedance 2.5 tool",
    volleyballTitle: "Indoor volleyball rally",
    potteryTitle: "Pottery studio, one take",
  },
  "zh-CN": {
    title: "先看两段成片，再决定要不要生成。",
    body: "这是 Seedance 2.0 文生视频的实际输出：15 秒 · 720p · 16:9。一段室内排球回合，一段陶艺工坊一镜。成片含环境声，播放器默认静音。",
    promptLabel: "生成提示词",
    compareCta: "同提示词对比 Seedance 2.5",
    toolCta: "用更新的 Seedance 2.5 工具生成",
    volleyballTitle: "室内排球回合",
    potteryTitle: "陶艺工坊一镜",
  },
  ja: {
    title: "まず2本の実クリップを見る。",
    body: "15秒・720p・16:9の Seedance 2.0 テキストから動画の実ファイルです。インドアバレーのラリーと陶芸スタジオのワンテイク。音声はファイルに含まれ、プレーヤーはミュート開始です。",
    promptLabel: "生成プロンプト",
    compareCta: "同じプロンプトで Seedance 2.5 と比較",
    toolCta: "新しい Seedance 2.5 ツールを試す",
    volleyballTitle: "インドアバレーのラリー",
    potteryTitle: "陶芸スタジオ、ワンテイク",
  },
  ko: {
    title: "먼저 실제 클립 두 편을 보세요.",
    body: "15초 · 720p · 16:9 Seedance 2.0 텍스트-투-비디오 실제 출력입니다. 실내 배구 랠리와 도예 공방 원테이크. 오디오는 파일에 있고 플레이어는 음소거로 시작합니다.",
    promptLabel: "생성 프롬프트",
    compareCta: "같은 프롬프트로 Seedance 2.5 비교",
    toolCta: "더 새로운 Seedance 2.5 도구 사용",
    volleyballTitle: "실내 배구 랠리",
    potteryTitle: "도예 공방, 원테이크",
  },
} as const;
