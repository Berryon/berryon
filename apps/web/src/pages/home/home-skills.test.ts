import assert from "node:assert/strict";
import { test } from "node:test";
import { isAgentEffectSkillId } from "@repo/shared";
import { homeSkills } from "./home-skills";

test("home offers only styles the Agent can run", () => {
  const ids = homeSkills.map((style) => style.route.slice(1));
  assert.ok(ids.includes("photo-to-crayon"));
  assert.ok(!ids.includes("ascii-art-generator"));
  assert.ok(ids.every(isAgentEffectSkillId));
});
