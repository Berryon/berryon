import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getToolPageBySlug } from "../../../marketing/data";
import { getBlogPost } from "../../../marketing/data/blog/posts";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import AiProductPhotographyPage, { meta as productPhotoMeta } from "./ai-product-photography";
import AnimateOldPhotosPage from "./animate-old-photos";
import DesignStylePage from "./design-style";
import ImageToImagePage, { meta as imageToImageMeta } from "./image-to-image";
import PhotoRestorationPage, { meta as photoRestorationMeta } from "./photo-restoration";

function renderRoute(pathname: string, Component: () => React.JSX.Element) {
  return renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(Component)),
  );
}

test("image-to-image hub renders all four workflow clusters in English and Chinese", () => {
  for (const [pathname, expectedHeading] of [
    ["/image-to-image", "Image to Image AI, organized by the job you need done"],
    ["/zh-CN/image-to-image", "AI 图生图，按你要完成的任务直接选入口"],
  ] as const) {
    const html = renderRoute(pathname, ImageToImagePage);
    assert.ok(html.includes('data-testid="image-to-image-hub"'), pathname);
    assert.ok(html.includes(expectedHeading), pathname);
    assert.ok(html.includes("/ai-product-photography"), pathname);
    assert.ok(html.includes("/photo-restoration"), pathname);
    assert.ok(html.includes("/buzz-cut-filter"), pathname);
    assert.ok(html.includes("/bald-filter"), pathname);
    assert.ok(html.includes("/ai-woodcut-generator"), pathname);
    assert.ok(html.includes("/seedream-5-5"), pathname);
    assert.ok(html.includes('"@type":"CollectionPage"'), pathname);
    assert.ok(html.includes('"@type":"FAQPage"'), pathname);
  }
  const metadata =
    imageToImageMeta({ location: { pathname: "/image-to-image" } } as Parameters<
      typeof imageToImageMeta
    >[0]) ?? [];
  assert.ok(
    JSON.stringify(metadata).includes('"canonical","href":"https://berryon.ai/image-to-image"'),
  );
});

test("product photography and photo restoration pages render before/after heroes and cross-links", () => {
  const productHtml = renderRoute("/ai-product-photography", AiProductPhotographyPage);
  assert.ok(productHtml.includes('data-testid="product-photography-hero"'));
  assert.ok(productHtml.includes(marketingAssetUrl("/ai-product-photography/result-01.webp")));
  assert.ok(
    productHtml.includes(marketingAssetUrl("/ai-product-photography/result-01-lifestyle.webp")),
  );
  const productMeta =
    productPhotoMeta({ location: { pathname: "/ai-product-photography" } } as Parameters<
      typeof productPhotoMeta
    >[0]) ?? [];
  assert.ok(
    JSON.stringify(productMeta).includes(
      '"canonical","href":"https://berryon.ai/ai-product-photography"',
    ),
  );

  const restoreHtml = renderRoute("/photo-restoration", PhotoRestorationPage);
  assert.ok(restoreHtml.includes('data-testid="photo-restoration-hero"'));
  assert.ok(restoreHtml.includes(marketingAssetUrl("/photo-restoration/result-01.webp")));
  assert.ok(restoreHtml.includes("/animate-old-photos"));
  const restoreMeta =
    photoRestorationMeta({ location: { pathname: "/photo-restoration" } } as Parameters<
      typeof photoRestorationMeta
    >[0]) ?? [];
  assert.ok(
    JSON.stringify(restoreMeta).includes(
      '"canonical","href":"https://berryon.ai/photo-restoration"',
    ),
  );

  const animateHtml = renderRoute("/animate-old-photos", AnimateOldPhotosPage);
  assert.ok(animateHtml.includes('href="/photo-restoration"'));
  assert.ok(animateHtml.includes('href="/image-to-image"'));
});

test("dreamcore page shows visual before/after hero while keeping Nov 28 localized SEO titles intact", () => {
  const jaPage = getToolPageBySlug("ai-dreamcore-generator", "ja");
  assert.equal(jaPage?.seo.title, "ドリームコア画像12選と作り方｜写真1枚をAIでフィルム風に加工");
  const koPage = getToolPageBySlug("ai-dreamcore-generator", "ko");
  assert.equal(koPage?.seo.title, "드림코어 캐릭터 만들기 – 사진 한 장으로 필름 감성 드림코어");
  const jaHtml = renderRoute("/ja/ai-dreamcore-generator", DesignStylePage);
  assert.ok(jaHtml.includes('data-testid="dreamcore-hero"'));
  assert.ok(jaHtml.includes('href="#marketing-tool-runner"'));
});

test("consistent brand mascot AEO guide exists and links to character sheet generator", () => {
  const post = getBlogPost("consistent-brand-mascot-guide");
  assert.ok(post);
  assert.equal(post.cover, "/character-sheet-examples/brand-mascot.webp");
  assert.ok(post.related?.some(([, href]) => href === "/ai-character-sheet-generator"));
});
