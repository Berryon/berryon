import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { webpToJpgCopy } from "../../../marketing/data/locales/webp-to-jpg";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { getDocumentLanguage, getPublicRouteLocales } from "../../lib/public-locale";
import BrowserImageToolRoute, { meta } from "./browser-image-tool";

function renderPage(pathname: string) {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [pathname] },
      createElement(BrowserImageToolRoute),
    ),
  );
}

test("webp-to-jpg leads with format-proof figures and keeps the local converter", () => {
  const html = renderPage("/webp-to-jpg");
  assert.equal((html.match(/data-testid="browser-image-tool-proof"/g) ?? []).length, 4);
  assert.equal((html.match(/<figure\b/g) ?? []).length, 4);
  assert.match(html, /WebP source → marketplace JPEG/);
  assert.match(html, /Marketplace-ready JPEG/);
  assert.ok(html.includes(marketingAssetUrl("/home-proof/sneakers.webp")));
  assert.ok(html.includes(marketingAssetUrl("/home-proof/watch.webp")));
  assert.ok(html.includes(marketingAssetUrl("/background-remover/portrait-original.webp")));
  assert.ok(html.includes(marketingAssetUrl("/home-proof/keyboard.webp")));
  assert.match(html, /Keyboard packshot/);
  assert.match(html, /Dark mechanical keyboard with cream keycaps/);
  assert.equal(/serum|aurel|product-original|desk lamp/i.test(html), false);
  assert.ok(html.includes('data-testid="browser-image-tool-workbench"'));
  assert.ok(html.includes("Convert to JPG"));
  assert.ok(html.indexOf("<figure") < html.indexOf("Marketplace JPEG"));
  assert.match(html, /<details(?![^>]*\sopen\b)/);
});

test("webp-to-jpg locale routes use non-English titles", () => {
  assert.deepEqual(getPublicRouteLocales("/webp-to-jpg"), ["en", "zh-CN", "ja", "ko"]);
  assert.equal(getDocumentLanguage("/zh-CN/webp-to-jpg", "en"), "zh-CN");

  const zhHtml = renderPage("/zh-CN/webp-to-jpg");
  assert.match(zhHtml, /<h1[^>]*>WebP 转 JPG<\/h1>/);
  assert.equal(zhHtml.includes(">WebP to JPG<"), false);
  assert.equal((zhHtml.match(/<figure\b/g) ?? []).length, 4);
  assert.match(zhHtml, /把图片拖到这里/);

  const metadata =
    meta({ location: { pathname: "/zh-CN/webp-to-jpg" } } as Parameters<typeof meta>[0]) ?? [];
  assert.ok(
    metadata.some((entry) => "title" in entry && entry.title === webpToJpgCopy["zh-CN"].seo.title),
  );
  assert.ok(
    metadata.some(
      (entry) =>
        "rel" in entry &&
        entry.rel === "canonical" &&
        entry.href === "https://berryon.ai/zh-CN/webp-to-jpg",
    ),
  );
  assert.match(webpToJpgCopy["zh-CN"].seo.title, /\p{Script=Han}/u);
  assert.equal(webpToJpgCopy["zh-CN"].title.includes("WebP to JPG"), false);

  const jaHtml = renderPage("/ja/webp-to-jpg");
  assert.match(jaHtml, /<h1[^>]*>WebPをJPGに変換<\/h1>/);
  const koHtml = renderPage("/ko/webp-to-jpg");
  assert.match(koHtml, /<h1[^>]*>WebP를 JPG로 변환<\/h1>/);

  assert.match(zhHtml, /键盘商品图/);
  assert.match(jaHtml, /キーボードの商品写真/);
  assert.match(koHtml, /키보드 상품 사진/);
  for (const localizedHtml of [zhHtml, jaHtml, koHtml]) {
    assert.equal(/serum|aurel|product-original|desk lamp/i.test(localizedHtml), false);
  }
});

test("webp-to-jpg product proof reuses the keyboard still in every locale", () => {
  const banned = /serum|aurel|product-original|desk lamp|台灯|デスクランプ|데스크 램프/i;
  const keyboardCopy = /keyboard|键盘|キーボード|키보드/;
  for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
    const proofs = webpToJpgCopy[locale].proofs;
    assert.deepEqual(
      proofs.map((proof) => proof.src),
      [
        "/home-proof/sneakers.webp",
        "/home-proof/watch.webp",
        "/background-remover/portrait-original.webp",
        "/home-proof/keyboard.webp",
      ],
    );
    const product = proofs[3];
    assert.equal(product?.id, "product");
    assert.equal(product?.width, 1536);
    assert.equal(product?.height, 1024);
    const blob = `${product?.alt}\n${product?.title}\n${product?.caption}`;
    assert.equal(banned.test(blob), false, `${locale} product proof leaked banned copy`);
    assert.match(blob, keyboardCopy);
  }
});

test("sibling converters stay free of the webp-to-jpg proof gallery", () => {
  const html = renderPage("/png-to-webp");
  assert.equal(html.includes('data-testid="browser-image-tool-proof"'), false);
  assert.match(html, /<h1[^>]*>PNG to WebP Converter<\/h1>/);
  assert.deepEqual(getPublicRouteLocales("/png-to-webp"), ["en"]);
});
