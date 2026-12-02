import { z } from "zod";

export const AGENT_EFFECT_SKILL_IDS = [
  "photo-to-crayon",
  "photo-to-oil-painting",
  "cut-paper-collage-maker",
  "photo-to-illustration",
  "photo-to-anime",
  "ai-claymation-filter",
  "ai-vintage-poster-maker",
  "retro-geometric-poster-maker",
  "big-head-photo-maker",
  "photo-to-comic",
  "clumsy-scribble-generator",
  "ai-risograph-generator",
  "ai-cyanotype-generator",
  "ai-stipple-generator",
  "ai-woodcut-generator",
  "ai-etching-generator",
  "ai-linocut-generator",
  "ai-silkscreen-generator",
  "ai-future-art-generator",
  "game-camera",
  "ai-80s-style",
] as const;

const effectSkillIds: ReadonlySet<string> = new Set(AGENT_EFFECT_SKILL_IDS);

export function isAgentEffectSkillId(id: unknown): id is (typeof AGENT_EFFECT_SKILL_IDS)[number] {
  return typeof id === "string" && effectSkillIds.has(id);
}

// Persisted usage snapshots remain readable when the official catalog changes.
export const agentSkillMetadataSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_-]*$/),
    title: z.string().min(1).max(120),
    description: z.string().min(1).max(1024),
    version: z.string().min(1).max(128),
  })
  .strict();

export const agentSkillSnapshotSchema = agentSkillMetadataSchema
  .extend({
    instructions: z.string().min(1).max(20_000),
    references: z
      .record(z.string().max(200), z.string().max(20_000))
      .refine((files) => Object.keys(files).length <= 8),
    recipe: z
      .object({
        prompt: z.string().min(1).max(10_000),
        promptSlug: z.string().min(1),
        model: z.string().min(1),
        aspectRatio: z.string().min(1),
      })
      .strict(),
  })
  .strict();

export type AgentSkillMetadata = z.infer<typeof agentSkillMetadataSchema>;
export type AgentSkillSnapshot = z.infer<typeof agentSkillSnapshotSchema>;
