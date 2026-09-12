import { z } from "zod";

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
