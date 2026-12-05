import assert from "node:assert/strict";
import test from "node:test";
import { quoteVideoCredits, SIGNUP_BONUS_CREDITS, VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getSeedance25FlashCopy } from "../../../marketing/data/locales/seedance-2-5-flash";
import {
  seedance25FlashDefaults,
  seedance25FlashModelId,
  seedance25FlashProofs,
  seedance25FlashRoute,
} from "../../../marketing/data/seedance-2-5-flash";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getLocalizedPublicPath, getPublicRouteLocales } from "../../lib/public-locale";
import * as page from "./seedance-25-flash";

const thirdPartyDiscount = /renoise|50%|render time/i;

test("Seedance 2.5 Flash is a real generator page in every public locale", () => {
  assert.deepEqual(seedance25FlashProofs.og.generated, false);
  assert.deepEqual(seedance25FlashProofs.samples, []);
  assert.deepEqual(VIDEO_MODEL_REGISTRY[seedance25FlashModelId].supportedResolutions, [
    "480p",
    "720p",
  ]);
  const defaultCredits = quoteVideoCredits({
    modelId: seedance25FlashModelId,
    duration: seedance25FlashDefaults.duration,
    resolution: seedance25FlashDefaults.resolution,
  }).finalCredits;
  assert.equal(defaultCredits, 71);
  assert.ok(defaultCredits <= SIGNUP_BONUS_CREDITS);

  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath(seedance25FlashRoute, locale);
    assert.ok(publicPrerenderPaths.includes(pathname), pathname);
    assert.deepEqual(getPublicRouteLocales(pathname), [...MARKETING_LOCALES]);
    const copy = getSeedance25FlashCopy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp(copy.h1)}\\s*</h1>`));
    assert.match(html, /id="seedance-2-5-flash-prompt"/);
    assert.match(html, /data-testid="seedance-2-5-flash-audio"/);
    assert.match(html, new RegExp(`>${defaultCredits}<`));
    assert.match(html, />720p</);
    assert.match(html, /480p/);
    assert.doesNotMatch(html, />1080p</);
    assert.equal((html.match(/<video\b/g) ?? []).length, 0);
    assert.doesNotMatch(html, /draft_task|showAudioToggle|generated:\s*false/);
    assert.match(html, /seedance-2-5-flash\/generation/);
    assert.match(
      html,
      new RegExp(`href="${escapeRegExp(getLocalizedPublicPath("/seedance-2-5", locale))}"`),
    );
    const registeredPaths = new Set(
      publicRouteEntries.map(({ path }) => (path ? `/${path}` : "/")),
    );
    for (const [, destination] of copy.related) {
      assert.ok(registeredPaths.has(destination), destination);
      assert.match(
        html,
        new RegExp(`href="${escapeRegExp(getLocalizedPublicPath(destination, locale))}"`),
      );
    }
    assert.ok(copy.description.length <= 160, `${locale} ${copy.description.length}`);
    assert.ok(copy.title.split("|")[0].trim().length <= 60, copy.title);
    for (const field of [copy.title, copy.description, copy.h1, copy.intro, copy.grantNote]) {
      assert.equal(thirdPartyDiscount.test(field), false, field);
    }
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    assert.ok(
      metadata.some(
        (entry) =>
          "rel" in entry &&
          entry.rel === "canonical" &&
          entry.href === `https://berryon.ai${pathname === "/" ? "" : pathname}`,
      ),
    );
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
