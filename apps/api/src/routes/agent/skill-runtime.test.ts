import { describe, expect, it } from "vitest";
import { getProductSkillDefinition } from "./skill-registry";
import { filterToolsForSkill, routeProductSkill } from "./skill-runtime";

describe("product skill runtime router", () => {
  it("routes explicit Skill chips deterministically", () => {
    const result = routeProductSkill({
      message: "随便写点什么",
      selectedSkillId: "logo_design",
    });

    expect(result.kind).toBe("explicit");
    expect(result.confidence).toBe(1);
    expect(result.skill?.id).toBe("logo_design");
  });

  it("infers high-confidence logo design requests", () => {
    const result = routeProductSkill({
      message: "帮我设计一个极简 logo 和品牌标志",
    });

    expect(result.kind).toBe("inferred");
    expect(result.confidence).toBeGreaterThanOrEqual(0.8);
    expect(result.skill?.id).toBe("logo_design");
  });

  it("does not force Skill routing for low-confidence creative requests", () => {
    const result = routeProductSkill({
      message: "帮我做一个设计",
    });

    expect(result.kind).toBe("none");
    expect(result.confidence).toBe(0);
    expect(result.candidates).toEqual([]);
  });

  it("does not infer Product Skills when the user asks not to generate", () => {
    const result = routeProductSkill({
      message: "我在做一个高端防晒品牌，先不要生成图，帮我梳理 3 个视觉方向。",
    });

    expect(result.kind).toBe("none");
    expect(result.confidence).toBe(0);
    expect(result.candidates).toEqual([]);
  });

  it("asks for a choice only when an explicit selected Skill is unknown", () => {
    const result = routeProductSkill({
      message: "继续",
      selectedSkillId: "missing_skill",
    });

    expect(result.kind).toBe("needs_choice");
    expect(result.reason).toBe("unknown_selected_skill");
    expect(result.candidates.map((skill) => skill.id)).toEqual([
      "logo_design",
      "instagram_post",
      "cross_platform_adaptation",
    ]);
  });

  it("filters the model tool set to the routed skill allowed tools", () => {
    const tools = [
      { name: "generate_image", description: "gen" },
      { name: "arrange_shapes", description: "arrange" },
      { name: "delete_shape", description: "delete" },
    ];
    const logo = getProductSkillDefinition("logo_design");
    const filtered = filterToolsForSkill(tools, logo);

    expect(filtered.map((tool) => tool.name)).toEqual(["generate_image"]);
  });

  it("keeps the full tool set when no skill is routed", () => {
    const tools = [
      { name: "generate_image", description: "gen" },
      { name: "delete_shape", description: "delete" },
    ];
    expect(filterToolsForSkill(tools, undefined)).toEqual(tools);
  });

  it("does not force Skill routing for unrelated inspection requests", () => {
    const result = routeProductSkill({
      message: "画布上现在有什么？",
    });

    expect(result.kind).toBe("none");
    expect(result.confidence).toBe(0);
  });
});
