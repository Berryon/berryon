import { Agent } from "@mastra/core/agent";
import { AGENT_EFFECT_SKILL_IDS } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { buildInternalMarketingToolPrompt } from "../marketing-tools/internal-prompts";
import {
  getNativeSkills,
  getProductSkillDefinition,
  getProductSkillMetadata,
  productSkillRegistry,
} from "./skill-registry";

describe("native skill registry", () => {
  it("registers official effects with readable instructions and references", async () => {
    expect(productSkillRegistry.map((skill) => skill.id).sort()).toEqual(
      [...AGENT_EFFECT_SKILL_IDS].sort(),
    );
    const agent = new Agent({
      id: "skill-contract-test",
      name: "Skill Contract Test",
      instructions: "Inspect official skills.",
      model: "openai/gpt-4.1",
      skills: getNativeSkills(),
    });
    expect((await agent.listSkills()).map((skill) => skill.name)).toEqual(
      productSkillRegistry.map((skill) => skill.id),
    );
    for (const definition of productSkillRegistry) {
      const skill = await agent.getSkill(definition.id);
      expect(skill?.instructions).toBe(definition.instructions);
      expect(skill?.references).toContain("recipe.md");
      if (definition.id === "big-head-photo-maker") {
        expect(definition.instructions).toContain("exactly one source photograph");
        expect(definition.instructions).toContain(
          "keeps the source photograph's framing and aspect ratio",
        );
        expect(definition.instructions).not.toContain("text-to-image");
        continue;
      }
      if (definition.id === "retro-geometric-poster-maker") {
        expect(definition.instructions).toContain("exactly one source photograph");
        expect(definition.instructions).toContain("always one 3:4 portrait print");
        expect(definition.instructions).not.toContain("text-to-image");
        continue;
      }
      expect(definition.instructions).toContain(
        "preserve the chosen primary reference's aspect ratio",
      );
      expect(definition.instructions).toContain("Set preserveReferenceId");
      expect(definition.instructions).not.toContain("Call inspect_image");
      expect(definition.instructions).toContain("server verifies its source dimensions");
    }
  });
  it("keeps each recipe equal to the marketing tool recipe", () => {
    for (const skill of productSkillRegistry)
      expect(skill.recipe).toEqual(buildInternalMarketingToolPrompt({ toolSlug: skill.id }));
  });
  it("projects only native metadata", () => {
    expect(getProductSkillMetadata()).toEqual(
      productSkillRegistry.map(({ id, title, description, version }) => ({
        id,
        title,
        description,
        version,
      })),
    );
    expect(getProductSkillDefinition("missing")).toBeUndefined();
  });
});
