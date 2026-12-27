import { expect, it } from "vitest";
import { isAgentEffectSkillId, isOfficialSkillId } from "./agent-skills";
import { AGENT_DELIVERABLE_SKILL_IDS, AGENT_EFFECT_SKILL_IDS } from "./skill-catalog";

it("exposes only the two bundled examples as official effects", () => {
  expect(AGENT_EFFECT_SKILL_IDS).toEqual(["photo-to-crayon", "photo-to-oil-painting"]);
  expect(AGENT_DELIVERABLE_SKILL_IDS).toHaveLength(0);
  for (const id of AGENT_EFFECT_SKILL_IDS)
    expect(isOfficialSkillId(id) && isAgentEffectSkillId(id)).toBe(true);
  expect(isOfficialSkillId("unregistered-example")).toBe(false);
});
