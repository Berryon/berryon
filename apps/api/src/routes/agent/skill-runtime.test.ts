import { formatSkillActivation } from "@mastra/core/workspace";
import { describe, expect, it } from "vitest";
import { getNativeSkills, getProductSkillDefinition, productSkillRegistry } from "./skill-registry";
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
  it.each([
    "retro-geometric-poster-maker",
    "big-head-photo-maker",
    "ai-80s-style",
    "photo-to-crayon",
  ])("resolves chosen inputs for %s before model dispatch", (selectedSkillId) => {
    for (const count of [0, 1, 2]) {
      const photos = ["a", "b"].slice(0, count);
      const result = routeProductSkill({ selectedSkillId, message: "Create an image", photos });
      const required = selectedSkillId !== "photo-to-crayon";
      const reason = count === 0 ? "missing" : "ambiguous";
      expect(result.inputIssues).toEqual(
        required && count !== 1 ? [{ role: "photo", reason }] : [],
      );
    }
    expect(
      routeProductSkill({ selectedSkillId, message: "How does this work?" }).inputIssues,
    ).toEqual([]);
  });
  it("instructs the agent to use ask_user when required inputs are missing", () => {
    const missing = routeProductSkill({
      selectedSkillId: "ai-80s-style",
      message: "Create an image",
      photos: [],
    });
    const block = buildProductSkillSystemBlock(missing);
    expect(block?.text).toContain("ask_user");
    expect(block?.text).toContain("Source photo (image, missing)");

    const complete = routeProductSkill({
      selectedSkillId: "ai-80s-style",
      message: "Create an image",
      photos: ["https://cdn.example/portrait.jpg"],
    });
    expect(buildProductSkillSystemBlock(complete)?.text).not.toContain(
      "Missing or ambiguous required inputs",
    );
  });
  it("treats Deliverable Skill conceptual inputs conversationally without blocking HTTP submission", () => {
    const result = routeProductSkill({
      message: "帮我做一套新品发布视觉",
      photos: [],
      selectedSkillId: "launch-campaign-pack",
    });
    expect(result.kind).toBe("explicit");
    expect(result.inputIssues).toEqual([]);
    const systemText = buildProductSkillSystemBlock(result)?.text ?? "";
    expect(systemText).toContain("ask_user");
    expect(systemText).toContain("Conceptual Inputs");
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
    expect(result.candidates.map((skill) => skill.id)).toEqual(
      productSkillRegistry.map((skill) => skill.id),
    );
    expect(getProductSkillDefinition("missing_skill")).toBeUndefined();
  });
});
