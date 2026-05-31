import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  defineProductSkill,
  getProductSkillDefinition,
  getProductSkillMetadata,
  productSkillRegistry,
} from "./skill-registry";
import { agentToolRegistry } from "./tool-registry";

const validSkill = {
  id: "logo_design",
  title: "Logo design",
  description: "Create logo directions from brand and canvas context.",
  category: "brand" as const,
  inputSchema: z.object({ brief: z.string() }),
  outputSchema: z.object({ acceptedDirection: z.string().optional() }),
  requiredContext: {
    selectedShapes: false,
    brandKit: true,
    assets: true,
    taskSummaries: false,
  },
  allowedTools: ["generate_image", "create_script"],
  renderHint: {
    labelKey: "canvas.agent.skills.logoDesign",
    icon: "sparkle",
    resultCard: "media" as const,
  },
  paramExtractor: () => ({ brief: "minimal wordmark" }),
  validator: () => ({ ok: true }),
  planBuilder: () => ({
    steps: [
      {
        id: "draft",
        title: "Draft visual directions",
        allowedTools: ["generate_image"],
      },
    ],
  }),
};

describe("product skill registry contract", () => {
  it("defines validated Product Skills above tools", () => {
    const skill = defineProductSkill(validSkill);

    expect(skill.id).toBe("logo_design");
    expect(skill.allowedTools).toEqual(["generate_image", "create_script"]);
    expect(skill.paramExtractor({ message: "logo", context: null })).toEqual({
      brief: "minimal wordmark",
    });
  });

  it("rejects Product Skills without allowed tools", () => {
    expect(() => defineProductSkill({ ...validSkill, allowedTools: [] })).toThrow();
  });

  it("projects serializable Product Skill metadata for UI consumers", () => {
    const metadata = getProductSkillMetadata([defineProductSkill(validSkill)]);

    expect(metadata).toEqual([
      {
        id: "logo_design",
        title: "Logo design",
        description: "Create logo directions from brand and canvas context.",
        category: "brand",
        requiredContext: validSkill.requiredContext,
        allowedTools: ["generate_image", "create_script"],
        renderHint: validSkill.renderHint,
      },
    ]);
    expect(metadata[0]).not.toHaveProperty("inputSchema");
    expect(metadata[0]).not.toHaveProperty("paramExtractor");
    expect(metadata[0]).not.toHaveProperty("planBuilder");
  });

  it("does not introduce a Workflow Registry layer", () => {
    const source = readFileSync(resolve(import.meta.dirname, "skill-registry.ts"), "utf8");

    expect(source).not.toContain("WorkflowRegistry");
    expect(source).not.toContain("workflowRegistry");
  });

  it("registers the first low-risk Product Skills", () => {
    expect(productSkillRegistry.map((skill) => skill.id)).toEqual([
      "logo_design",
      "instagram_post",
      "cross_platform_adaptation",
    ]);
  });

  it("keeps registered Product Skills mapped to existing tools", () => {
    const toolNames = new Set(agentToolRegistry.map((tool) => tool.name));

    for (const skill of productSkillRegistry) {
      expect(skill.allowedTools.length).toBeGreaterThan(0);
      expect(skill.allowedTools.every((toolName) => toolNames.has(toolName))).toBe(true);
    }
    expect(() =>
      defineProductSkill({ ...validSkill, id: "bad_skill", allowedTools: ["missing_tool"] }),
    ).toThrow(/Unknown Product Skill tool/);
  });

  it("extracts deterministic defaults for low-risk Product Skills", () => {
    expect(
      getProductSkillDefinition("logo_design")?.paramExtractor({
        message: "做一个极简字标",
        context: null,
      }),
    ).toMatchObject({
      brief: "做一个极简字标",
      aspectRatio: "1:1",
      numberOfImages: 4,
    });

    expect(
      getProductSkillDefinition("instagram_post")?.paramExtractor({
        message: "发布新品海报",
        context: null,
      }),
    ).toMatchObject({
      brief: "发布新品海报",
      platform: "instagram",
      aspectRatio: "4:5",
      includeCaption: true,
    });

    expect(
      getProductSkillDefinition("cross_platform_adaptation")?.paramExtractor({
        message: "适配到小红书和 Instagram",
        context: null,
      }),
    ).toMatchObject({
      brief: "适配到小红书和 Instagram",
      preserveBrand: true,
      targetPlatforms: ["xiaohongshu", "instagram"],
    });
  });

  it("validates required Product Skill inputs deterministically", () => {
    const logoSkill = getProductSkillDefinition("logo_design");
    const adaptationSkill = getProductSkillDefinition("cross_platform_adaptation");

    expect(
      logoSkill?.validator({ input: { brief: "", numberOfImages: 5 }, context: null }),
    ).toEqual({
      ok: false,
      reason: "Logo design requires a brief and 1-4 image candidates.",
      issues: ["brief", "numberOfImages"],
    });
    expect(
      adaptationSkill?.validator({
        input: { brief: "adapt this layout", targetPlatforms: [] },
        context: null,
      }),
    ).toEqual({
      ok: false,
      reason: "Cross-platform adaptation requires at least one target platform.",
      issues: ["targetPlatforms"],
    });
  });

  it("builds deterministic Skill plans constrained by allowed tools", async () => {
    for (const skill of productSkillRegistry) {
      const plan = await skill.planBuilder({ input: {}, context: null });

      expect(plan.steps.length).toBeGreaterThan(0);
      for (const step of plan.steps) {
        expect(
          step.allowedTools.every((toolName: string) => skill.allowedTools.includes(toolName)),
        ).toBe(true);
      }
    }
  });
});
