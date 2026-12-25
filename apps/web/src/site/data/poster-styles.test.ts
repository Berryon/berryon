import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { isAgentEffectSkillId } from "@repo/shared";
import { resolveHomeLaunch } from "../../lib/home-agent-draft";
import { homeSkills } from "../../pages/home/home-skills";
import { MARKETING_LOCALES } from "../lib/i18n";
import { buildLaunchIntentUrl } from "../lib/launch-intent";
import { getMarketingRoutePaths } from "../lib/marketing-routes";
import { getFooterNavigation } from "./navigation";
import { posterStyles } from "./poster-styles";
import { getToolCategory } from "./tool-categories";

for (const style of posterStyles) {
  test(`${style.id} opens an official poster skill with an editable brief`, () => {
    assert.equal(style.route, `/${style.id}`);
    assert.ok(isAgentEffectSkillId(style.id));
    assert.ok(getMarketingRoutePaths().includes(style.route));
    assert.equal(getToolCategory(style.route), "style");
    assert.equal(
      homeSkills.find((item) => item.route === style.route),
      style,
    );
    for (const src of [style.beforeSrc, style.afterSrc, style.alternateSrc]) {
      assert.ok(existsSync(new URL(`../../../public${src}`, import.meta.url)), src);
    }
    for (const locale of MARKETING_LOCALES) {
      assert.ok(style.copy[locale].every(Boolean));
      for (const prompt of style.briefs[locale]) {
        const url = new URL(
          buildLaunchIntentUrl({ mode: "agent", toolSlug: style.id, prompt }),
          "https://berryon.ai",
        );
        const launch = resolveHomeLaunch(url.searchParams, {
          prompt: "old",
          skill: null,
          referenceImages: ["https://example.com/old.webp"],
        });
        assert.equal(launch.fresh?.toolSlug, style.id);
        assert.equal(launch.prompt, prompt);
        assert.deepEqual(launch.referenceImages, []);
      }
    }
  });
}

test("each localized poster has one complete navigation entry", () => {
  for (const locale of MARKETING_LOCALES) {
    const links = getFooterNavigation(locale).flatMap((group) => group.links);
    for (const style of posterStyles) {
      assert.deepEqual(
        links.filter((link) => link.href === style.route).map((link) => link.label),
        [style.copy[locale][0]],
        `${locale} ${style.route}`,
      );
    }
  }
});
