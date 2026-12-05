import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  getInternalToolPrompts,
  isFixedStyleMarketingTool,
} from "../../../marketing/data/internal-tool-prompts";
import { homeToolsCopy } from "../../../marketing/data/locales/home-tools";
import {
  getPhotoArtExamples,
  getPhotoArtPage,
  photoArtSlugs,
} from "../../../marketing/data/photo-art-tools";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssets, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { getPromptAspectRatio } from "../../../marketing/lib/marketing-tools-api";
import { publicPrerenderPaths } from "../../../public-routes";
import * as crayon from "./photo-to-crayon";
import * as illustration from "./photo-to-illustration";
import * as oil from "./photo-to-oil-painting";

test("photo art pages provide localized discovery, indexable metadata, examples and upload-only generation", () => {
  for (const [slug, route] of [
    ["photo-to-illustration", illustration],
    ["photo-to-oil-painting", oil],
    ["photo-to-crayon", crayon],
  ] as const) {
    assert.ok(isFixedStyleMarketingTool(slug));
    const prompts = getInternalToolPrompts(slug);
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].slug, slug);
    assert.equal(prompts[0].prompt, "");
    assert.equal(getPromptAspectRatio(prompts[0]), "auto");
    for (const locale of MARKETING_LOCALES) {
      const page = getPhotoArtPage(slug, locale);
      assert.ok(page);
      const pathname = getLocalizedPath(page.route, locale);
      assert.ok(publicPrerenderPaths.includes(pathname));
      assert.ok(homeToolsCopy[locale].supportingTools.some((tool) => tool.href === page.route));
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(route.default)),
      );
      assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
      assert.ok(html.includes(page.title));
      assert.ok(html.includes('data-testid="marketing-tool-runner"'));
      assert.ok(html.includes('type="file"'));
      assert.ok(!html.includes("<textarea"), "no prompt editor on a fixed-style page");
      assert.ok(
        !html.includes('data-testid="tool-standard-sections"'),
        "examples already cover use cases",
      );
      assert.ok(
        !html.includes('data-testid="tool-result-boundaries"'),
        "FAQs already explain limitations",
      );
      assert.ok(html.includes('data-testid="marketing-tool-history"'));
      assert.ok(html.includes(`href="#${slug}-examples"`));
      const meta = route.meta({ location: { pathname } } as Parameters<typeof route.meta>[0]);
      assert.ok(meta?.some((entry) => "title" in entry && entry.title === page.seo.title));
      assert.ok(JSON.stringify(meta).includes(`https://berryon.ai${pathname}`));
      const examples = getPhotoArtExamples(slug, locale);
      assert.equal(examples?.examples.length, 8);
      for (const example of examples?.examples ?? []) {
        for (const src of [example.beforeSrc, example.afterSrc]) {
          assert.ok(html.includes(marketingAssetUrl(src)));
          assert.ok(marketingAssets[src]?.bytes > 0, src);
        }
      }
      if (locale !== "en")
        assert.notEqual(page.description, getPhotoArtPage(slug, "en")?.description);
    }
  }
});

test("new photo art tools own fresh source photographs, not renamed existing assets", () => {
  const root = new URL("../../../public/", import.meta.url);
  const hashes = new Map<string, string[]>();
  for (const path of globSync("**/*.{webp,png,jpg,jpeg}", { cwd: root })) {
    const hash = createHash("sha256")
      .update(readFileSync(new URL(path, root)))
      .digest("hex");
    hashes.set(hash, [...(hashes.get(hash) ?? []), path]);
  }
  for (const [src, asset] of Object.entries(marketingAssets)) {
    const path = src.slice(1);
    if (!hashes.get(asset.sha256)?.includes(path)) {
      hashes.set(asset.sha256, [...(hashes.get(asset.sha256) ?? []), path]);
    }
  }
  const sources = new Set<string>();
  for (const slug of photoArtSlugs) {
    for (const example of getPhotoArtExamples(slug, "en")?.examples ?? []) {
      const path = example.beforeSrc.slice(1);
      assert.ok(path.startsWith(`${slug}/`), "new tools must not borrow another tool's source");
      assert.ok(!sources.has(path), `repeated source: ${path}`);
      sources.add(path);
      const hash = marketingAssets[example.beforeSrc]?.sha256;
      assert.ok(hash);
      assert.deepEqual(hashes.get(hash), [path], `${path}: source duplicated elsewhere`);
    }
  }
  assert.equal(sources.size, 24);
});
