import { describe, expect, it } from "vitest";
import { agentSkillMetadataSchema, agentSkillSnapshotSchema } from "./agent-skills";

const metadata = {
  id: "photo-to-crayon",
  title: "Crayon Drawing",
  description: "A tested effect.",
  version: "1",
};

describe("native agent skill schemas", () => {
  it("validates metadata and snapshots", () => {
    expect(agentSkillMetadataSchema.parse(metadata)).toEqual({ ...metadata, kind: "effect" });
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
    ).toMatchObject({
      id: metadata.id,
      version: metadata.version,
      kind: "effect",
      references: { "recipe.md": "fixed recipe" },
    });
  });
  it("accepts a deliverable snapshot without a recipe", () => {
    const snapshot = {
      ...metadata,
      id: "logo-brand-board",
      kind: "deliverable",
      instructions: "Build a board.",
      references: {},
    };
    expect(agentSkillSnapshotSchema.parse(snapshot)).toEqual(snapshot);
    expect(agentSkillSnapshotSchema.safeParse({ ...snapshot, kind: "effect" }).success).toBe(false);
  });
  it("rejects unknown fields and invalid ids", () => {
    expect(() => agentSkillMetadataSchema.parse({ ...metadata, extra: true })).toThrow();
    expect(() => agentSkillMetadataSchema.parse({ ...metadata, id: "Photo To Crayon" })).toThrow();
  });
});
