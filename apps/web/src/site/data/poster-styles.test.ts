import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { isAgentEffectSkillId } from "@repo/shared";
import { homeSkills } from "../../pages/home/home-skills";
import { MARKETING_LOCALES } from "../lib/i18n";
import { getMarketingRoutePaths } from "../lib/marketing-routes";
import { posterStyles } from "./poster-styles";

test("local examples have registered skills and bundled previews without marketing routes", () => {
  assert.equal(posterStyles.length, 0);
  assert.ok(homeSkills.length);
  for (const skill of homeSkills) {
    assert.ok(isAgentEffectSkillId(skill.route.slice(1)));
    assert.ok(!getMarketingRoutePaths().includes(skill.route));
    for (const locale of MARKETING_LOCALES) assert.ok(skill.copy[locale].every(Boolean));
    for (const src of [skill.beforeSrc, skill.afterSrc])
      assert.ok(existsSync(new URL(`../../../public${src}`, import.meta.url)), src);
  }
});
