import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  getMotionGraphicsCopy,
  motionGraphicsPrimaryPath,
} from "../../../marketing/data/locales/ai-motion-graphics";
import { getMainNavigation } from "../../../marketing/data/navigation";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getLocalizedPublicPath, getPublicRouteLocales } from "../../lib/public-locale";
import * as page from "./ai-motion-graphics-generator";

const serumPattern = /serum|botanical|essence|植物精华|精华瓶|セラム|세럼/i;
const audioPattern = /<audio\b|\.mp3|bgm|copyrighted music/i;
const brandPattern = /Claude|Remotion|Opus/;

test("AI motion graphics generator is a localized public route with outcome titles", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath("/ai-motion-graphics-generator", locale);
    assert.ok(publicPrerenderPaths.includes(pathname));
    assert.deepEqual(getPublicRouteLocales(pathname), [...MARKETING_LOCALES]);
    const copy = getMotionGraphicsCopy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp(copy.h1)}\\s*</h1>`));
    assert.equal(brandPattern.test(copy.title), false);
    assert.equal(brandPattern.test(copy.h1), false);
    assert.match(html, /data-testid="motion-graphics-demos"/);
    assert.match(html, /<svg\b/);
    const demosAt = html.indexOf('data-testid="motion-graphics-demos"');
    const faqAt = html.indexOf('id="faq"');
    assert.ok(demosAt >= 0 && faqAt > demosAt);
    assert.match(html, /Seedance 2\.5|seedance-2-5/);
    assert.match(html, /Kling 3\.0|kling-3-0/);
    assert.match(html, /tab=subscription/);
    assert.match(html, /href="\/app"/);
    assert.match(html, /data-claim="boundary"/);
    assert.match(copy.boundary, /Claude Motion/);
    assert.equal(serumPattern.test(html), false);
    assert.equal(audioPattern.test(html), false);
    assert.equal(serumPattern.test(JSON.stringify(copy)), false);
    const beforeBrand = copy.title.split("|")[0]?.trim() ?? "";
    assert.ok(
      beforeBrand.length > 0 && beforeBrand.length <= 60,
      `${copy.title} (${beforeBrand.length})`,
    );
    assert.match(copy.title, /\| Berryon$/);
    const primaryHref = getLocalizedPublicPath(motionGraphicsPrimaryPath(locale), locale);
    assert.match(
      html,
      new RegExp(`data-testid="motion-primary"[^>]*href="${escapeRegExp(primaryHref)}"`),
    );
    const metadata =
      page.meta({
        location: { pathname },
      } as Parameters<typeof page.meta>[0]) ?? [];
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.title));
    assert.ok(
      metadata.some(
        (entry) =>
          "rel" in entry &&
          entry.rel === "canonical" &&
          entry.href === `https://berryon.ai${pathname === "/" ? "" : pathname}`,
      ),
    );
    const toolsMenu = getMainNavigation(locale)[2];
    assert.ok(toolsMenu && "groups" in toolsMenu && toolsMenu.groups);
    const links = toolsMenu.groups.flatMap((group) => group.links);
    assert.ok(links.some((link) => link.href === "/ai-motion-graphics-generator"));
    const registeredPaths = new Set(
      publicRouteEntries.map(({ path }) => (path ? `/${path}` : "/")),
    );
    for (const [, destination] of copy.related) {
      assert.ok(registeredPaths.has(destination), destination);
      assert.ok(html.includes(`href="${getLocalizedPublicPath(destination, locale)}"`));
    }
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
