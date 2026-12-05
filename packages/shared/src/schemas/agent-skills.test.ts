import { describe, expect, it } from "vitest";
import { validateSkillInputs } from "./agent-skill-inputs";
import {
  agentSkillMetadataSchema,
  agentSkillSnapshotSchema,
  type SkillInputRole,
} from "./agent-skills";

const metadata = {
  id: "photo-to-crayon",
  title: "Crayon Drawing",
  description: "A tested effect.",
  version: "1",
};

describe("native agent skill schemas", () => {
  it("validates metadata and snapshots", () => {
    expect(agentSkillMetadataSchema.parse(metadata)).toEqual(metadata);
    expect(
      agentSkillSnapshotSchema.parse({
        ...metadata,
        instructions: "Use the effect.",
        references: { "recipe.md": "fixed recipe" },
        recipe: {
          prompt: "fixed recipe",
          promptSlug: "photo-to-crayon",
          model: "gpt-image-2.5-flare",
          aspectRatio: "auto",
        },
      }),
    ).toMatchObject({ id: metadata.id, references: { "recipe.md": "fixed recipe" } });
  });
  it("rejects unknown fields and invalid ids", () => {
    expect(() => agentSkillMetadataSchema.parse({ ...metadata, extra: true })).toThrow();
    expect(() => agentSkillMetadataSchema.parse({ ...metadata, id: "Photo To Crayon" })).toThrow();
  });
});

it("counts distinct resources by key and validates ordered typed role values", () => {
  const label = { en: "Input", "zh-CN": "输入" };
  const logo = {
    key: "logo",
    kind: "image",
    label,
    min: 1,
    max: 1,
    mediaTypes: ["image/png"],
  } as const;
  const inputs: SkillInputRole[] = [
    { ...logo, mediaTypes: [...logo.mediaTypes] },
    { key: "points", kind: "text", label, min: 2, max: 2, maxLength: 20, distinct: true },
    { key: "date", kind: "date", label, min: 0, max: 1 },
    { key: "color", kind: "color", label, min: 0, max: 1 },
  ];
  const validLogo = { resource: "https://cdn.berryon.ai/assets/logo.png", mediaType: "image/png" };
  expect(
    validateSkillInputs(inputs, {
      logo: [validLogo, { ...validLogo, resource: "https://img.berryon.ai/assets/logo.png" }],
      points: ["one", "two"],
    }),
  ).toEqual([]);
  expect(
    validateSkillInputs(inputs, {
      logo: [validLogo.resource],
      points: ["one", "…", " "],
      date: ["2026-02-30"],
      color: ["cyan"],
    }),
  ).toEqual([
    { role: "logo", reason: "invalid" },
    { role: "points", reason: "missing" },
    { role: "date", reason: "invalid" },
    { role: "color", reason: "invalid" },
  ]);
});
