import assert from "node:assert/strict";
import test from "node:test";
import { AGENT_EFFECT_SKILL_IDS, isSupportedMarketingToolSlug } from "@repo/shared";
import { FIRST_CREATION_TOOL_SLUGS } from "./first-creation-tools";

test("only supported tools count as first creations", () => {
  assert.ok(FIRST_CREATION_TOOL_SLUGS.size > 0);
  for (const slug of FIRST_CREATION_TOOL_SLUGS) assert.ok(isSupportedMarketingToolSlug(slug), slug);
  for (const id of AGENT_EFFECT_SKILL_IDS) assert.ok(!FIRST_CREATION_TOOL_SLUGS.has(id));
});
