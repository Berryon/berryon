import { AGENT_EFFECT_SKILL_IDS } from "@repo/shared";
import { expect, it } from "vitest";
import { getProductSkillCatalog, resolveImageEffect } from "./skill-registry";
import { routeProductSkill } from "./skill-runtime";

it.each(AGENT_EFFECT_SKILL_IDS)(
  "routes the bundled %s sample from an optional photo without exposing its recipe",
  (id) => {
    const entry = getProductSkillCatalog().find((item) => item.id === id);
    expect(entry).toMatchObject({ category: "style", cover: { styleRoute: `/${id}` } });
    expect(entry).not.toHaveProperty("recipe");
    expect(entry?.slots[0]).not.toHaveProperty("promptTemplate");
    for (const photos of [[], ["https://example.org/image.webp"]]) {
      const route = routeProductSkill({ selectedSkillId: id, message: "Draw a bird", photos });
      expect(route).toMatchObject({ kind: "explicit", inputIssues: [] });
      const effect = resolveImageEffect(route.skill, id);
      expect(effect?.slots[0]?.promptTemplate).toBeTruthy();
      expect(effect?.slots[0]?.generation).toMatchObject({ framing: "prefer-source" });
      expect(resolveImageEffect(route.skill, "unknown")).toBeNull();
    }
  },
);
