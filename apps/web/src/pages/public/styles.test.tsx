import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import StylesPage, { meta } from "./styles";

function renderStyles(pathname: string) {
  return renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(StylesPage)),
  );
}

test("styles page shows AI style transfer copy, FAQ, and FAQPage schema", () => {
  const tags = meta({ location: { pathname: "/styles" } } as Parameters<typeof meta>[0]);
  assert.ok(tags);
  const title = tags.find((tag) => "title" in tag && typeof tag.title === "string");
  const description = tags.find(
    (tag) => "name" in tag && tag.name === "description" && "content" in tag,
  );
  assert.equal(
    title && "title" in title ? title.title : "",
    "AI Style Transfer — Style Transfer AI | Berryon",
  );
  assert.equal(
    description && "content" in description ? description.content : "",
    "AI style transfer collection for your photos. Pick a curated preset look—oil painting, anime, cyanotype, or clay—open its tool, and generate.",
  );

  const html = renderStyles("/styles");
  assert.match(html, /<h1[^>]*>AI style transfer for your photo<\/h1>/);
  assert.match(html, /Browse tactile photo styles/);
  assert.match(html, /What does AI style transfer mean on this page\?/);
  assert.match(html, /Can I upload a style reference image\?/);
  assert.match(html, /"@type":"FAQPage"/);
  assert.match(html, /href="\/photo-to-anime"/);
  assert.match(html, /href="\/photo-to-oil-painting"/);
  assert.doesNotMatch(html, /serum|botanical/i);
});

test("zh-CN styles page keeps localized FAQ copy and style tool links", () => {
  const tags = meta({ location: { pathname: "/zh-CN/styles" } } as Parameters<typeof meta>[0]);
  assert.ok(tags);
  const title = tags.find((tag) => "title" in tag && typeof tag.title === "string");
  assert.equal(
    title && "title" in title ? title.title : "",
    "AI 风格迁移合集 — 照片转插画、版画与油画 | Berryon",
  );

  const html = renderStyles("/zh-CN/styles");
  assert.match(html, /<h1[^>]*>给你的照片换一种视觉语言<\/h1>/);
  assert.match(html, /可以另外上传一张“风格参考图”吗/);
  assert.match(html, /新账号注册后会一次性获得 100 永久积分/);
  assert.match(html, /href="\/zh-CN\/photo-to-anime"/);
  assert.match(html, /"@type":"FAQPage"/);
});
