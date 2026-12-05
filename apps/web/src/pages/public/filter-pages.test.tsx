import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  getInternalToolPrompts,
  isFixedStyleMarketingTool,
} from "../../../marketing/data/internal-tool-prompts";
import { getToolPageExampleSection } from "../../../marketing/data/tool-page-examples";
import { getToolPageStandardSections } from "../../../marketing/data/tool-page-standard-sections";
import { getToolPageBySlug } from "../../../marketing/data/tools";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssets } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths } from "../../../public-routes";
import { getLocalizedPublicPath, getPublicRouteLocales } from "../../lib/public-locale";
import * as hairColor from "./ai-hair-color-changer";
import * as bald from "./bald-filter";
import * as buzzCut from "./buzz-cut-filter";

const cases = [
  ["bald-filter", bald],
  ["buzz-cut-filter", buzzCut],
  ["ai-hair-color-changer", hairColor],
] as const;

function escapeText(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

function includesText(html: string, value: string, context: string) {
  assert.ok(html.includes(escapeText(value)), `${context}: missing ${value}`);
}

test("bald, buzz cut, and hair color pages render in every public locale", () => {
  for (const [slug, route] of cases) {
    for (const locale of MARKETING_LOCALES) {
      const context = `${locale}/${slug}`;
      const page = getToolPageBySlug(slug, locale);
      assert.ok(page, context);
      const pathname = getLocalizedPath(page.route, locale);
      assert.ok(publicPrerenderPaths.includes(pathname), context);
      assert.deepEqual(getPublicRouteLocales(pathname), [...MARKETING_LOCALES], context);

      const html = renderToStaticMarkup(
        createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(route.default)),
      );
      assert.equal((html.match(/<h1\b/g) ?? []).length, 1, context);
      assert.equal(route.handle.indexable, true, context);
      assert.equal(isFixedStyleMarketingTool(slug), false, context);

      for (const id of [
        "marketing-tool-runner",
        "tool-example-sections",
        "tool-standard-sections",
        "tool-result-boundaries",
        "faq-block",
        "related-tools",
      ]) {
        assert.ok(html.includes(`data-testid="${id}"`), `${context}: ${id}`);
      }

      const standard = getToolPageStandardSections(slug, locale);
      for (const item of [...standard.useCases, ...standard.steps, ...standard.limits]) {
        includesText(html, item.title, context);
        includesText(html, item.body, context);
      }
      for (const faq of page.faqs) {
        includesText(html, faq.question, context);
        includesText(html, faq.answer, context);
      }

      const examples = getToolPageExampleSection(slug, locale);
      assert.ok(examples, context);
      assert.equal(examples.examples.length, 2, context);
      includesText(html, examples.title, context);
      includesText(html, examples.body, context);
      for (const example of examples.examples) {
        includesText(html, example.title, context);
        includesText(html, example.note, context);
        includesText(html, example.beforeAlt, context);
        includesText(html, example.afterAlt, context);
        for (const src of [example.beforeSrc, example.afterSrc]) {
          const asset = marketingAssets[src];
          assert.ok(asset, `${context}: ${src}`);
          assert.equal(asset.width, 1024, `${context}: ${src} width`);
          assert.equal(asset.height, 1280, `${context}: ${src} height`);
          assert.ok(asset.bytes <= 200 * 1024, `${context}: ${src} bytes`);
          assert.ok(html.includes(asset.url), `${context}: ${src} URL`);
        }
      }

      const [prompt] = getInternalToolPrompts(slug, locale);
      assert.ok(prompt, context);
      assert.ok(prompt.prompt.length > 20, context);

      const meta = route.meta({ location: { pathname } } as Parameters<typeof route.meta>[0]);
      assert.ok(meta, context);
      assert.ok(
        meta.some((entry) => "title" in entry && entry.title === page.seo.title),
        context,
      );
      assert.ok(
        meta.some(
          (entry) =>
            "name" in entry &&
            entry.name === "description" &&
            "content" in entry &&
            entry.content === page.seo.description,
        ),
        context,
      );
      assert.ok(
        meta.some(
          (entry) =>
            "rel" in entry &&
            entry.rel === "canonical" &&
            entry.href === `https://berryon.ai${pathname === "/" ? "" : pathname}`,
        ),
        context,
      );
      for (const relatedSlug of page.relatedTools) {
        const related = getToolPageBySlug(relatedSlug, locale);
        assert.ok(related, `${context}: ${relatedSlug}`);
        assert.ok(
          html.includes(`href="${getLocalizedPublicPath(related.route, locale)}"`),
          `${context}: ${relatedSlug}`,
        );
      }
    }
  }
});
