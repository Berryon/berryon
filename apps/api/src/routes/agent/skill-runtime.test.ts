import { formatSkillActivation } from "@mastra/core/workspace";
import { describe, expect, it } from "vitest";
import { getNativeSkills, getProductSkillDefinition } from "./skill-registry";
import { buildProductSkillSystemBlock, routeProductSkill } from "./skill-runtime";

describe("native skill runtime router", () => {
  it("routes only an explicit native Skill ID", () => {
    const result = routeProductSkill({
      message: "随便写点什么",
      selectedSkillId: "photo-to-crayon",
    });
    expect(result).toMatchObject({ kind: "explicit", skill: { id: "photo-to-crayon" } });
    expect(buildProductSkillSystemBlock(result)?.text).toContain(
      formatSkillActivation(getNativeSkills()[0]!),
    );
  });
  it("does not force a Skill from keywords", () => {
    expect(routeProductSkill({ message: "帮我做一个 logo" })).toMatchObject({
      kind: "none",
      candidates: [],
    });
  });
  it("returns metadata choices for an unknown explicit ID", () => {
    const result = routeProductSkill({ message: "继续", selectedSkillId: "missing_skill" });
    expect(result.kind).toBe("needs_choice");
    expect(result.reason).toBe("unknown_selected_skill");
    expect(result.candidates.map((skill) => skill.id)).toEqual([
      "photo-to-crayon",
      "photo-to-oil-painting",
      "cut-paper-collage-maker",
    ]);
    expect(getProductSkillDefinition("missing_skill")).toBeUndefined();
  });
});
