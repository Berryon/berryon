import { expect, it } from "vitest";
import { getProductSkillCatalog, resolveImageEffect } from "./skill-registry";
import { routeProductSkill } from "./skill-runtime";

it.each([
  ["retro-duotone-print", "halftone dots"],
  ["swiss-experimental-grid", "six-column grid"],
  ["afro-boho-pattern", "textile"],
  ["liquid-glassmorphism", "fluted optical glass"],
  ["punk-zine", "torn photocopies"],
])("routes %s from a brief or a photo and keeps its recipe server-side", (id, technique) => {
  const entry = getProductSkillCatalog().find((skill) => skill.id === id);
  expect(entry).toMatchObject({ category: "style", cover: { styleRoute: `/${id}` } });
  expect(entry).not.toHaveProperty("recipe");
  expect(entry?.slots[0]).not.toHaveProperty("promptTemplate");
  for (const photos of [[], ["https://example.org/photo.webp"]]) {
    const route = routeProductSkill({ selectedSkillId: id, message: "设计一张演出海报", photos });
    expect(route).toMatchObject({ kind: "explicit", inputIssues: [] });
    const effect = resolveImageEffect(route.skill, id);
    expect(effect?.slots[0]?.promptTemplate).toContain(technique);
    expect(effect?.slots[0]?.generation).toMatchObject({
      aspectRatio: "3:4",
      framing: "prefer-source",
    });
    expect(resolveImageEffect(route.skill, "photo-to-anime")).toBeNull();
  }
});
