import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { toolDiscoveryCopy } from "../../../marketing/data/locales/tool-discovery";
import { TOOL_CATEGORIES } from "../../../marketing/data/tool-categories";
import { getDiscoveryTools, getHomeDiscoveryTools } from "../../../marketing/data/tool-discovery";
import {
  getLocalizedPath,
  MARKETING_LOCALES,
  type MarketingLocale,
} from "../../../marketing/lib/i18n";
import { publicPrerenderPaths } from "../../../public-routes";
import * as toolsRoute from "../../pages/public/tools";
import { ToolDiscovery } from "./tool-discovery";

function render(locale: MarketingLocale, mode: "home" | "directory", suffix = "") {
  const path = getLocalizedPath(mode === "home" ? "/" : "/tools", locale);
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [`${path}${suffix}`] },
      createElement(ToolDiscovery, { locale, mode }),
    ),
  );
}

function cardCount(html: string) {
  return (html.match(/data-testid="tool-discovery-card"/g) ?? []).length;
}

function escaped(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

test("home discovery renders six real tools and a localized directory link in every language", () => {
  for (const locale of MARKETING_LOCALES) {
    const html = render(locale, "home");
    assert.equal(cardCount(html), 6);
    assert.ok(html.includes(toolDiscoveryCopy[locale].title));
    assert.ok(html.includes(`href="${getLocalizedPath("/tools", locale)}"`));
    for (const tool of getHomeDiscoveryTools(locale)) {
      assert.ok(html.includes(`href="${getLocalizedPath(tool.href, locale)}"`), tool.href);
      assert.ok(html.includes(escaped(tool.label)));
      assert.ok(html.includes(escaped(tool.body)));
    }
  }
});

test("directory SSR always matches the all-tools prerender, regardless of category query", () => {
  for (const locale of MARKETING_LOCALES) {
    const all = getDiscoveryTools(locale);
    const base = render(locale, "directory");
    assert.equal(cardCount(base), all.length);
    assert.ok(base.includes(`>${toolDiscoveryCopy[locale].directoryTitle}</h1>`));
    for (const query of [
      "?category=unknown",
      ...TOOL_CATEGORIES.map((category) => `?category=${category}`),
    ]) {
      assert.equal(render(locale, "directory", query), base, `${locale}: ${query}`);
    }
  }
});

test("directory route is indexable with localized canonical metadata", () => {
  assert.equal(toolsRoute.handle.indexable, true);
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath("/tools", locale);
    assert.ok(publicPrerenderPaths.includes(pathname));
    const metadata = toolsRoute.meta({ location: { pathname } } as Parameters<
      typeof toolsRoute.meta
    >[0]);
    assert.ok(JSON.stringify(metadata).includes(`https://berryon.ai${pathname}`));
    assert.ok(JSON.stringify(metadata).includes(toolDiscoveryCopy[locale].seoTitle));
  }
});
