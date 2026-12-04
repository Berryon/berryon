import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Agent } from "@mastra/core/agent";
import {
  AGENT_DELIVERABLE_SKILL_IDS,
  AGENT_EFFECT_SKILL_IDS,
  agentSkillSnapshotV1Schema,
} from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import { styleCollection } from "../../../../web/marketing/data/style-cards";
import { buildInternalMarketingToolPrompt } from "../marketing-tools/internal-prompts";
import { loadDeliverableSkills } from "./deliverable-skills";
import { registerSkillDefinitions } from "./skill-registration";
import {
  getNativeSkills,
  getProductSkillCatalog,
  getProductSkillDefinition,
  getProductSkillMetadata,
  normalizeSkillSnapshot,
  productSkillRegistry,
  snapshotForStorage,
  toNativeSkill,
} from "./skill-registry";

describe("native skill registry", () => {
  it("registers official effects and deliverable skills with readable instructions and references", async () => {
    expect(productSkillRegistry.map((skill) => skill.id).sort()).toEqual(
      [...AGENT_EFFECT_SKILL_IDS, ...AGENT_DELIVERABLE_SKILL_IDS].sort(),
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
      if (definition.category !== "style") {
        expect(skill?.instructions).toContain("Conceptual Inputs (Conversational");
        expect(skill?.instructions).toContain("ask_user");
        expect(skill?.instructions).toContain("## Target Deliverable Set");
        continue;
      }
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
  it("keeps each style recipe equal to the marketing tool recipe", () => {
    for (const skill of productSkillRegistry.filter((item) => item.category === "style"))
      expect(skill.category === "style" && skill.recipe).toEqual(
        buildInternalMarketingToolPrompt({ toolSlug: skill.id }),
      );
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

describe("registration and public contracts", () => {
  const style = getProductSkillDefinition("photo-to-crayon")!;
  const { recipe: _legacy, ...fields } = style;
  const pack = {
    ...fields,
    id: "product-listing-pack",
    category: "ecommerce" as const,
    cover: { assetKey: "fixture", alt: { en: "Cover", "zh-CN": "封面" } },
  };
  const slot = pack.slots[0]!;
  it("projects public output labels while preserving the exact legacy recipe and cover route for every style", () => {
    const catalog = getProductSkillCatalog();
    expect(catalog).toHaveLength(
      AGENT_EFFECT_SKILL_IDS.length + AGENT_DELIVERABLE_SKILL_IDS.length,
    );
    const styleCatalog = catalog.filter((entry) => entry.category === "style");
    expect(styleCatalog).toHaveLength(AGENT_EFFECT_SKILL_IDS.length);
    for (const entry of styleCatalog) {
      const old = buildInternalMarketingToolPrompt({ toolSlug: entry.id })!;
      const def = getProductSkillDefinition(entry.id)!;
      expect(def.slots).toMatchObject([
        {
          count: 1,
          promptTemplate: old.prompt,
          generation: { model: old.model, aspectRatio: old.aspectRatio },
        },
      ]);
      expect(entry.slots).toEqual([
        { key: "image", name: { en: "Image", "zh-CN": "图片" }, count: 1 },
      ]);
      const card = styleCollection.find((card) => card.route === `/${entry.id}`);
      if (card) {
        expect(entry.cover).toMatchObject({
          styleRoute: card.route,
          alt: { "zh-CN": card.copy["zh-CN"][0] },
        });
        expect(card.beforeSrc && card.afterSrc).toBeTruthy();
      } else {
        expect(entry.id).toBe("game-camera");
        expect(entry.cover).toEqual({
          assetKey: "/game-camera/mountain-hiker-after.webp",
          alt: { en: "Game Camera", "zh-CN": "游戏相机" },
          crop: "cover",
        });
      }
      expect(Object.keys(entry).sort()).toEqual(
        [
          "id",
          "title",
          "description",
          "version",
          "category",
          "inputs",
          "slots",
          "taskDraft",
          "cover",
          "samples",
          "recommended",
          "order",
        ].sort(),
      );
      const required = entry.inputs[0]!.min === 1;
      expect(entry.taskDraft.template.en).toContain(
        required ? "to {{photo}}" : "image of {{subject}}",
      );
      expect(entry.taskDraft.template["zh-CN"]).toContain(
        required ? "把{{photo}}处理成" : "创作一张{{subject}}",
      );
    }
  });
  it("discovers a new recipe module without an index edit", () => {
    const dir = mkdtempSync(join(tmpdir(), "berryon-skill-"));
    try {
      writeFileSync(join(dir, `${pack.id}.skill.mjs`), `export default ${JSON.stringify(pack)};`);
      const recipes = loadDeliverableSkills(pathToFileURL(join(dir, "index.mjs")).href);
      expect(registerSkillDefinitions(recipes)).toMatchObject([{ id: pack.id }]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("keeps a registered deliverable hidden from list and explicit routing until release", () => {
    vi.stubEnv("AGENT_DELIVERABLE_SKILLS_ENABLED", "false");
    try {
      const defs = registerSkillDefinitions([pack]);
      expect(getProductSkillCatalog(defs)).toEqual([]);
      expect(() => toNativeSkill(defs[0]!)).toThrow("unavailable");
      expect(getProductSkillDefinition(pack.id, defs)).toBeUndefined();
      vi.stubEnv("AGENT_DELIVERABLE_SKILLS_ENABLED", "true");
      expect(getProductSkillCatalog(defs)).toHaveLength(1);
      expect(getProductSkillDefinition(pack.id, defs)).toEqual(defs[0]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("publishes valid localized text defaults and rejects invalid defaults during registration", () => {
    const defaultValue = { en: "Save for later", "zh-CN": "收藏备用" };
    const withDefault = {
      ...pack,
      inputs: pack.inputs.map((role) => (role.kind === "text" ? { ...role, defaultValue } : role)),
    };
    vi.stubEnv("AGENT_DELIVERABLE_SKILLS_ENABLED", "true");
    try {
      const catalog = getProductSkillCatalog(registerSkillDefinitions([withDefault]));
      expect(catalog[0]?.inputs.find((role) => role.kind === "text")).toMatchObject({
        defaultValue,
      });
      for (const invalid of [
        { en: "Missing Chinese" },
        { ...defaultValue, en: "…" },
        { ...defaultValue, en: " " },
      ]) {
        expect(() =>
          registerSkillDefinitions([
            {
              ...pack,
              inputs: pack.inputs.map((role) =>
                role.kind === "text" ? { ...role, defaultValue: invalid } : role,
              ),
            } as typeof pack,
          ]),
        ).toThrow();
      }
      expect(() =>
        registerSkillDefinitions([
          {
            ...withDefault,
            inputs: withDefault.inputs.map((role) =>
              role.kind === "text" ? { ...role, maxLength: 3 } : role,
            ),
          },
        ]),
      ).toThrow();
      expect(() =>
        registerSkillDefinitions([
          { ...pack, inputs: pack.inputs.map((role) => ({ ...role, defaultValue })) },
        ]),
      ).toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("rejects invalid definitions before discovery", () => {
    const invalidSlots = [
      { ...slot, count: 6 },
      { ...slot, count: 0 },
      { ...slot, dependsOn: [slot.key] },
      { ...slot, dependsOn: ["missing"] },
      { ...slot, inputRoles: ["photo"] },
      { ...slot, inputRoles: ["subject.2"] },
      { ...slot, promptTemplate: "{{missing}}" },
      {
        ...slot,
        generation: {
          operation: "image_generate",
          model: "seedream-5-lite",
          aspectRatio: "1:8",
          imageSize: "2K",
          framing: "fixed",
        },
      },
      {
        ...slot,
        generation: {
          operation: "image_generate",
          model: "seedream-5-lite",
          aspectRatio: "1:1",
          imageSize: "4K",
          framing: "fixed",
        },
      },
    ];
    for (const bad of invalidSlots)
      expect(() => registerSkillDefinitions([{ ...pack, slots: [bad as typeof slot] }])).toThrow();
    for (const bad of [
      { ...pack, slots: [slot, slot] },
      { ...pack, inputs: [...pack.inputs, ...pack.inputs] },
      { ...pack, taskDraft: { ...pack.taskDraft, template: { en: "No second locale" } } },
      { ...pack, taskDraft: { ...pack.taskDraft, template: { en: "{{missing}}", "zh-CN": "值" } } },
    ])
      expect(() => registerSkillDefinitions([bad as typeof pack])).toThrow();
    expect(() => registerSkillDefinitions([pack, pack])).toThrow();
    const larger = { ...pack, slots: [{ ...slot, count: 6 }] };
    expect(registerSkillDefinitions([larger], 6)[0]!.version).not.toBe(
      registerSkillDefinitions([pack])[0]!.version,
    );
  });
  it("round trips strict v1 data and normalizes the frozen recipe instead of today's recipe", () => {
    vi.stubEnv("AGENT_STYLE_SNAPSHOT_WRITES", "v1");
    try {
      const stored = snapshotForStorage({
        ...style,
        version: "old-hash",
        instructions: "historical instructions",
        recipe: { ...style.recipe, prompt: "historical prompt" },
      });
      expect(agentSkillSnapshotV1Schema.parse(stored)).toEqual(stored);
      const read = normalizeSkillSnapshot(stored);
      expect(read).toMatchObject({
        snapshotVersion: 2,
        version: "old-hash",
        instructions: "historical instructions",
        slots: [{ promptTemplate: "historical prompt" }],
      });
      expect(snapshotForStorage(read)).toEqual(stored);
      vi.stubEnv("AGENT_STYLE_SNAPSHOT_WRITES", "v2");
      expect(snapshotForStorage(read)).toEqual(read);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
