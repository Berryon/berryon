import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  agentSkillDefinitionSchema,
  agentSkillMetadataSchema,
  agentSkillPlanSchema,
  agentSkillValidationResultSchema,
} from "./agent-skills";

const validSkill = {
  id: "logo_design",
  title: "Logo design",
  description: "Create logo directions from brand and canvas context.",
  category: "brand",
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
    resultCard: "media",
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

describe("agent skill schemas", () => {
  it("validates the Product Skill definition contract", () => {
    const parsed = agentSkillDefinitionSchema.parse(validSkill);

    expect(parsed.id).toBe("logo_design");
    expect(parsed.allowedTools).toEqual(["generate_image", "create_script"]);
    expect(parsed.requiredContext.brandKit).toBe(true);
  });

  it("rejects invalid Product Skill ids", () => {
    expect(() => agentSkillDefinitionSchema.parse({ ...validSkill, id: "Logo Design" })).toThrow();
  });

  it("validates serializable Product Skill metadata separately from runtime functions", () => {
    const parsed = agentSkillMetadataSchema.parse({
      id: "instagram_post",
      title: "Instagram Post",
      description: "Create an Instagram-ready visual.",
      category: "social",
      requiredContext: validSkill.requiredContext,
      allowedTools: ["generate_image"],
      renderHint: validSkill.renderHint,
    });

    expect(parsed).not.toHaveProperty("paramExtractor");
    expect(parsed).not.toHaveProperty("planBuilder");
  });

  it("validates Skill plan and validation result payloads", () => {
    expect(agentSkillValidationResultSchema.parse({ ok: true })).toEqual({ ok: true });
    expect(
      agentSkillPlanSchema.parse({
        steps: [{ id: "adapt", title: "Adapt layout", allowedTools: ["arrange_shapes"] }],
      }),
    ).toMatchObject({ steps: [{ id: "adapt" }] });
  });
});
