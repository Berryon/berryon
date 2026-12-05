import assert from "node:assert/strict";
import test from "node:test";
import { VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getKling30Proofs, kling40Route, kling40Stills } from "../../../marketing/data/kling-4-0";
import { getKling40Copy } from "../../../marketing/data/locales/kling-4-0";
import { getMainNavigation } from "../../../marketing/data/navigation";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getPublicRouteLocales } from "../../lib/public-locale";
import * as page from "./kling-4-0";

const serumPattern = /serum|botanical|essence|植物精华|精华瓶|セラム|세럼/i;

test("Kling 4.0 is a localized public page and is not a wired generator", () => {
  assert.equal(kling40Route, "/kling-4-0");
  assert.ok(publicRouteEntries.some((entry) => entry.path === "kling-4-0"));
  assert.equal("kling-v3-pro" in VIDEO_MODEL_REGISTRY, true);
  assert.equal(
    Object.keys(VIDEO_MODEL_REGISTRY).some((id) => /kling/i.test(id) && /4/.test(id)),
    false,
  );
  const proofs = getKling30Proofs();
  assert.deepEqual(
    proofs.map((proof) => proof.modelId),
    ["kling-v3-pro", "kling-v3-pro"],
  );

  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath(kling40Route, locale);
    assert.ok(publicPrerenderPaths.includes(pathname));
    assert.deepEqual(getPublicRouteLocales(pathname), ["en", "zh-CN", "ja", "ko"]);
    const pageCopy = getKling40Copy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp(pageCopy.h1)}\\s*</h1>`));
    assert.match(html, /Kling 4\.0/);
    assert.notEqual(pageCopy.h1, "Kling 4.0");
    assert.match(html, /href="\/app"/);
    assert.match(
      html,
      new RegExp(`href="${escapeRegExp(getLocalizedPath("/pricing?tab=subscription", locale))}"`),
    );
    assert.match(html, new RegExp(escapeRegExp(kling40Stills.fight.src)));
    assert.match(html, new RegExp(escapeRegExp(kling40Stills.dragon.src)));
    assert.match(html, /kling-v3-pro/);
    for (const proof of proofs) {
      assert.match(html, new RegExp(escapeRegExp(marketingAssetUrl(proof.src))));
      assert.match(html, new RegExp(escapeRegExp(proof.title[locale])));
    }
    assert.equal(html.includes('id="model-generator"'), false);
    assert.equal(html.includes("intent="), false);
    assert.equal(serumPattern.test(html), false);
    assert.equal(serumPattern.test(JSON.stringify(pageCopy)), false);
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === pageCopy.title));
    const beforeBrand = pageCopy.title.split("|")[0]?.trim() ?? "";
    assert.ok(
      beforeBrand.length > 0 && beforeBrand.length <= 60,
      `${beforeBrand} (${beforeBrand.length})`,
    );
    assert.match(pageCopy.title, /Kling 4\.0/);
    assert.match(pageCopy.title, /\| Berryon$/);
    if (locale !== "en") assert.notEqual(pageCopy.lede, getKling40Copy("en").lede);
    const modelLinks = getMainNavigation(locale)[1].groups?.flatMap((group) => group.links);
    assert.ok(modelLinks?.some((link) => link.href === kling40Route));
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
