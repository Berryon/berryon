import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getLocalizedToolPages, getToolPageBySlug } from "../../../marketing/data";
import { componentCopy } from "../../../marketing/data/locales/components";
import { toolPageSectionsCopy } from "../../../marketing/data/locales/tool-page-sections";
import { getToolPageExampleSection } from "../../../marketing/data/tool-page-examples";
import { getToolPageStandardSections } from "../../../marketing/data/tool-page-standard-sections";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssets, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import BackgroundRemoverPage, {
  config as backgroundRemoverConfig,
  meta as backgroundRemoverMeta,
} from "../../pages/public/ai-background-remover";
import UpscalerPage, {
  config as upscalerConfig,
  meta as upscalerMeta,
} from "../../pages/public/ai-image-upscaler";

const configs = [
  {
    heroImage: "/ai-background-remover/samoyed-fur-original.webp",
    operation: "remove-background" as const,
    slug: "ai-background-remover",
  },
  {
    heroImage: "/tool-examples/upscaler-product-after.webp",
    operation: "upscale" as const,
    slug: "ai-image-upscaler",
  },
] as const;

const routes = [
  {
    Component: BackgroundRemoverPage,
    config: backgroundRemoverConfig,
    meta: backgroundRemoverMeta,
    slug: "ai-background-remover",
  },
  {
    Component: UpscalerPage,
    config: upscalerConfig,
    meta: upscalerMeta,
    slug: "ai-image-upscaler",
  },
] as const;

test("fixed operation routes preserve old runner, static content, images, and schemas", () => {
  for (const route of routes) {
    for (const locale of MARKETING_LOCALES) {
      const page = getToolPageBySlug(route.slug, locale);
      assert.ok(page);
      const pathname = getLocalizedPath(page.route, locale);
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(route.Component)),
      );
      const schemaMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      assert.ok(schemaMatch, `${locale} ${route.slug}: missing JSON-LD`);
      const schemas = JSON.parse(schemaMatch[1]);

      assert.deepEqual(
        schemas.map((schema: { "@type": string }) => schema["@type"]),
        ["FAQPage", "BreadcrumbList", "WebPage", "HowTo"],
      );
      assert.ok(!schemaMatch[1].includes("<"), `${locale} ${route.slug}: unescaped schema HTML`);
      assert.equal(schemas[2].offers, undefined);
      assert.equal(schemas[2].isAccessibleForFree, undefined);
      assert.equal(schemas[2].aggregateRating, undefined);
      assert.equal(schemas[2].review, undefined);
      assert.equal(schemas[2]["@type"], "WebPage");
      const operationStepNames = {
        en: "Run the AI operation",
        "zh-CN": "运行 AI 处理",
        ja: "AI 処理を実行",
        ko: "AI 작업 실행",
      } as const;
      assert.equal(schemas[3].step[1].name, operationStepNames[locale]);

      assert.match(html, /data-testid="fixed-image-operation-tool"/);
      assert.match(html, /marketing-tool-reference-image/);
      assert.ok(html.includes(componentCopy[locale].marketingToolRunner.openFullCanvas));
      const operationResultLabels = {
        en: "Canvas-ready result",
        "zh-CN": "可进入画布继续",
        ja: "キャンバス対応の結果",
        ko: "캔버스용 결과",
      } as const;
      assert.ok(html.includes(operationResultLabels[locale]));
      assert.ok(html.includes(toolPageSectionsCopy[locale].useCasesTitle));
      assert.ok(html.includes(toolPageSectionsCopy[locale].stepsTitle));
      assert.ok(html.includes(toolPageSectionsCopy[locale].limitsTitle));
      assert.match(html, /data-testid="related-tools"/);
      assert.ok(
        marketingAssets[route.config.heroImage]?.bytes > 0,
        `${locale} ${route.slug}: missing hero asset`,
      );

      for (const value of [page.title, page.description, ...page.faqs.flatMap(Object.values)]) {
        assert.ok(html.includes(value), `${locale} ${route.slug}: missing page copy ${value}`);
      }
      if (route.slug === "ai-background-remover") {
        assert.equal(
          /aurel|serum|\/background-remover\/product-|background-removal-(before|after)/i.test(
            html,
          ),
          false,
          `${locale}: banned background-remover imagery`,
        );
        assert.match(html, /cutout-checkerboard/);
        assert.match(html, /data-testid="background-remover-edge-case"/);
      }
      for (const example of getToolPageExampleSection(route.slug, locale)?.examples ?? []) {
        assert.ok(
          html.includes(example.title),
          `${locale} ${route.slug}: missing ${example.title}`,
        );
        assert.ok(
          html.includes(marketingAssetUrl(example.beforeSrc)),
          `${locale} ${route.slug}: missing ${example.beforeSrc}`,
        );
        assert.ok(
          html.includes(marketingAssetUrl(example.afterSrc)),
          `${locale} ${route.slug}: missing ${example.afterSrc}`,
        );
      }
      for (const section of Object.values(getToolPageStandardSections(route.slug, locale))) {
        for (const item of section) {
          assert.ok(html.includes(item.title), `${locale} ${route.slug}: missing ${item.title}`);
          assert.ok(html.includes(item.body), `${locale} ${route.slug}: missing ${item.body}`);
        }
      }
      for (const relatedSlug of page.relatedTools) {
        const related = getLocalizedToolPages(locale).find((tool) => tool.slug === relatedSlug);
        assert.ok(related);
        assert.ok(
          html.includes(related.title),
          `${locale} ${route.slug}: missing ${related.title}`,
        );
      }

      const metadata = route.meta({ location: { pathname } } as Parameters<typeof route.meta>[0]);
      assert.ok(metadata, `${locale} ${route.slug}: missing metadata`);
      if (locale === "zh-CN" && route.slug === "ai-image-upscaler") {
        assert.equal(page.title, "图片高清修复：AI 图片放大与 AI 图片放大器");
        assert.equal(page.seo.title, "图片高清修复 | AI 图片放大 | AI 图片放大器 | Berryon");
        assert.match(html, /<h1[^>]*>\s*图片高清修复：AI 图片放大与 AI 图片放大器\s*<\/h1>/);
        const faqNames = schemas[0].mainEntity.map((item: { name: string }) => item.name);
        assert.ok(faqNames.includes("图片高清修复和照片高清修复一样吗？"));
        assert.ok(
          metadata.some((item) => "title" in item && item.title === page.seo.title),
          "zh-CN upscaler document title",
        );
        assert.ok(
          metadata.some(
            (item) =>
              "name" in item &&
              item.name === "description" &&
              item.content === page.seo.description &&
              item.content.includes("图片高清修复"),
          ),
          "zh-CN upscaler meta description",
        );
      }
      assert.ok(
        metadata.some(
          (item) =>
            "property" in item &&
            item.property === "og:image" &&
            item.content === marketingAssetUrl(route.config.heroImage),
        ),
        `${locale} ${route.slug}: missing hero metadata`,
      );
    }
  }
});

test("fixed operation configs contain only route operation and metadata inputs", () => {
  for (const config of configs) {
    assert.deepEqual(Object.keys(config).sort(), ["heroImage", "operation", "slug"]);
  }
});
