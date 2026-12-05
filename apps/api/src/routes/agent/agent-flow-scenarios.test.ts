import { describe, expect, it } from "vitest";
import { SCENARIOS } from "../../../scripts/agent-flow-scenarios";

describe("agent flow scenarios", () => {
  it("covers real designer intent boundaries beyond basic tool calls", () => {
    expect(SCENARIOS.map((scenario) => scenario.name)).toEqual([
      "simple_greeting",
      "canvas_overview",
      "design_direction_only_no_tool",
      "premium_brand_image_generation",
      "arrange_product_images",
      "delete_selected_shape_unsupported",
      "selected_image_visual_read_no_tool",
      "attached_image_generation_reference_selection",
      "explicit_chinese_ecommerce_image_parameters",
      "explicit_vertical_video_parameters",
      "logo_direction_discussion_no_tool",
      "create_script_on_canvas",
      "generate_image_request",
      "real_online_seaside_image",
      "real_online_running_dog",
      "history_continuation_script",
      "history_continuation_design_goal_to_generation",
      "ambiguous_artifact_direction_requires_clarification",
      "concrete_artifact_direction_generates",
    ]);
  });

  it("marks advisory design conversations as no-tool eval cases", () => {
    const noToolScenarios = SCENARIOS.filter((scenario) => scenario.expectations.forbidToolUse);

    expect(noToolScenarios.map((scenario) => scenario.name)).toEqual([
      "design_direction_only_no_tool",
      "delete_selected_shape_unsupported",
      "selected_image_visual_read_no_tool",
      "logo_direction_discussion_no_tool",
      "ambiguous_artifact_direction_requires_clarification",
    ]);
    for (const scenario of noToolScenarios) {
      if (scenario.name !== "ambiguous_artifact_direction_requires_clarification") {
        expect(scenario.expectations.hasMessageTag).toBe(true);
      }
    }
    expect(
      noToolScenarios.find(
        (scenario) => scenario.name === "ambiguous_artifact_direction_requires_clarification",
      )?.expectations.textIncludes,
    ).toEqual(["paperweight", "photo frame", "magnetic badge"]);
  });

  it("sends a real image and checks objective visual facts", () => {
    const scenario = SCENARIOS.find(
      (candidate) => candidate.name === "selected_image_visual_read_no_tool",
    );

    expect(scenario?.image?.path).toContain("botanical-serum-launch-source.webp");
    expect(scenario?.expectations.textIncludes).toEqual(["Aurel", "serum"]);
    expect(
      SCENARIOS.find(
        (candidate) => candidate.name === "attached_image_generation_reference_selection",
      )?.expectations.toolInputIncludes,
    ).toEqual({
      generate_image: {
        aspectRatio: "1:1",
        referenceIds: ["eval:attached-image"],
      },
    });
    expect(
      SCENARIOS.find(
        (candidate) => candidate.name === "attached_image_generation_reference_selection",
      )?.image,
    ).toMatchObject({
      id: "eval:attached-image",
      source: "attached",
    });
  });

  it("keeps canvas and generation tasks pinned to the expected tools", () => {
    const expectationsByName = new Map(
      SCENARIOS.map((scenario) => [scenario.name, scenario.expectations.toolNames ?? []]),
    );

    expect(expectationsByName.get("premium_brand_image_generation")).toEqual(["generate_image"]);
    expect(expectationsByName.get("arrange_product_images")).toEqual(["arrange_shapes"]);
    expect(expectationsByName.get("delete_selected_shape_unsupported")).toEqual([]);
    expect(expectationsByName.get("attached_image_generation_reference_selection")).toEqual([
      "generate_image",
    ]);
    expect(expectationsByName.get("explicit_chinese_ecommerce_image_parameters")).toEqual([
      "generate_image",
    ]);
    expect(expectationsByName.get("explicit_vertical_video_parameters")).toEqual([
      "generate_video",
    ]);
    expect(expectationsByName.get("create_script_on_canvas")).toEqual(["create_script"]);
    expect(expectationsByName.get("history_continuation_design_goal_to_generation")).toEqual([
      "generate_image",
    ]);
    expect(expectationsByName.get("concrete_artifact_direction_generates")).toEqual([
      "generate_image",
    ]);
  });

  it("requires explanatory message text for scenarios that execute tools", () => {
    const toolScenarios = SCENARIOS.filter((scenario) => scenario.expectations.toolNames?.length);

    expect(toolScenarios.length).toBeGreaterThan(0);
    for (const scenario of toolScenarios) {
      expect(scenario.expectations.requireMessageWithTool, scenario.name).toBe(true);
    }
  });

  it("keeps scenario messages raw so the shared production builder adds canvas context once", () => {
    for (const scenario of SCENARIOS) {
      expect(scenario.messages.at(-1)?.role, scenario.name).toBe("user");
      for (const message of scenario.messages) {
        expect(message.content, scenario.name).not.toContain("[Canvas:");
        expect(message.content, scenario.name).not.toContain("<message>");
      }
    }
  });
});
