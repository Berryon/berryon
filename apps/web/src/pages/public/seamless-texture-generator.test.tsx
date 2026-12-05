import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { seamlessTexturePageCopy } from "../../../marketing/data/locales/seamless-texture-page";
import {
  getSeamlessTextureToolPage,
  seamlessTextureExamples,
  seamlessTextureRepeatIds,
} from "../../../marketing/data/seamless-texture-generator";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssets } from "../../../marketing/lib/marketing-assets";
import SeamlessTextureGeneratorPage, { handle, meta } from "./seamless-texture-generator";

const publicTextureDir = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../public/seamless-texture-generator",
);

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

test("seamless texture pages lead with four CDN material figures", () => {
  assert.equal(handle.indexable, true);
  if (existsSync(publicTextureDir)) {
    const binaries = readdirSync(publicTextureDir).filter((name) =>
      /\.(png|jpe?g|webp|gif|avif)$/i.test(name),
    );
    assert.deepEqual(binaries, []);
  }

  for (const locale of MARKETING_LOCALES) {
    const copy = seamlessTexturePageCopy[locale];
    const page = getSeamlessTextureToolPage(locale);
    const pathname = getLocalizedPath("/seamless-texture-generator", locale);
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(SeamlessTextureGeneratorPage),
      ),
    );
    const galleryAt = html.indexOf('data-testid="seamless-texture-gallery"');
    const runnerAt = html.indexOf('data-testid="marketing-tool-runner"');
    const faqAt = html.indexOf('data-testid="faq-block"');
    assert.ok(galleryAt >= 0 && runnerAt > galleryAt, `${locale}: gallery must precede the runner`);
    assert.ok(faqAt > runnerAt, `${locale}: FAQ must stay below the runner`);

    const gallery = html.slice(galleryAt, runnerAt);
    const figures = gallery.match(/<figure\b/g) ?? [];
    assert.ok(figures.length >= 4, `${locale}: expected at least 4 figures, got ${figures.length}`);
    assert.equal(
      (gallery.match(/data-testid="seamless-texture-authored-repeat"/g) ?? []).length,
      seamlessTextureRepeatIds.length,
      `${locale}: authored 3×3 repeats`,
    );
    assert.equal(gallery.includes("/public/"), false);
    assert.equal(/serum|botanical essence|botanical-serum|seedance/i.test(gallery), false);

    for (const example of seamlessTextureExamples) {
      const asset = marketingAssets[example.src];
      assert.ok(asset, example.src);
      assert.match(
        asset.url,
        /^https:\/\/img\.berryon\.ai\/marketing\/seo\/[a-f0-9]+\/seamless-texture-generator\//,
      );
      assert.ok(gallery.includes(asset.url), `${locale}: missing CDN url for ${example.id}`);
      const item = copy.items[example.id];
      for (const value of [item.title, item.body, item.alt]) {
        assert.ok(gallery.includes(escaped(value)), `${locale}: missing ${value}`);
      }
    }

    for (const value of [
      copy.galleryTitle,
      copy.galleryBody,
      copy.repeatLabel,
      copy.galleryFootnote,
    ]) {
      assert.ok(gallery.includes(escaped(value)), `${locale}: missing ${value}`);
    }
    assert.ok(html.includes(`href="${getLocalizedPath("/normal-map-generator", locale)}"`));
    assert.ok(html.includes(`href="${getLocalizedPath("/ai-image-upscaler", locale)}"`));

    const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(metadata);
    assert.ok(metadata.some((item) => "title" in item && item.title === page.seo.title));
    assert.ok(
      metadata.some(
        (item) =>
          "name" in item && item.name === "description" && item.content === page.seo.description,
      ),
    );

    if (locale === "en") {
      assert.match(html, /<h1[^>]*>Seamless texture generator<\/h1>/);
      assert.match(page.seo.title, /Seamless Texture Generator/);
      assert.match(page.seo.description, /seamless texture generator/i);
      assert.match(page.primaryKeyword, /seamless texture generator/i);
    } else {
      assert.equal(html.includes("Four materials you can judge."), false);
      assert.equal(html.includes("Authored material still"), false);
    }
  }
});
