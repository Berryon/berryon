import assert from "node:assert/strict";
import test from "node:test";
import { SIGNUP_BONUS_CREDITS, VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  getSoraAlternativeCopy,
  soraAlternativePageLocales,
} from "../../../marketing/data/locales/sora-alternative";
import { getMainNavigation } from "../../../marketing/data/navigation";
import {
  getSoraAlternativeModelFacts,
  soraAlternativeBrandStudies,
  soraAlternativeGenerator,
  soraAlternativeGeneratorModelIds,
  soraAlternativePrompt,
  soraAlternativeRoute,
  soraAlternativeSamePrompt,
  soraAlternativeSampleQuote,
} from "../../../marketing/data/sora-alternative";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getPublicRouteLocales } from "../../lib/public-locale";
import * as page from "./sora-alternative";

const serumPattern = /serum|botanical|essence|植物精华|精华瓶|セラム|세럼/i;

test("Sora alternative page compares live models and generates Seedance 2.5", () => {
  assert.equal(soraAlternativeRoute, "/sora-alternative");
  assert.ok(publicRouteEntries.some((entry) => entry.path === "sora-alternative"));
  assert.equal(soraAlternativeGenerator.modelId in VIDEO_MODEL_REGISTRY, true);
  assert.ok(soraAlternativeSampleQuote > SIGNUP_BONUS_CREDITS);
  assert.equal(soraAlternativeSamePrompt.clips[0]?.modelId, "seedance-2.0");
  assert.equal(soraAlternativeSamePrompt.clips[1]?.modelId, "seedance-2.5");
  assert.match(soraAlternativePrompt, /volleyball/i);
  for (const modelId of soraAlternativeGeneratorModelIds) {
    assert.equal(modelId in VIDEO_MODEL_REGISTRY, true, modelId);
  }
  assert.equal(
    soraAlternativeGeneratorModelIds.some((id) => /kling-4|sora-2|sora-2-pro/i.test(id)),
    false,
  );
  const facts = getSoraAlternativeModelFacts();
  assert.equal(
    facts.find((model) => model.modelId === "seedance-2.5")?.credits,
    soraAlternativeSampleQuote,
  );
  assert.equal(facts.find((model) => model.modelId === "kling-v3-pro")?.audio, "not-requested");
  assert.equal(facts.find((model) => model.modelId === "seedance-2.5")?.audio, "requested");
  assert.equal(facts.find((model) => model.modelId === "kling-v3-pro")?.plan, "free");
  assert.equal(facts.find((model) => model.modelId === "seedance-2.5")?.plan, "free");

  for (const locale of soraAlternativePageLocales) {
    const pathname = getLocalizedPath(soraAlternativeRoute, locale);
    assert.ok(publicPrerenderPaths.includes(pathname));
    assert.deepEqual(getPublicRouteLocales(pathname), ["en", "zh-CN"]);
    const copy = getSoraAlternativeCopy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp(copy.h1)}\\s*</h1>`));
    assert.match(html, /Sora/);
    assert.match(html, /September 24, 2026|2026 年 9 月 24 日/);
    assert.match(html, /berryon\.ai/);
    assert.match(html, /volleyball-seedance-2\.0\.mp4/);
    assert.match(html, /volleyball-seedance-2\.5\.mp4/);
    assert.match(html, new RegExp(escapeRegExp(soraAlternativePrompt.slice(0, 80))));
    for (const study of soraAlternativeBrandStudies) {
      assert.match(html, new RegExp(escapeRegExp(marketingAssetUrl(study.src))));
    }
    const comparisonAt = html.indexOf('data-testid="sora-same-prompt"');
    const generatorAt = html.indexOf('id="model-generator"');
    assert.ok(comparisonAt >= 0 && generatorAt > comparisonAt);
    assert.match(html, /id="sora-alternative-model"/);
    assert.match(html, new RegExp(`>${escapeRegExp(VIDEO_MODEL_REGISTRY["seedance-2.5"].name)}<`));
    assert.match(html, new RegExp(`>${soraAlternativeGenerator.duration}(?:s|秒|초)<`));
    assert.match(html, />720p</);
    assert.match(html, new RegExp(`>${soraAlternativeSampleQuote}<`));
    assert.match(html, new RegExp(String(SIGNUP_BONUS_CREDITS)));
    assert.ok(soraAlternativeGeneratorModelIds.length > 1);
    assert.match(
      html,
      new RegExp(
        `href="/app\\?intent=[^"]*seedance-2\\.5[^"]*"[^>]*>\\s*${escapeRegExp(copy.canvasCta)}\\s*</a>`,
      ),
    );
    assert.match(
      html,
      new RegExp(`href="${escapeRegExp(getLocalizedPath("/pricing?tab=credits", locale))}"`),
    );
    assert.equal(serumPattern.test(html), false);
    assert.equal(serumPattern.test(JSON.stringify(copy)), false);
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.title));
    assert.ok(
      metadata.some(
        (entry) =>
          "rel" in entry &&
          entry.rel === "canonical" &&
          entry.href === `https://berryon.ai${pathname === "/" ? "" : pathname}`,
      ),
    );
    assert.ok(
      !metadata.some(
        (entry) => "hrefLang" in entry && ["ja", "ko"].includes(String(entry.hrefLang)),
      ),
    );
    const beforeBrand = copy.title.split("|")[0]?.trim() ?? "";
    assert.ok(
      beforeBrand.length > 0 && beforeBrand.length <= 60,
      `${beforeBrand} (${beforeBrand.length})`,
    );
    assert.match(copy.title, /Sora/);
    assert.match(copy.title, /\| Berryon$/);
    if (locale !== "en") assert.notEqual(copy.lede, getSoraAlternativeCopy("en").lede);
    const modelLinks = getMainNavigation(locale)[1].groups?.flatMap((group) => group.links);
    assert.ok(modelLinks?.some((link) => link.href === soraAlternativeRoute));
  }

  for (const locale of ["ja", "ko"] as const) {
    assert.equal(publicPrerenderPaths.includes(`/${locale}${soraAlternativeRoute}`), false);
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
