import { z } from "zod";
import type { AgentContextInput } from "./agent-context";

const zodSchemaLikeSchema = z.custom<z.ZodTypeAny>(
  (value) => value instanceof z.ZodType,
  "Expected a Zod schema",
);

export const agentSkillCategorySchema = z.enum([
  "brand",
  "social",
  "image",
  "video",
  "layout",
  "utility",
]);

export const agentSkillRequiredContextSchema = z
  .object({
    selectedShapes: z.boolean(),
    brandKit: z.boolean(),
    assets: z.boolean(),
    taskSummaries: z.boolean(),
  })
  .strict();

export const agentSkillRenderHintSchema = z
  .object({
    labelKey: z.string().min(1),
    icon: z.string().min(1).optional(),
    resultCard: z.enum(["media", "canvas", "summary", "confirmation", "none"]),
  })
  .strict();

export const agentSkillPlanStepSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    description: z.string().min(1).optional(),
    allowedTools: z.array(z.string().min(1)).default([]),
  })
  .strict();

export const agentSkillPlanSchema = z
  .object({
    steps: z.array(agentSkillPlanStepSchema),
  })
  .strict();

export const agentSkillValidationResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }).strict(),
  z
    .object({
      ok: z.literal(false),
      reason: z.string().min(1),
      issues: z.array(z.string().min(1)).default([]),
    })
    .strict(),
]);

export type AgentSkillCategory = z.infer<typeof agentSkillCategorySchema>;
export type AgentSkillRequiredContext = z.infer<typeof agentSkillRequiredContextSchema>;
export type AgentSkillRenderHint = z.infer<typeof agentSkillRenderHintSchema>;
export type AgentSkillPlanStep = z.infer<typeof agentSkillPlanStepSchema>;
export type AgentSkillPlan = z.infer<typeof agentSkillPlanSchema>;
export type AgentSkillValidationResult = z.infer<typeof agentSkillValidationResultSchema>;

export type AgentSkillParamExtractorInput = {
  message: string;
  context: AgentContextInput | null;
};

export type AgentSkillParamExtractor = (
  input: AgentSkillParamExtractorInput,
) => unknown | Promise<unknown>;

export type AgentSkillValidatorInput = {
  input: unknown;
  context: AgentContextInput | null;
};

export type AgentSkillValidator = (
  input: AgentSkillValidatorInput,
) => AgentSkillValidationResult | Promise<AgentSkillValidationResult>;

export type AgentSkillPlanBuilderInput = {
  input: unknown;
  context: AgentContextInput | null;
};

export type AgentSkillPlanBuilder = (
  input: AgentSkillPlanBuilderInput,
) => AgentSkillPlan | Promise<AgentSkillPlan>;

const agentSkillParamExtractorSchema = z.custom<AgentSkillParamExtractor>(
  (value) => typeof value === "function",
  "Expected a parameter extractor function",
);

const agentSkillValidatorSchema = z.custom<AgentSkillValidator>(
  (value) => typeof value === "function",
  "Expected a validator function",
);

const agentSkillPlanBuilderSchema = z.custom<AgentSkillPlanBuilder>(
  (value) => typeof value === "function",
  "Expected a plan builder function",
);

export const agentSkillMetadataSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_]*$/),
    title: z.string().min(1),
    description: z.string().min(1),
    category: agentSkillCategorySchema,
    requiredContext: agentSkillRequiredContextSchema,
    allowedTools: z.array(z.string().min(1)).min(1),
    renderHint: agentSkillRenderHintSchema,
  })
  .strict();

export const agentSkillDefinitionSchema = agentSkillMetadataSchema
  .extend({
    inputSchema: zodSchemaLikeSchema,
    outputSchema: zodSchemaLikeSchema,
    paramExtractor: agentSkillParamExtractorSchema,
    validator: agentSkillValidatorSchema,
    planBuilder: agentSkillPlanBuilderSchema,
  })
  .strict();

export type AgentSkillMetadata = z.infer<typeof agentSkillMetadataSchema>;
export type AgentSkillDefinition = z.infer<typeof agentSkillDefinitionSchema>;
