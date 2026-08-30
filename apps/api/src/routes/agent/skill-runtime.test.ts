import { describe, expect, it } from "vitest";
import {
  forbidsCanvasMutation,
  forbidsMediaGeneration,
  inferExclusiveAgentToolName,
  inferRequiredAgentToolName,
  inferRequiredMediaToolName,
  inferUpdateScriptMode,
  shouldPreserveArrangeShapeSizes,
} from "./required-tool-intent";
import { getProductSkillDefinition } from "./skill-registry";
import { filterToolsForSkill, routeProductSkill } from "./skill-runtime";

describe("product skill runtime router", () => {
  it.each([
    ["帮我画一张可爱的猫咪图片", "generate_image"],
    ["生成一个海边的风景图片", "generate_image"],
    ["Generate a square hero image for sunscreen.", "generate_image"],
    ["请制作一个产品开箱视频", "generate_video"],
    ["How do I generate an image?", undefined],
    ["生成图片会消耗多少积分？", undefined],
    ["先不要生成图片，只讨论方向", undefined],
    ["先给我两个方向，别急着做图", undefined],
    ["现在只讨论，不要改图", undefined],
    ["再做一张同系列的包装正面", "generate_image"],
  ])("infers required media tools for explicit requests", (message, expected) => {
    expect(inferRequiredMediaToolName(message)).toBe(expected);
  });

  it.each([
    ["基于这张图再收敛一版，把建筑轮廓变成视觉中心", "generate_image"],
    ["沿用当前效果图，把材质和边缘再精炼一下", "generate_image"],
    ["沿着刚才的成品图继续，把边缘收得更干净，给我新一版", "generate_image"],
    ["参考上一张渲染图，只把按钮结构调整得更可信", "generate_image"],
    ["先告诉我这张图哪里需要优化", undefined],
    ["How should I refine the current image?", undefined],
  ])("uses resolved image state for revision requests", (message, expected) => {
    expect(inferRequiredMediaToolName(message, { hasImageReferences: true })).toBe(expected);
  });

  it.each([
    ["请创建一个标题为验收的脚本卡片", "create_script"],
    ["修改选中的脚本正文", "update_script"],
    ["删除选中的图片", "delete_shape"],
    ["右下角那张旧参考图已经不用了，删掉它；其他内容别动。", "delete_shape"],
    ["把选中的卡片移动到右边", "move_shape"],
    ["把这些图片横向排列", "arrange_shapes"],
    ["选中这个脚本卡片", "select_shape"],
    ["请把第二个方向整理成一张放在画布上的创意说明，写清核心概念、色彩和构图", "create_script"],
    ["请在主视觉旁边补一张落地清单，包含入口大屏、社交媒体横图、现场导视三项", "create_script"],
    ["请在画布上放一张产品定义，写清相机识别特征", "create_script"],
    [
      "现在把最终主视觉放在左边，两张文字说明放在右边，整理成我能直接给团队讲解的顺序",
      "arrange_shapes",
    ],
    ["把最终产品效果图、包装图按产品—包装的顺序排好，产品定义放在旁边", "arrange_shapes"],
    [
      "请重新排版，确保产品定义、产品图和包装图都完整落在当前可见区域内，不要改内容",
      "arrange_shapes",
    ],
    ["好，就只修这个阅读顺序问题，其他尺寸、文字和图片都保持现在这样。", "move_shape"],
    ["只修这个对齐问题，其他元素保持原位。", "move_shape"],
    ["Only fix this position issue; keep every other shape as is.", "move_shape"],
    ["只调整这三个元素的位置，整理成一组。", "arrange_shapes"],
    ["如何创建脚本卡片？", undefined],
    ["先不要删除选中的图片", undefined],
    ["先别再动画布。只告诉我一个最影响阅读顺序、而且只靠移动位置就能修的问题。", "read_canvas"],
    ["Only critique the current layout; do not change the canvas.", "read_canvas"],
    ["先给我两个方向，别急着做图", undefined],
    ["把这三点和修订原则追加进产品定义", "update_script"],
    ["在文字说明最后追加一句“交付前检查移动端裁切”", "update_script"],
    ["请把笔记末尾补充一行交接事项", "update_script"],
  ])("infers required canvas tools for explicit requests", (message, expected) => {
    expect(inferRequiredAgentToolName(message)).toBe(expected);
  });

  it("treats one approved position correction as an exclusive move scope", () => {
    expect(
      inferExclusiveAgentToolName(
        "Only adjust this single alignment issue; leave everything else.",
      ),
    ).toBe("move_shape");
    expect(inferExclusiveAgentToolName("把这三个元素重新排版")).toBeUndefined();
  });

  it("forces append semantics when the user asks to preserve existing text", () => {
    expect(inferUpdateScriptMode("把三点追加进清单，原来的内容不要删")).toBe("append");
    expect(inferUpdateScriptMode("把清单改成三点")).toBeUndefined();
  });

  it.each([
    "好，就只修这个阅读顺序问题，其他尺寸、文字和图片都保持现在这样。",
    "Keep every shape size unchanged and only fix the reading order.",
  ])("preserves arrange dimensions for explicit size invariants", (message) => {
    expect(shouldPreserveArrangeShapeSizes(message)).toBe(true);
  });

  it.each([
    ["先给我两个方向，别急着做图", true],
    ["只创建一张文字卡，不生成图片", true],
    ["Do not generate images yet. Compare three directions first.", true],
    ["How should I refine the current image without changing it yet?", true],
    ["Generate a square hero image now.", false],
  ])("detects explicit media-generation vetoes", (message, expected) => {
    expect(forbidsMediaGeneration(message)).toBe(expected);
  });

  it.each([
    ["先别再动画布。只告诉我一个只靠移动位置就能修的问题。", true],
    ["Only critique the layout; do not change the canvas.", true],
    ["好，就只修这个阅读顺序问题，其他尺寸都保持不变。", false],
    ["Move the title up without changing anything else on the canvas.", false],
  ])("detects explicit canvas-mutation vetoes", (message, expected) => {
    expect(forbidsCanvasMutation(message)).toBe(expected);
  });

  it("keeps a scoped edit required when the rest of the canvas must stay unchanged", () => {
    expect(
      inferRequiredAgentToolName(
        "Move the selected card up without changing anything else on the canvas.",
      ),
    ).toBe("move_shape");
  });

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
      { name: "read_canvas", description: "read" },
    ];
    const logo = getProductSkillDefinition("logo_design");
    const filtered = filterToolsForSkill(tools, logo);

    expect(filtered.map((tool) => tool.name)).toEqual(["generate_image", "read_canvas"]);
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
