import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import { getMegastructureCopy } from "../../../marketing/data/locales/megastructure";
import {
  megastructureGallery,
  megastructureOg,
} from "../../../marketing/data/megastructure-assets";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import MegastructurePage, { meta } from "./megastructure";

const serumPattern =
  /serum|botanical essence|botanical-serum|精华液|精油|植物精华|セラム|세럼|Aurel/i;

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

test("megastructure lander is visual-first in every locale", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath("/megastructure", locale);
    const copy = getMegastructureCopy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(MegastructurePage)),
    );
    const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(metadata);
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.title));
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry && entry.name === "description" && entry.content === copy.description,
      ),
    );
    assert.ok(
      metadata.some(
        (entry) =>
          "property" in entry &&
          entry.property === "og:image" &&
          String(entry.content).includes(megastructureOg.src),
      ),
    );
    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
    assert.ok(h1.includes(escaped(copy.h1)) || h1.includes(copy.h1), locale);
    assert.ok(html.includes('data-testid="megastructure-hero"'), locale);
    assert.ok(html.includes('data-testid="megastructure-gallery"'), locale);
    assert.ok(html.includes('data-testid="megastructure-credits"'), locale);
    assert.ok(html.includes('data-testid="megastructure-deferred-video"'), locale);
    for (const asset of megastructureGallery) {
      assert.ok(html.includes(asset.src), `${locale} ${asset.src}`);
    }
    assert.ok(html.includes(`href="${getLocalizedPublicPath("/seedance-2-5", locale)}"`), locale);
    assert.ok(html.includes(`href="${getLocalizedPublicPath("/kling-3-0", locale)}"`), locale);
    assert.ok(html.includes('href="/app"'), locale);
    assert.equal(serumPattern.test(html), false, locale);
    const main = html.match(/<main\b[^>]*>[\s\S]*<\/main>/)?.[0] ?? "";
    assert.ok(main, locale);
    assert.equal(main.toLowerCase().includes("megalophobia pictures"), false, locale);
  }
});
