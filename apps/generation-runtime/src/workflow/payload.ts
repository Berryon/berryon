import { z } from "zod";

export const GENERATION_WORKFLOW_SCHEMA_VERSION = 1 as const;

export const generationWorkflowParamsSchema = z
  .object({
    taskId: z.guid(),
    schemaVersion: z.literal(GENERATION_WORKFLOW_SCHEMA_VERSION),
  })
  .strict();

export type GenerationWorkflowParams = z.infer<typeof generationWorkflowParamsSchema>;

export function parseGenerationWorkflowParams(input: unknown): GenerationWorkflowParams {
  return generationWorkflowParamsSchema.parse(input);
}
