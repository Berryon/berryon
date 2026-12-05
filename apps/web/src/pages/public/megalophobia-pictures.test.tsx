import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import { getMegalophobiaPicturesCopy } from "../../../marketing/data/locales/megalophobia-pictures";
import {
  megalophobiaPicturesGallery,
  megalophobiaPicturesOg,
} from "../../../marketing/data/megalophobia-pictures-assets";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import MegalophobiaPicturesPage, { meta } from "./megalophobia-pictures";

const serumPattern =
  /serum|botanical essence|botanical-serum|精华液|精油|植物精华|セラム|세럼|Aurel/i;

const definitionalBan =
  /what is megalophobia\b|megalophobia is (a |an )?(fear|phobia)|巨物恐惧症是一种|megalophobia（巨物恐惧症）是/i;

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

test("megalophobia-pictures lander is visual-first generator, not encyclopedia", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath("/megalophobia-pictures", locale);
    const copy = getMegalophobiaPicturesCopy(locale);
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(MegalophobiaPicturesPage),
      ),
    );
    const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(metadata);
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.title));
    assert.match(copy.title, /pictures|图片|画像|이미지/i);
    assert.match(copy.h1, /generate|生成|生成|생성/i);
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
          String(entry.content).includes(megalophobiaPicturesOg.src),
      ),
    );
    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
    assert.ok(h1.includes(escaped(copy.h1)) || h1.includes(copy.h1), locale);
    assert.ok(html.includes('data-testid="megalophobia-pictures-hero"'), locale);
    assert.ok(html.includes('data-testid="megalophobia-pictures-gallery"'), locale);
    assert.ok(html.includes('data-testid="megalophobia-pictures-credits"'), locale);
    assert.ok(html.includes('data-testid="megalophobia-pictures-related"'), locale);
    for (const asset of megalophobiaPicturesGallery) {
      assert.ok(html.includes(asset.src), `${locale} ${asset.src}`);
    }
    assert.ok(html.includes(`href="${getLocalizedPublicPath("/megastructure", locale)}"`), locale);
    assert.ok(
      html.includes(`href="${getLocalizedPublicPath("/ai-megastructure-video", locale)}"`),
      locale,
    );
    assert.ok(html.includes('href="/app"'), locale);
    assert.equal(serumPattern.test(html), false, locale);
    assert.equal(definitionalBan.test(html), false, `${locale} definitional ban`);
    assert.equal(definitionalBan.test(copy.title + copy.h1 + copy.lede), false, locale);
  }
});
