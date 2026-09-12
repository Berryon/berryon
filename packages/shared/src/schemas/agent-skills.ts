import { z } from "zod";

// Persisted usage snapshots remain readable when the official catalog changes.
export const agentSkillMetadataSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_-]*$/),
    title: z.string().min(1),
    description: z.string().min(1),
    version: z.string().min(1),
  })
  .strict();

export const agentSkillSnapshotSchema = agentSkillMetadataSchema
  .extend({
    instructions: z.string().min(1),
    references: z.record(z.string(), z.string()),
    recipe: z
      .object({
        prompt: z.string().min(1),
        promptSlug: z.string().min(1),
        model: z.string().min(1),
        aspectRatio: z.string().min(1),
      })
      .strict(),
  })
  .strict();

export type AgentSkillMetadata = z.infer<typeof agentSkillMetadataSchema>;
export type AgentSkillSnapshot = z.infer<typeof agentSkillSnapshotSchema>;
