import { expect, it } from "vitest";
import { IMAGE_GENERATION_MARKETING_TOOL_SLUGS } from "./marketing-tool-catalog";
import {
  FIXED_OPERATION_MARKETING_TOOL_SLUGS,
  isSupportedMarketingToolSlug,
} from "./marketing-tool-slugs";
import { AGENT_EFFECT_SKILL_IDS } from "./skill-catalog";

it("keeps the two tool lists disjoint and example skills out of marketing routes", () => {
  const slugs = [...IMAGE_GENERATION_MARKETING_TOOL_SLUGS, ...FIXED_OPERATION_MARKETING_TOOL_SLUGS];
  expect(new Set(slugs).size).toBe(slugs.length);
  expect(slugs.every(isSupportedMarketingToolSlug)).toBe(true);
  expect(AGENT_EFFECT_SKILL_IDS.some(isSupportedMarketingToolSlug)).toBe(false);
});
