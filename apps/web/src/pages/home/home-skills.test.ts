import assert from "node:assert/strict";
import { test } from "node:test";
import { isAgentProductSkillId } from "@repo/shared";
import { skillInputHintKey } from "@/lib/skill-input-hint";
import { homeSkills } from "./home-skills";

test("home offers only styles the Agent can run", () => {
  const ids = homeSkills.map((style) => style.route.slice(1));
  assert.equal(ids[0], "logo-brand-board");
  assert.ok(ids.includes("photo-to-crayon"));
  assert.ok(!ids.includes("ascii-art-generator"));
  assert.ok(ids.every(isAgentProductSkillId));
});

test("skill hints use the copy for the active surface and reference requirement", () => {
  for (const surface of ["home", "canvas"] as const)
    assert.equal(skillInputHintKey("logo-brand-board", surface), "canvas:brandBoard.input");
  assert.equal(
    skillInputHintKey("retro-geometric-poster-maker", "home"),
    "projects:home.skills.requiredPhoto",
  );
  assert.equal(
    skillInputHintKey("big-head-photo-maker", "canvas", true),
    "canvas:chat.skills.requiredPhoto",
  );
  assert.equal(
    skillInputHintKey("photo-to-crayon", "canvas"),
    "canvas:chat.skills.optionalReference",
  );
});
