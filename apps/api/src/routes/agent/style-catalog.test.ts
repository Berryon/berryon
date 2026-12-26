import { AGENT_EFFECT_SKILL_IDS } from "@repo/shared";
import { expect, it } from "vitest";
import { chineseTitles, getStyleCover, getStyleRecipe, officialEffects } from "./style-catalog";

it("provides one localized effect and recipe per example", () => {
  expect(officialEffects.map(([id]) => id)).toEqual(AGENT_EFFECT_SKILL_IDS);
  for (const [id, title] of officialEffects) {
    expect(getStyleRecipe(id)).toMatchObject({
      promptSlug: id,
      prompt: expect.stringMatching(/\S/),
    });
    expect(getStyleCover(id, title, chineseTitles[id]).alt).toEqual({
      en: title,
      "zh-CN": expect.stringMatching(/\S/),
    });
  }
});
