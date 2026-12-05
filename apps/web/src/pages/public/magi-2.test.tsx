import assert from "node:assert/strict";
import test from "node:test";
import { quoteVideoCredits, VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getMagi2Copy } from "../../../marketing/data/locales/magi-2";
import {
  magi2CanvasModelId,
  magi2OfficialExamples,
  magi2Route,
} from "../../../marketing/data/magi-2";
import { getMainNavigation } from "../../../marketing/data/navigation";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getPublicRouteLocales } from "../../lib/public-locale";
import * as page from "./magi-2";

test("MAGI-2 is an indexable localized page with a real generator", () => {
  assert.equal(magi2Route, "/magi-2");
  assert.equal(page.handle.indexable, true);
  assert.equal(magi2CanvasModelId in VIDEO_MODEL_REGISTRY, true);
  assert.equal(quoteVideoCredits({ modelId: "magi-2", duration: 5 }).finalCredits, 40);
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath(magi2Route, locale);
    assert.ok(publicPrerenderPaths.includes(pathname));
    assert.deepEqual(getPublicRouteLocales(pathname), ["en", "zh-CN", "ja", "ko"]);
    const copy = getMagi2Copy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>\\s*${copy.h1}\\s*</h1>`));
    assert.match(html, /id="model-generator"/);
    assert.match(html, /data-testid="magi-2-resolution"/);
    assert.match(html, />1080p</);
    assert.match(html, /magi-2/);
    assert.match(html, /40/);
    assert.equal(html.includes("video editing, extension"), locale === "en");
    assert.match(html, /static\.magi\.world/);
    assert.doesNotMatch(html, /img\.berryon\.ai\/marketing\/magi/);
    for (const example of magi2OfficialExamples) assert.match(html, new RegExp(example.src));
    assert.match(html, /href="\/app\?intent=[^"]*magi-2/);
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.title));
    const canonical = metadata.find((entry) => "rel" in entry && entry.rel === "canonical");
    assert.ok(
      canonical && "href" in canonical && String(canonical.href).startsWith("https://berryon.ai"),
    );
    const beforeBrand = copy.title.split("|")[0]?.trim() ?? "";
    assert.ok(beforeBrand.length > 0 && beforeBrand.length <= 60);
    const modelLinks = getMainNavigation(locale)[1].groups?.flatMap((group) => group.links);
    assert.ok(modelLinks?.some((link) => link.href === magi2Route));
  }
  assert.ok(publicRouteEntries.some((entry) => entry.path === "magi-2"));
});
