import { describe, expect, it } from "vitest";
import { getProductSkillDefinition } from "./skill-registry";
import { filterToolsForSkill, routeProductSkill } from "./skill-runtime";

describe("product skill runtime router", () => {
  it("routes only explicit Skill selections", () => {
    const result = routeProductSkill({
      message: "随便写点什么",
      selectedSkillId: "logo_design",
    });

    expect(result.kind).toBe("explicit");
    expect(result.confidence).toBe(1);
    expect(result.skill?.id).toBe("logo_design");
  });

  it.each([
    "帮我设计一个极简 logo 和品牌标志",
    "制作一张 Instagram 帖子",
    "把这个设计适配到小红书、Instagram 和抖音",
    "先不要生成图，只讨论方向",
  ])("does not infer a Product Skill from message keywords", (message) => {
    const result = routeProductSkill({ message });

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

  it("filters tools only for an explicitly selected Skill", () => {
    const tools = [
      { name: "generate_image", description: "gen" },
      { name: "arrange_shapes", description: "arrange" },
      { name: "update_script", description: "update" },
      { name: "read_canvas", description: "read" },
    ];
    const logo = getProductSkillDefinition("logo_design");

    expect(filterToolsForSkill(tools, logo).map((tool) => tool.name)).toEqual([
      "generate_image",
      "read_canvas",
    ]);
    expect(filterToolsForSkill(tools, undefined)).toEqual(tools);
  });
});
