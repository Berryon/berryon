import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import { modelGeneratorCopy } from "../../../marketing/components/marketing/marketing-model-generator-copy";
import {
  getLocalizedModelPages,
  getLocalizedToolPages,
  getPromptsBySlugs,
} from "../../../marketing/data";
import { commonCopy } from "../../../marketing/data/locales/common";
import { componentCopy } from "../../../marketing/data/locales/components";
import { gptImage2EditorialCopy } from "../../../marketing/data/locales/gpt-image-2-pilot";
import {
  getImageLayerSeparatorCopy,
  getSeedreamLayerizeCopy,
} from "../../../marketing/data/locales/layerize";
import { nanoBanana2PageCopy } from "../../../marketing/data/locales/nano-banana-2-page";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import GptImage2Page, { meta as gptMeta } from "./gpt-image-2";
import LayerizePage, { meta as layerizeMeta } from "./layerize";
import ModelPage, { meta as modelMeta } from "./model-page";
import NanoBanana2Page, { meta as nanoMeta } from "./nano-banana-2";

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

function assertCopy(html: string, values: readonly string[]) {
  for (const value of values)
    assert.ok(html.includes(escaped(value)), `missing visible copy: ${value}`);
}

test("real model and layerize routes retain localized references, footer, FAQ, and SEO in all locales", () => {
  for (const locale of MARKETING_LOCALES) {
    for (const route of [
      "/nano-banana-2",
      "/seedance-2-0",
      "/gpt-image-2",
      "/seedream-5-pro-layerize",
      "/image-layer-separator",
    ]) {
      const isGpt = route === "/gpt-image-2";
      const isNano = route === "/nano-banana-2";
      const isLayerize = route === "/seedream-5-pro-layerize" || route === "/image-layer-separator";
      let Page = ModelPage;
      let meta = modelMeta;
      if (isGpt) {
        Page = GptImage2Page;
        meta = gptMeta;
      }
      if (isNano) {
        Page = NanoBanana2Page;
        meta = nanoMeta;
      }
      if (isLayerize) {
        Page = LayerizePage;
        meta = layerizeMeta;
      }
      const pathname = getLocalizedPath(route, locale);
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(Page)),
      );
      const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
      assert.ok(main, `${pathname}: missing route main`);
      const scripts = [
        ...main.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
      ];
      assert.ok(scripts.length, `${pathname}: missing structured data`);
      const schemas = scripts.flatMap((script) => JSON.parse(script[1]));
      const breadcrumb = schemas.find((schema) => schema["@type"] === "BreadcrumbList");
      assert.ok(breadcrumb?.itemListElement.length >= 2, `${pathname}: incomplete breadcrumb`);
      assert.equal(
        breadcrumb.itemListElement[0].item,
        `https://berryon.ai${getLocalizedPath("/", locale)}`,
      );
      assert.equal(breadcrumb.itemListElement.at(-1).item, `https://berryon.ai${pathname}`);
      assert.deepEqual(
        breadcrumb.itemListElement.map((item: { position: number }) => item.position),
        breadcrumb.itemListElement.map((_: unknown, index: number) => index + 1),
      );
      const content = main.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
      const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
      assert.ok(metadata, `${pathname}: missing route metadata`);
      assert.ok(
        metadata.some(
          (entry) =>
            "rel" in entry &&
            entry.rel === "canonical" &&
            entry.href === `https://berryon.ai${pathname}`,
        ),
      );
      for (const alternateLocale of MARKETING_LOCALES) {
        assert.ok(
          metadata.some(
            (entry) =>
              "rel" in entry &&
              entry.rel === "alternate" &&
              entry.href === `https://berryon.ai${getLocalizedPath(route, alternateLocale)}`,
          ),
        );
      }

      if (isLayerize) {
        const modelLayerize = route === "/seedream-5-pro-layerize";
        const copy = modelLayerize
          ? getSeedreamLayerizeCopy(locale)
          : getImageLayerSeparatorCopy(locale);
        assert.deepEqual(
          schemas.map((schema) => schema["@type"]),
          [
            "BreadcrumbList",
            "FAQPage",
            "SoftwareApplication",
            modelLayerize ? "ItemList" : "HowTo",
          ],
        );
        assert.equal(schemas[0].itemListElement.at(-1).name, copy.h1Lead);
        assert.equal(schemas[2].url, `https://berryon.ai${pathname}`);
        assert.equal(
          schemas[2].potentialAction.target,
          `https://berryon.ai${getLocalizedPath("/image-layer-separator", locale)}#try-layerize`,
        );
        assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.seoTitle));
        assert.ok(
          metadata.some(
            (entry) =>
              "name" in entry &&
              entry.name === "description" &&
              entry.content === copy.seoDescription,
          ),
        );
        assertCopy(content, [
          copy.h1Lead,
          copy.h1Accent,
          copy.closeEyebrow,
          copy.closeTitle,
          copy.closeBody,
          copy.closeCta,
        ]);
        const faq = content.match(
          /<section\b[^>]*data-testid="faq-block"[^>]*>([\s\S]*?)<\/section>/,
        )?.[1];
        assert.ok(faq, `${pathname}: missing original FAQ block`);
        assertCopy(faq, [copy.faqEyebrow, copy.faqTitle, copy.faqBody, ...copy.faqChips]);
        const details = [...faq.matchAll(/<details\b([^>]*)>([\s\S]*?)<\/details>/g)];
        assert.equal(details.length, copy.faqs.length);
        for (const [index, item] of copy.faqs.entries()) {
          assertCopy(details[index][2], [item.question, item.answer]);
          assert.equal(details[index][1].includes('open=""'), index === 0);
          assert.equal(schemas[1].mainEntity[index].acceptedAnswer.text, item.answer);
        }
        assert.ok(
          !content.includes('data-testid="related-tools"'),
          "neither original layerize page had RelatedTools",
        );
        assert.ok(
          content.includes(
            `href="${getLocalizedPath(modelLayerize ? "/image-layer-separator" : "/seedream-5-pro-layerize", locale)}"`,
          ),
        );
        if (modelLayerize) {
          assert.ok(
            content.includes(
              `href="${getLocalizedPath("/image-layer-separator", locale)}?model=seedream-5-pro#try-layerize"`,
            ),
          );
          assert.equal(content.includes("skincare-reflections"), false, pathname);
          assert.equal(content.includes("watch-still-life"), true, pathname);
          assert.doesNotMatch(
            content,
            /niacinamide|rosehip|serum|精油|精华液|botanical bottle|セラム|세럼/i,
            pathname,
          );
        }
        if (!modelLayerize) {
          const category = getImageLayerSeparatorCopy(locale);
          for (const item of category.workflowLinks) {
            assert.ok(content.includes(`href="${getLocalizedPath(item.href, locale)}"`));
            assertCopy(content, [item.label]);
          }
          assertCopy(content, [
            category.workflowTitle,
            category.workflowBody,
            ...category.workflowSteps.flat(),
            ...category.jobs.flat(),
          ]);
        }
        continue;
      }

      const page = getLocalizedModelPages(locale).find((item) => item.route === route);
      assert.ok(page, `${pathname}: missing model data`);
      if (route === "/nano-banana-2") {
        assert.deepEqual(page.relatedPrompts, []);
      }
      const types = ["BreadcrumbList"];
      if (!isGpt && !isNano) types.push("FAQPage");
      types.push("SoftwareApplication");
      if (isGpt || getPromptsBySlugs(page.relatedPrompts).length) types.push("ItemList");
      if (isGpt || isNano) types.push("TechArticle");
      if (isGpt) types.push("FAQPage");
      assert.deepEqual(
        schemas.map((schema) => schema["@type"]),
        types,
      );
      const software = schemas.find((schema) => schema["@type"] === "SoftwareApplication");
      assert.ok(software);
      assert.equal(software.url, `https://berryon.ai${pathname}`);
      assert.deepEqual(
        software.sameAs,
        page.referenceLinks.map((item) => item.href),
      );
      assert.ok(metadata.some((entry) => "title" in entry && entry.title === page.seo.title));
      assert.ok(
        metadata.some(
          (entry) =>
            "name" in entry &&
            entry.name === "description" &&
            entry.content === page.seo.description,
        ),
      );
      assertCopy(content, [page.title, page.description]);
      const related = content.match(
        /<section\b[^>]*data-testid="related-tools"[^>]*>([\s\S]*?)<\/section>/,
      )?.[1];
      assert.ok(related, `${pathname}: missing shared RelatedTools`);
      assertCopy(related, Object.values(componentCopy[locale].relatedTools));
      const links = [...related.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)];
      assert.equal(links.length, page.relatedTools.length);
      for (const [index, slug] of page.relatedTools.entries()) {
        const tool = getLocalizedToolPages(locale).find((item) => item.slug === slug);
        assert.ok(tool);
        assert.equal(links[index][1], getLocalizedPath(tool.route, locale));
        assertCopy(links[index][2], [
          tool.title,
          tool.description,
          tool.primaryKeyword,
          componentCopy[locale].relatedTools.openRoute,
        ]);
      }
      if (isNano) {
        const copy = nanoBanana2PageCopy[locale];
        const evidence = content.match(
          /data-testid="nano-banana-2-evidence"[\s\S]*?id="model-overview"/,
        )?.[0];
        assert.ok(evidence, `${pathname}: evidence gallery must precede the overview`);
        for (const src of [
          "/nano-banana-2/cherry-red-sneakers.webp",
          "/home-capabilities/compare-nano-banana-2.webp",
          "/nano-banana-2/synth-desk-banner.webp",
          "/nano-banana-2/sculptural-lamp-strip.webp",
        ]) {
          assert.equal(
            (
              evidence.match(new RegExp(src.replaceAll("/", "\\/").replaceAll(".", "\\."), "g")) ??
              []
            ).length,
            1,
            `${pathname}: ${src} should appear once in the evidence gallery`,
          );
        }
        assert.equal(
          evidence.includes("compare-gpt-image-2.webp"),
          false,
          `${pathname}: GPT Image 2 still must not sit inside the Nano Banana 2 gallery`,
        );
        assert.ok(
          content.includes('data-testid="nano-banana-2-compare"') &&
            content.includes("compare-gpt-image-2.webp"),
          `${pathname}: GPT Image 2 sibling belongs in the sources compare band`,
        );
        assert.equal(Array.isArray(software.screenshot), true);
        assert.equal(software.screenshot.length, 4);
        assert.equal(
          software.screenshot.some((shot: { contentUrl?: string }) =>
            String(shot.contentUrl).includes("compare-gpt-image-2.webp"),
          ),
          false,
        );
        const article = schemas.find((schema) => schema["@type"] === "TechArticle");
        assert.equal(article.headline, copy.overviewTitle);
        assertCopy(content, [
          copy.productName,
          copy.heroCaption,
          copy.evidenceTitle,
          copy.evidenceBody,
          copy.overviewTitle,
          copy.overviewBody,
          copy.tryBoundary,
          copy.limitsTitle,
          copy.sourcesTitle,
          copy.compareGptLabel,
          copy.compareBody,
          ...copy.nav,
          ...Object.values(copy.items).flatMap((item) => [item.title, item.alt]),
        ]);
        assert.ok(content.includes('data-testid="model-generator"'));
        assert.ok(
          content.includes('data-testid="marketing-style-picker"') &&
            content.includes(modelGeneratorCopy[locale].styles) &&
            content.includes(modelGeneratorCopy[locale].subjectHint) &&
            content.includes("/gpt-image-25/ibis-photo"),
          `${pathname}: tryout must lead with a style picker`,
        );
        assert.equal(
          content.includes('data-testid="model-faq"'),
          false,
          `${pathname}: FAQ lander must not remain on Nano Banana 2`,
        );
        assert.equal(
          content.includes('data-testid="model-practical-notes"'),
          false,
          `${pathname}: thin practical-notes template must not remain`,
        );
        assert.ok(
          content.includes(
            `href="${getLocalizedPublicPath("/gpt-image-2-vs-nano-banana-2", locale)}"`,
          ),
          `${pathname}: missing comparison`,
        );
        assert.ok(content.includes('href="/app"'), `${pathname}: missing canvas`);
        assert.equal(
          /serum|botanical essence|botanical-serum|精华液|精油|植物精华|セラム|세럼/i.test(content),
          false,
          `${pathname}: serum imagery or copy leaked onto Nano Banana 2`,
        );
        if (locale !== "en") {
          assert.equal(content.includes("Four jobs you can judge."), false);
          assert.equal(content.includes("Describe a subject. Pick a style."), false);
          assert.equal(content.includes("Not crops of one file."), false);
        }
      } else if (isGpt) {
        const copy = gptImage2EditorialCopy[locale];
        assertCopy(content, [
          commonCopy[locale].nav.openCanvas,
          copy.overviewTitle,
          copy.overviewBody,
          copy.promptTitle,
          copy.promptBody,
          copy.freeTitle,
          copy.tryBoundary,
          copy.limitsTitle,
          copy.sourcesTitle,
          page.faqs[0].question,
          page.faqs[0].answer,
          page.faqs[2].answer,
        ]);
        for (const item of copy.sources) assertCopy(content, [item.title, item.meta]);
        assert.equal(
          /serum|botanical-serum|Aurel|精华液/i.test(content),
          false,
          `${pathname}: serum imagery or copy leaked onto GPT Image 2`,
        );
        assert.equal(
          /field watch|rangefinder desk|exploded sneaker|野战表|旁轴桌面|球鞋爆炸/i.test(
            `${page.seo.title} ${page.seo.description} ${page.title}`,
          ),
          false,
          `${pathname}: SERP copy must not lead with the old packshot subjects`,
        );
        const heroAt = content.indexOf("/gpt-image-2/terrace");
        const h1At = content.indexOf("<h1");
        assert.ok(heroAt >= 0 && h1At > heroAt, `${pathname}: hero still must precede the H1`);
        assert.ok(
          content.includes("/gpt-image-2/window") &&
            content.includes("/gpt-image-2/stair") &&
            content.includes("/gpt-image-2/colonnade") &&
            content.includes("/gpt-image-2/pool") &&
            content.includes("/gpt-image-2/atelier") &&
            content.includes("/gpt-image-2/plate"),
          `${pathname}: expected the GPT Image 2 lookbook stills`,
        );
        assert.ok(content.includes('href="#model-generator"'), `${pathname}: missing tryout CTA`);
        assert.ok(
          content.includes(
            `href="${getLocalizedPublicPath("/gpt-image-2-vs-nano-banana-2", locale)}"`,
          ),
          `${pathname}: missing comparison`,
        );
        assert.ok(
          content.includes(`href="${getLocalizedPublicPath("/gpt-image-2-5", locale)}"`),
          `${pathname}: missing GPT Image 2.5`,
        );
        assert.equal(
          /sells API access|API を販売|API를 판매|出售 GPT Image 2 API 吗/.test(
            page.faqs[2].question + page.faqs[2].answer,
          ) || /does not sell|不出售|販売しません|판매하지 않습니다/.test(page.faqs[2].answer),
          true,
          `${pathname}: API note must say Berryon does not sell API access`,
        );
        assert.ok(
          content.includes('data-testid="marketing-style-picker"') &&
            content.includes(modelGeneratorCopy[locale].styles) &&
            content.includes(modelGeneratorCopy[locale].subjectHint) &&
            content.includes("/gpt-image-25/ibis-photo"),
          `${pathname}: tryout must lead with a style picker and hover preview, not example prompts`,
        );
        assert.equal(
          content.includes(modelGeneratorCopy[locale].examples),
          false,
          `${pathname}: example-prompt wall must not be the tryout primary control`,
        );
        assert.equal(
          /comparison-infographic|framework-matrix-card|process-map-infographic|coffee-table-editorial|prompts\/real/.test(
            content,
          ),
          false,
          `${pathname}: dropper-bottle diagrams and old prompt stills must not appear on GPT Image 2`,
        );
      } else {
        assertCopy(
          content,
          [...page.practicalNotes, ...page.limits].flatMap((item) => [item.title, item.body]),
        );
        const references = content.match(
          /<section\b[^>]*data-testid="model-reference-links"[^>]*>([\s\S]*?)<\/section>/,
        )?.[1];
        assert.ok(references);
        const referenceLinks = [...references.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
        assert.equal(referenceLinks.length, page.referenceLinks.length);
        for (const [index, reference] of page.referenceLinks.entries()) {
          assert.ok(referenceLinks[index][1].includes(`href="${escaped(reference.href)}"`));
          assert.ok(referenceLinks[index][1].includes('target="_blank"'));
          assertCopy(referenceLinks[index][2], [
            reference.source,
            reference.title,
            reference.note,
            componentCopy[locale].modelPage.openReference,
          ]);
        }
      }
      if (route === "/seedance-2-0") {
        const proof = componentCopy[locale].modelPage.seedanceProof;
        const h1Close = content.indexOf("</h1>");
        const firstVideo = content.indexOf("<video");
        const descriptionAt = content.indexOf(escaped(page.description));
        assert.ok(h1Close >= 0 && firstVideo > h1Close, `${pathname}: motion media must follow H1`);
        assert.ok(
          descriptionAt > firstVideo,
          `${pathname}: Seedance description must not precede the video proof`,
        );
        assertCopy(content, [
          proof.title,
          proof.body,
          proof.promptLabel,
          proof.compareCta,
          proof.toolCta,
          proof.clips.volleyball.title,
          proof.clips.pottery.title,
        ]);
        assert.equal((content.match(/<video\b/g) ?? []).length, 3);
        assert.ok(
          content.includes("volleyball-seedance-2.0.mp4") &&
            content.includes("pottery-seedance-2.0.mp4") &&
            content.includes("volleyball-seedance-2.0.jpg") &&
            content.includes("pottery-seedance-2.0.jpg"),
          `${pathname}: expected published Seedance 2.0 volleyball and pottery clips`,
        );
        assert.ok(content.includes("15s") && content.includes("720p") && content.includes("16:9"));
        assert.ok(content.includes("/seedance-2-5"));
        assert.ok(content.includes("/seedance-2-5-vs-2-0"));
        assert.equal(
          content.includes("cinematic-motion-test") || content.includes("Seedance 2.0 fast"),
          false,
          `${pathname}: serum 5s 480p hero must not remain on Seedance 2.0`,
        );
        assert.equal(
          /serum|botanical|essence|植物精华|精华瓶|セラム|세럼/i.test(content),
          false,
          `${pathname}: serum imagery or copy leaked onto Seedance 2.0`,
        );
      }
    }
  }
});
